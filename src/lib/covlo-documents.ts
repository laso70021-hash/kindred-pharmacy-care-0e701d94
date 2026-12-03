import { z } from "zod";

export const DOCUMENT_LIMITS = {
  bytes: 12 * 1024 * 1024,
  pages: 50,
  sources: 20000,
  rows: 5000,
  chunkChars: 12000,
  chunkSources: 25,
  chunks: 200,
} as const;
export const documentKind = z.enum(["inventory", "prescription", "general"]);
/** Shared request contract so upload callers can be tested against the real strict API. */
export const documentStartInput = z
  .object({
    pharmacyId: z.string().uuid(),
    branchId: z.string().uuid(),
    kind: documentKind,
    name: z.string().min(1).max(120),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
    chunks: z.number().int().min(1).max(200),
    sources: z.number().int().min(1).max(20000),
  })
  .strict();
const text = (max = 300) => z.string().max(max).nullable();
const amount = z.number().finite().min(0).max(1e12).nullable();
export const productProposalSchema = z
  .object({
    existing_product_id: z.string().uuid().nullable(),
    source_name: z.string().min(1).max(500),
    name: text(),
    sku: text(80),
    generic_name: text(),
    brand_name: text(),
    dosage_form: text(100),
    strength: text(100),
    unit_of_measurement: text(80),
    packaging: text(200),
    category_name: text(100),
    quantity: amount,
    cost_price: amount,
    selling_price: amount,
    batch_number: text(100),
    expiry_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    source_refs: z.array(z.string().max(150)).min(1).max(100),
    suggested_fields: z.array(z.string().max(80)).max(20),
    issues: z.array(z.string().max(500)).max(20),
  })
  .strict();
export const prescriptionProposalSchema = z
  .object({
    patient_name: text(200),
    patient_phone: text(50),
    prescriber: text(200),
    notes: text(4000),
    source_refs: z.array(z.string().max(150)).min(1).max(100),
    medicines: z
      .array(
        z
          .object({
            written_name: z.string().min(1).max(300),
            product_id: z.string().uuid().nullable(),
            quantity: z.number().int().positive().max(100000).nullable(),
            instructions: z.string().max(1000),
            uncertain: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    issues: z.array(z.string().max(500)).max(20),
  })
  .strict();
export const documentAnalysisSchema = z
  .object({
    document_type: z.enum([
      "inventory",
      "prescription",
      "other",
      "sales_report",
      "stock_valuation",
      "financial_report",
    ]),
    summary: z.string().max(2000),
    rows: z.array(productProposalSchema).max(500),
    prescriptions: z.array(prescriptionProposalSchema).max(100),
    ignored: z
      .array(z.object({ source_ref: z.string().max(150), reason: z.string().max(300) }).strict())
      .max(300),
    warnings: z.array(z.string().max(500)).max(30),
  })
  .strict();
export type ProductProposal = z.infer<typeof productProposalSchema>;
export type PrescriptionProposal = z.infer<typeof prescriptionProposalSchema>;
export type DocumentAnalysis = z.infer<typeof documentAnalysisSchema>;
export type DocumentSource = { ref: string; text: string; image?: string };
export type DocumentChunk = { sources: DocumentSource[]; context: string };
export type ExtractedDocument = {
  name: string;
  fingerprint: string;
  chunks: DocumentChunk[];
  sourceCount: number;
  pages: number;
  format: string;
};
export interface DocumentReview {
  id: string;
  pharmacy_id: string;
  branch_id: string;
  thread_id: string | null;
  kind: "inventory" | "prescription" | "general";
  file_name: string;
  fingerprint: string;
  expected_chunks: number;
  source_count: number;
  revision: number;
  status: "draft" | "committed";
  chunks: { index: number; hash: string; analysis: DocumentAnalysis }[];
  result: Record<string, string | number | string[]> | null;
}

/** Preserve every extracted source; limits are errors, never silent truncation. */
export function chunkDocument(sources: DocumentSource[], context = ""): DocumentChunk[] {
  if (!sources.length) throw new Error("No readable content was found in this document.");
  if (sources.length > DOCUMENT_LIMITS.sources)
    throw new Error(
      "This document is too large. Split it into smaller files; no rows were imported.",
    );
  if (new Set(sources.map((s) => s.ref)).size !== sources.length)
    throw new Error("Document source references must be unique.");
  const chunks: DocumentChunk[] = [];
  let current: DocumentSource[] = [],
    length = 0;
  for (const source of sources) {
    if (source.text.length > DOCUMENT_LIMITS.chunkChars)
      throw new Error(
        `Source ${source.ref} is too long. Split that page or cell before uploading.`,
      );
    const size = source.text.length + (source.image ? 8000 : 0);
    if (
      current.length &&
      (length + size > DOCUMENT_LIMITS.chunkChars || current.length >= DOCUMENT_LIMITS.chunkSources)
    ) {
      chunks.push({ sources: current, context });
      current = [];
      length = 0;
    }
    current.push(source);
    length += size;
  }
  if (current.length) chunks.push({ sources: current, context });
  if (chunks.length > DOCUMENT_LIMITS.chunks)
    throw new Error("Too many document sections. Split the document; no rows were imported.");
  return chunks;
}

export function validateDocumentAnalysis(
  value: unknown,
  refs: Set<string>,
  kind: DocumentReview["kind"],
): DocumentAnalysis {
  const result = documentAnalysisSchema.parse(value);
  if (
    kind !== "general" &&
    ["inventory", "prescription"].includes(result.document_type) &&
    result.document_type !== kind
  )
    throw new Error(
      `This document appears to be ${result.document_type}. Choose the matching review type.`,
    );
  if (
    (!["inventory", "prescription"].includes(result.document_type) &&
      (result.rows.length || result.prescriptions.length)) ||
    (kind === "inventory" && result.prescriptions.length) ||
    (kind === "prescription" && result.rows.length)
  )
    throw new Error("The result mixed inventory and prescription records. Nothing was imported.");
  const used = new Set([
    ...result.rows.flatMap((r) => r.source_refs),
    ...result.prescriptions.flatMap((r) => r.source_refs),
    ...result.ignored.map((r) => r.source_ref),
  ]);
  if ([...used].some((ref) => !refs.has(ref)))
    throw new Error("The analysis referenced a source outside this document section.");
  if ([...refs].some((ref) => !used.has(ref)))
    throw new Error(
      "Some document rows were not accounted for. Review this section again; no rows were imported.",
    );
  return result;
}

export const normalizedProductName = (name: string) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
export function validateProductProposal(row: ProductProposal, receiveStock: boolean): string[] {
  const errors: string[] = [];
  if (!row.name?.trim()) errors.push("Product name");
  if (!row.sku?.trim()) errors.push("SKU");
  if (!row.unit_of_measurement?.trim()) errors.push("Selling unit");
  if (row.selling_price === null) errors.push("Selling price");
  if (row.cost_price === null) errors.push("Purchase cost");
  if (receiveStock) {
    if (row.quantity === null || !Number.isInteger(row.quantity) || row.quantity > 1000000)
      errors.push("Whole-number quantity");
    if ((row.quantity ?? 0) > 0) {
      if (!row.batch_number?.trim()) errors.push("Batch number");
      if (
        !row.expiry_date ||
        !/^\d{4}-\d{2}-\d{2}$/.test(row.expiry_date) ||
        Number.isNaN(Date.parse(row.expiry_date)) ||
        new Date(row.expiry_date).toISOString().slice(0, 10) !== row.expiry_date
      )
        errors.push("Verified expiry date");
    }
  }
  return errors;
}

export function reviewProductRows(review: DocumentReview): ProductProposal[] {
  return [...review.chunks]
    .sort((a, b) => a.index - b.index)
    .flatMap((chunk) => chunk.analysis.rows);
}
export function reviewPrescriptions(review: DocumentReview): PrescriptionProposal[] {
  return [...review.chunks]
    .sort((a, b) => a.index - b.index)
    .flatMap((chunk) => chunk.analysis.prescriptions);
}
export function safeCsvValue(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
