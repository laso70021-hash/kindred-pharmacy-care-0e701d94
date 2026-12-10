import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "@/lib/cloudhike-auth-middleware";
import {
  documentKind,
  documentAnalysisSchema,
  productProposalSchema,
  prescriptionProposalSchema,
  validateDocumentAnalysis,
  type DocumentReview,
} from "./covlo-documents";

const scope = z.object({ pharmacyId: z.string().uuid(), branchId: z.string().uuid() }).strict();
const start = scope
  .extend({
    kind: documentKind,
    name: z.string().min(1).max(120),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    chunks: z.number().int().min(1).max(200),
    sources: z.number().int().min(1).max(20000),
  })
  .strict();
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
type Caller = import("@/lib/cloudhike-client.types").CloudHikeClient;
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
  kind: "inventory" | "prescription",
) {
  const { requireCovloScope } = await import("./covlo-scope.server");
  const { requirePlanFeature } = await import("./plan-access.server");
  const access = await requireCovloScope(sb, uid, pid, branch);
  if (!(kind === "inventory" ? access.canImport : access.canPrescribeDraft))
    throw new Error("Your assigned permissions do not allow this document action.");
  await requirePlanFeature(sb, pid, kind === "inventory" ? "import_ai" : "prescription");
  return access;
}
async function ownReview(sb: Caller, uid: string, id: string) {
  const { data, error } = await sb
    .from("covlo_document_reviews")
    .select("*")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (error || !data) throw new Error("This document review is unavailable or outside your scope.");
  const review = data as DocumentReview;
  await authorize(sb, uid, review.pharmacy_id, review.branch_id, review.kind);
  return review;
}
export const startCovloDocument = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => start.parse(v))
  .handler(async ({ data, context }) => {
    await authorize(context.cloudhike, context.userId, data.pharmacyId, data.branchId, data.kind);
    const { data: thread, error } = await context.cloudhike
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
    return rpc<DocumentReview>(context.cloudhike, "create_covlo_document_review", {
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
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => section.parse(v))
  .handler(async ({ data, context }) => {
    const review = await ownReview(context.cloudhike, context.userId, data.reviewId);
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
    const { data: categories, error } = await context.cloudhike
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
      review.kind === "inventory" ? "import_ai" : "prescription",
    );
    let finalized = false;
    try {
      const result = await generateResponse({
        instructions: instruction,
        temperature: 0,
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
                  allowed_source_refs: data.sources.map(s => s.ref),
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
      const analysis = validateDocumentAnalysis(
        JSON.parse(responseText(result)),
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
      return await rpc<DocumentReview>(context.cloudhike, "save_covlo_document_chunk", {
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
  .middleware([requireCloudHikeAuth])
  .inputValidator((v: unknown) => commit.parse(v))
  .handler(async ({ data, context }) => {
    await ownReview(context.cloudhike, context.userId, data.reviewId);
    return rpc<Record<string, string | number | string[]>>(
      context.cloudhike,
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
export const readCovloLegacyDoc = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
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
    await authorize(context.cloudhike, context.userId, data.pharmacyId, data.branchId, data.kind);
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
