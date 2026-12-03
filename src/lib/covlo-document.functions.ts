import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireDocumentAction, type DocumentAction } from "./document-permissions.server";
import { reportDocumentType } from "./document-classification";
import {
  documentKind,
  documentStartInput,
  documentAnalysisSchema,
  productProposalSchema,
  prescriptionProposalSchema,
  validateDocumentAnalysis,
  type DocumentReview,
} from "./covlo-documents";

const scope = z.object({ pharmacyId: z.string().uuid(), branchId: z.string().uuid() }).strict();
const start = documentStartInput;
const section = z
  .object({
    reviewId: z.string().uuid(),
    expected: z.number().int().positive(),
    index: z.number().int().min(0).max(199),
    context: z.string().max(2800),
    sources: z
      .array(
        z
          .object({
            ref: z.string().min(1).max(150),
            text: z.string().max(12000),
            image: z
              .string()
              .max(2800000)
              .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
              .optional(),
          })
          .strict(),
      )
      .min(1)
      .max(60),
  })
  .strict()
  .refine(
    (v) => v.sources.reduce((n, s) => n + s.text.length + (s.image ? 8000 : 0), 0) <= 14000,
    "Document section exceeds the analysis limit.",
  );
const commit = z
  .object({
    reviewId: z.string().uuid(),
    expected: z.number().int().positive(),
    rows: z.array(productProposalSchema).max(5000),
    prescriptions: z.array(prescriptionProposalSchema).max(100),
    excluded: z.number().int().min(0),
    receiveStock: z.boolean(),
    createCategories: z.boolean(),
    confirmed: z.literal(true),
  })
  .strict();
type Caller = import("@supabase/supabase-js").SupabaseClient;
async function rpc<T>(sb: Caller, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
async function authorize(
  sb: Caller,
  uid: string,
  pid: string,
  branch: string,
  kind: "inventory" | "prescription" | "general",
  action: DocumentAction = "analyze",
  reviewId?: string,
) {
  const { requireCovloScope } = await import("./covlo-scope.server");
  const { requirePlanFeature } = await import("./plan-access.server");
  await requireDocumentAction(sb, pid, branch, action, reviewId);
  if (action === "import") await requireDocumentAction(sb, pid, branch, "edit");
  const access = await requireCovloScope(sb, uid, pid, branch);
  if (
    action === "import" &&
    !(kind === "inventory" ? access.canImport : kind === "prescription" && access.canPrescribeDraft)
  )
    throw new Error(
      "Import additionally requires products.import and organization-level products.create; receiving stock requires inventory.receive. Ask the owner to review the assigned access profile.",
    );
  if (action === "analyze") {
    if (!(await access.permission("ai.use", true)))
      throw new Error(
        "Missing permission: ai.use for this branch. Ask the owner to grant document AI access.",
      );
    await requirePlanFeature(sb, pid, kind === "prescription" ? "prescription" : "import_ai");
  }
  return access;
}
async function ownReview(sb: Caller, uid: string, id: string, action: DocumentAction = "analyze") {
  const { data, error } = await sb
    .from("covlo_document_reviews")
    .select("*")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (error || !data)
    throw new Error(
      "This document review is unavailable. Verify documents.view and your active business and branch assignment.",
    );
  const review = data as DocumentReview;
  await authorize(sb, uid, review.pharmacy_id, review.branch_id, review.kind, action, review.id);
  return review;
}
export const startCovloDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => start.parse(v))
  .handler(async ({ data, context }) => {
    await authorize(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
      data.kind,
      "upload",
    );
    const { data: thread, error } = await context.supabase
      .from("covlo_threads")
      .insert({
        pharmacy_id: data.pharmacyId,
        branch_id: data.branchId,
        user_id: context.userId,
        title: `Review: ${data.name}`.slice(0, 60),
      })
      .select("id")
      .single();
    if (error || !thread) throw new Error("Could not create a private document conversation.");
    return rpc<DocumentReview>(context.supabase, "create_covlo_document_review", {
      _pharmacy: data.pharmacyId,
      _branch: data.branchId,
      _kind: data.kind,
      _name: data.name,
      _fingerprint: data.fingerprint,
      _chunks: data.chunks,
      _sources: data.sources,
      _thread: thread.id,
    });
  });
export const analyzeCovloDocumentSection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => section.parse(v))
  .handler(async ({ data, context }) => {
    const review = await ownReview(context.supabase, context.userId, data.reviewId);
    if (!review.thread_id)
      throw new Error(
        "This document conversation was removed. Start a new review to analyze the source again.",
      );
    if (
      review.status !== "draft" ||
      Date.parse((review as DocumentReview & { expires_at: string }).expires_at) < Date.now()
    )
      throw new Error("This review is closed or expired.");
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256")
      .update(JSON.stringify({ sources: data.sources, context: data.context }))
      .digest("hex");
    const existing = review.chunks.find((c) => c.index === data.index);
    if (existing) {
      if (existing.hash !== hash)
        throw new Error("The document section changed. Start a new review.");
      return review;
    }
    if (review.revision !== data.expected || data.index >= review.expected_chunks)
      throw new Error("Document changed. Reload the review.");
    const { data: categories, error } = await context.supabase
      .from("categories")
      .select("name")
      .eq("pharmacy_id", review.pharmacy_id)
      .limit(1001);
    if (error) throw new Error("Could not read permitted categories.");
    const { covloDocumentInstructions } = await import("./covlo-scope.server");
    const { generateResponse, responseText, AI_MODEL } = await import("./openrouter.server");
    const { admitCovloRequest, finalizeCovloRequest, recordUncertainCovloRequest } =
      await import("./covlo-audit.server");
    const instruction =
      covloDocumentInstructions(
        review.kind,
        (categories ?? []).slice(0, 1000).map((c) => c.name),
      ) +
      " existing_product_id must be null; product matching is performed by the application and confirmed by the user.";
    const audit = await admitCovloRequest(
      context.userId,
      review.pharmacy_id,
      review.branch_id,
      review.thread_id,
      Math.ceil(
        (instruction.length +
          JSON.stringify(data.sources.map((s) => ({ ref: s.ref, text: s.text }))).length) *
          2,
      ) + 30000,
      AI_MODEL,
      review.kind === "prescription" ? "prescription" : "import_ai",
    );
    let finalized = false;
    try {
      const result = await generateResponse({
        instructions: instruction,
        maxOutputTokens: 12000,
        text: {
          format: {
            type: "json_schema",
            name: "document_review",
            strict: true,
            schema: z.toJSONSchema(documentAnalysisSchema),
          },
        },
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify({
                  header_context: data.context,
                  sources: data.sources.map((s) => ({
                    ref: s.ref,
                    text: s.text,
                    has_image: !!s.image,
                  })),
                }),
              },
              ...data.sources.flatMap((s) =>
                s.image
                  ? [
                      { type: "input_text" as const, text: `Image source ${s.ref}:` },
                      { type: "input_image" as const, image_url: s.image, detail: "high" as const },
                    ]
                  : [],
              ),
            ],
          },
        ],
      });
      if (!result.usage)
        throw new Error(
          "The provider did not confirm usage. This section was not saved; an administrator can review the reservation.",
        );
      await finalizeCovloRequest(audit, result.usage, ["document_analysis"]);
      finalized = true;
      const candidate = JSON.parse(responseText(result));
      const reportType = reportDocumentType(
        [review.file_name, data.context, ...data.sources.map((s) => s.text)].join("\n"),
      );
      if (reportType) {
        candidate.document_type = reportType;
        candidate.rows = [];
        candidate.prescriptions = [];
        candidate.ignored = data.sources.map((s) => ({
          source_ref: s.ref,
          reason: "Report content is for analysis only; it does not authorize inventory receipt.",
        }));
        candidate.warnings = [
          ...(candidate.warnings ?? []),
          "Report classified as analysis only. No inventory records can be created from this review.",
        ].slice(0, 30);
      }
      const analysis = validateDocumentAnalysis(
        candidate,
        new Set(data.sources.map((s) => s.ref)),
        review.kind,
      );
      // Generated SKUs identify a proposal; no source price, stock, batch or expiry is fabricated.
      for (const [index, row] of analysis.rows.entries()) {
        row.existing_product_id = null;
        if (!row.sku) {
          row.sku = `CV-${review.fingerprint.slice(0, 12)}-${data.index}-${index}`;
          row.suggested_fields.push("sku");
          row.issues.push("Generated SKU: review before saving.");
        }
      }
      return await rpc<DocumentReview>(context.supabase, "save_covlo_document_chunk", {
        _review: review.id,
        _index: data.index,
        _hash: hash,
        _analysis: analysis,
        _expected: data.expected,
      });
    } catch (error) {
      if (!finalized)
        await recordUncertainCovloRequest(audit, ["document_analysis"]).catch(() => {});
      throw error;
    }
  });
export const commitCovloDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => commit.parse(v))
  .handler(async ({ data, context }) => {
    await ownReview(context.supabase, context.userId, data.reviewId, "import");
    return rpc<Record<string, string | number | string[]>>(
      context.supabase,
      "commit_covlo_document_review",
      {
        _review: data.reviewId,
        _expected: data.expected,
        _rows: data.rows,
        _prescriptions: data.prescriptions,
        _excluded: data.excluded,
        _receive_stock: data.receiveStock,
        _create_categories: data.createCategories,
        _confirmed: data.confirmed,
      },
    );
  });
export const documentReviewAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    z
      .object({ reviewId: z.string().uuid(), action: z.enum(["edit", "export", "delete"]) })
      .strict()
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const { data: review, error } = await context.supabase
      .from("covlo_document_reviews")
      .select("id,user_id,pharmacy_id,branch_id")
      .eq("id", data.reviewId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !review)
      throw new Error("Document unavailable in your current business and branch scope.");
    await requireDocumentAction(
      context.supabase,
      review.pharmacy_id,
      review.branch_id,
      data.action,
      review.id,
    );
    if (data.action === "delete")
      return rpc<{ deleted: boolean }>(context.supabase, "delete_document_draft", {
        _review: review.id,
      });
    return { allowed: true };
  });
export const readCovloLegacyDoc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) =>
    scope
      .extend({
        kind: documentKind,
        base64: z
          .string()
          .min(1)
          .max(16777216)
          .regex(/^[A-Za-z0-9+/=]+$/),
      })
      .strict()
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    await authorize(context.supabase, context.userId, data.pharmacyId, data.branchId, data.kind);
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 12 * 1024 * 1024 || bytes[0] !== 0xd0 || bytes[1] !== 0xcf)
      throw new Error("Unsupported Word document. Save it as DOCX or PDF.");
    const { default: WordExtractor } = await import("word-extractor");
    const document = await new WordExtractor().extract(bytes);
    const text = document.getBody();
    if (!text.trim() || text.length > 2000000)
      throw new Error(
        "This Word document cannot be reviewed safely. Save a smaller copy as DOCX or PDF.",
      );
    return text;
  });
