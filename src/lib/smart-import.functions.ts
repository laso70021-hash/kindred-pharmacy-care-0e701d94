import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reviewSmartProposals, smartRequest, validateSmartRows } from "./smart-import";
import type { EntryRow } from "./entry-model";

export const parseSmartImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    z
      .object({
        reviewId: z.string().uuid(),
        expected: z.number().int().positive(),
        index: z.number().int().min(0).max(199),
        context: z.string().max(2800),
        sources: z
          .array(
            z
              .object({
                ref: z.string().max(150),
                text: z.string().max(12000),
                image: z.string().max(2800000).optional(),
              })
              .strict(),
          )
          .min(1)
          .max(60),
      })
      .strict()
      .parse(value),
  )
  .handler(async ({ data }) => {
    const { analyzeCovloDocumentSection } = await import("./covlo-document.functions");
    const review = await analyzeCovloDocumentSection({ data });
    return {
      ...review,
      chunks: review.chunks.map((chunk) => ({
        ...chunk,
        analysis: { ...chunk.analysis, rows: reviewSmartProposals(chunk.analysis.rows) },
      })),
    };
  });

export const validateSmartImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => smartRequest.parse(value))
  .handler(async ({ data, context }) => {
    const { requireDocumentAction } = await import("./document-permissions.server");
    await requireDocumentAction(context.supabase, data.pharmacyId, data.branchId, "edit");
    const { smartImportRepository } = await import("./pharmacy-service.server");
    const repo = await smartImportRepository(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    const { autofillInventoryRows, createInventorySkuAllocator } =
      await import("./inventory-import");
    const proposed = autofillInventoryRows(
      data.rows as EntryRow[],
      repo.products,
      repo.references,
      createInventorySkuAllocator([...repo.products, ...(data.rows as EntryRow[])]),
    );
    const { completeTmdaMedicineDetails, getTmdaReference } =
      await import("./tmda-reference.server");
    await completeTmdaMedicineDetails(proposed);
    const { catalogue } = await getTmdaReference();
    const { planCellCompletion } = await import("./smart-cell-completion");
    const completion = planCellCompletion(
      data.rows as EntryRow[],
      proposed,
      repo.products,
      repo.references,
      catalogue,
      repo.branchCode,
      { businessName: repo.access.business?.name ?? "" },
    );
    const checked = validateSmartRows(
      completion.rows,
      repo.products,
      repo.references,
      repo.branchCode,
      data.mode,
      repo.access.business?.name ?? "",
    );
    const { validateTmdaMedicineDetails } = await import("./tmda-reference.server");
    return {
      ...checked,
      cellHints: completion.hints,
      completionEvidence: completion.evidence,
      referenceWarnings: [
        ...proposed.warnings,
        ...(await validateTmdaMedicineDetails(checked.rows)),
      ],
    };
  });

export const autofillSmartImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    smartRequest
      .extend({
        rows: smartRequest.shape.rows.max(40),
        reservedSkus: z.array(z.string().max(80)).max(5000).default([]),
        reservedBarcodes: z.array(z.string().max(80)).max(5000).default([]),
      })
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const { smartImportRepository } = await import("./pharmacy-service.server");
    const { requireDocumentAction } = await import("./document-permissions.server");
    await requireDocumentAction(context.supabase, data.pharmacyId, data.branchId, "analyze");
    await requireDocumentAction(context.supabase, data.pharmacyId, data.branchId, "edit");
    const repo = await smartImportRepository(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    const { autofillInventoryRows, createInventorySkuAllocator } =
      await import("./inventory-import");
    const result = autofillInventoryRows(
      data.rows as EntryRow[],
      repo.products,
      repo.references,
      createInventorySkuAllocator([
        ...repo.products,
        ...(data.rows as EntryRow[]),
        ...data.reservedSkus.map((sku) => ({ sku })),
      ]),
      undefined,
      data.reservedBarcodes,
    );
    const { suggestImportCategory } = await import("./import-suggestions.functions");
    const { completeTmdaMedicineDetails } = await import("./tmda-reference.server");
    await completeTmdaMedicineDetails(result);
    const { completeVerifiedMedicineDetails } = await import("./smart-import-reference.server");
    await completeVerifiedMedicineDetails(result);
    const cache = new Map<string, string | null>();
    for (const [index, row] of result.rows.entries()) {
      if (
        !row["name"] ||
        row["category_name"]?.trim() ||
        repo.references["category_name"]?.some((ref) => ref.value === row["category_name"])
      )
        continue;
      const details = [
        "name",
        "generic_name",
        "brand_name",
        "dosage_form",
        "strength",
        "description",
      ]
        .map((key) => row[key] ?? "")
        .join(" / ");
      if (!cache.has(details)) {
        try {
          const suggestion = await suggestImportCategory({
            data: {
              pharmacyId: data.pharmacyId,
              unmatchedCategory: row["category_name"] || "Missing category",
              details: details.slice(0, 4000),
            },
          });
          cache.set(details, suggestion.category?.name ?? null);
          if (suggestion.error) result.warnings.push(suggestion.error);
        } catch {
          cache.set(details, null);
          result.warnings.push("Category AI unavailable; unresolved fields retained.");
        }
      }
      const name = cache.get(details);
      if (name && repo.references["category_name"]?.some((ref) => ref.value === name)) {
        result.evidence.push({
          row: index + 2,
          field: "category_name",
          original: row["category_name"] ?? "",
          value: name,
          source: "AI selection from authorized categories; review required",
        });
        row["category_name"] = name;
      }
    }
    const { getTmdaReference } = await import("./tmda-reference.server");
    const { catalogue } = await getTmdaReference();
    const { planCellCompletion } = await import("./smart-cell-completion");
    const completion = planCellCompletion(
      data.rows as EntryRow[],
      result,
      repo.products,
      repo.references,
      catalogue,
      repo.branchCode,
      { businessName: repo.access.business?.name ?? "" },
    );
    const checked = validateSmartRows(
      completion.rows,
      repo.products,
      repo.references,
      repo.branchCode,
      data.mode,
      repo.access.business?.name ?? "",
    );
    return {
      ...result,
      ...checked,
      cellHints: completion.hints,
      evidence: [...completion.evidence, ...checked.normalizations],
    };
  });

export const commitSmartImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    smartRequest
      .extend({ confirmed: z.literal(true), fileName: z.string().min(1).max(120) })
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const { requireDocumentAction } = await import("./document-permissions.server");
    await requireDocumentAction(context.supabase, data.pharmacyId, data.branchId, "import");
    await requireDocumentAction(context.supabase, data.pharmacyId, data.branchId, "edit");
    const { smartImportRepository } = await import("./pharmacy-service.server");
    const repo = await smartImportRepository(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    const checked = validateSmartRows(
      data.rows as EntryRow[],
      repo.products,
      repo.references,
      repo.branchCode,
      data.mode,
      repo.access.business?.name ?? "",
    );
    if (checked.issues.length)
      throw new Error(
        `${checked.issues.length} validation checks remain. ${checked.issues[0]?.reason}`,
      );
    if (checked.postingRows.some((row) => Number(row["quantity"]) > 0) && !repo.access.canReceive)
      throw new Error("Stock receipt permission is required.");
    const { createHash } = await import("node:crypto");
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ module: "products", rows: checked.postingRows }))
      .digest("hex");
    const { data: result, error } = await context.supabase.rpc("import_business_rows", {
      _pharmacy: data.pharmacyId,
      _module: "products",
      _rows: checked.postingRows,
      _fingerprint: fingerprint,
      _file_name: data.fileName,
    });
    if (error) throw new Error(error.message);
    return result as {
      status: string;
      successful_count: number;
      failed_count: number;
      error?: string;
    };
  });
