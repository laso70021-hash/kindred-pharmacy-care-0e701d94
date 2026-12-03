import { z } from "zod";
import { ENTRY_MODELS, validateEntries, type EntryRow, type EntryReferences } from "./entry-model";
import type { ProductProposal } from "./covlo-documents";
import { normalizeSmartImportDate } from "./smart-import-defaults";
import { normalizeImportValue } from "./import-normalize";
export const SMART_COLUMNS = ENTRY_MODELS.products.fields.map((field) => field.key);
const cells = Object.fromEntries(
  SMART_COLUMNS.map((key) => [key, z.string().max(4000).optional()]),
);
export const smartRowSchema = z.object(cells).strict();
export const smartScope = z
  .object({ pharmacyId: z.string().uuid(), branchId: z.string().uuid() })
  .strict();
export type SmartImportMode = "receive" | "catalogue";
export const smartRequest = smartScope
  .extend({
    rows: z.array(smartRowSchema).min(1).max(5000),
    mode: z.enum(["receive", "catalogue"]).default("receive"),
  })
  .strict();
export type SmartIssue = { row: number; column: string; reason: string };
export type SmartChange = {
  row: number;
  field: string;
  original: string;
  value: string;
  source: string;
};
/** Unverified model inferences remain in source notes, rather than becoming medicine facts. */
export function reviewSmartProposals(proposals: ProductProposal[]) {
  return proposals.map((original) => {
    const row = structuredClone(original);
    for (const field of ["generic_name", "brand_name", "dosage_form", "packaging"] as const) {
      if (row[field] && row.suggested_fields.includes(field)) {
        row.issues.push(
          `Proposed ${field}: ${row[field]}. Retained as a source note until verified.`,
        );
        row[field] = null;
      }
    }
    if (
      row.strength &&
      !/^\d+(?:\.\d+)?\s*(?:mcg|mg|g|IU|%)(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|g))?$/i.test(
        row.strength.trim(),
      )
    ) {
      row.issues.push(
        `Unverified strength '${row.strength}' needs source or catalogue verification.`,
      );
      row.strength = null;
    }
    return row;
  });
}
export function validateSmartRows(
  rows: EntryRow[],
  existing: EntryRow[],
  references: EntryReferences,
  branchCode: string,
  mode: SmartImportMode = "receive",
  businessName = "",
) {
  const normalizations: SmartChange[] = [];
  const scoped: EntryRow[] = rows.map((row, index) => {
    const original = row["expiry_date"] ?? "";
    const normalized = normalizeSmartImportDate(original);
    const unitField = ENTRY_MODELS.products.fields.find(
      (field) => field.key === "unit_of_measurement",
    )!;
    const sourceUnit = row["unit_of_measurement"] ?? "";
    const unit = normalizeImportValue(unitField, sourceUnit);
    if (unit !== sourceUnit)
      normalizations.push({
        row: index + 2,
        field: "unit_of_measurement",
        original: sourceUnit,
        value: unit,
        source: "Canonical unit wording; no quantity or package conversion",
      });
    if (normalized !== original)
      normalizations.push({
        row: index + 2,
        field: "expiry_date",
        original,
        value: normalized,
        source:
          "Normalized a fully written date (MM/DD/YYYY or year-first); calendar day unchanged",
      });
    return {
      ...row,
      unit_of_measurement: unit,
      ...(normalized !== original ? { expiry_date: normalized } : {}),
      branch_code: branchCode,
    };
  });
  // Catalogue-only is an explicit operation, not an inferred zero stock quantity.
  // Keep source receipt data in the preview; only the transaction omits receiving stock.
  let postingRows: EntryRow[] =
    mode === "catalogue"
      ? scoped.map((row) => ({
          ...row,
          quantity: "0",
          batch_number: "",
          expiry_date: "",
          description: [
            row["description"],
            `Catalogue-only import; opening stock not received. Source quantity: ${row["quantity"] || "unknown"}; batch: ${row["batch_number"] || "unknown"}; expiry: ${row["expiry_date"] || "unknown"}.`,
          ]
            .filter(Boolean)
            .join("\n"),
        }))
      : scoped;
  // A business-name stock-source alias is not an external supplier identity.
  // Preserve it in the existing product notes when no real supplier record exists.
  const selfSource =
    businessName.trim() &&
    !references["supplier_name"]?.some(
      (item) => item.value.toLowerCase() === businessName.trim().toLowerCase(),
    );
  if (selfSource)
    postingRows = postingRows.map((row) => {
      if (row["supplier_name"]?.trim().toLowerCase() !== businessName.trim().toLowerCase())
        return row;
      return {
        ...row,
        supplier_name: "",
        description: [
          row["description"],
          `Business stock source (configured default): ${businessName.trim()}`,
        ]
          .filter(Boolean)
          .join("\n"),
      };
    });
  const issues = validateEntries("products", postingRows, existing, references);
  for (const [index, row] of postingRows.entries()) {
    for (const field of ["cost_price", "selling_price", "quantity", "is_prescription_required"])
      if (
        !row[field]?.trim() &&
        !issues.some((issue) => issue.row === index + 2 && issue.column === field)
      )
        issues.push({
          row: index + 2,
          column: field,
          reason:
            "A verified value is required; missing values are never treated as zero or false.",
        });
    if (row["quantity"]?.trim() && !Number.isInteger(Number(row["quantity"])))
      issues.push({
        row: index + 2,
        column: "quantity",
        reason: "Quantity must be a whole number; it will not be rounded.",
      });
  }
  const plannedCategories = new Map<string, string>();
  for (const row of scoped) {
    const name = row['category_name']?.trim() ?? '';
    const key = name.toLowerCase();
    if (name && !plannedCategories.has(key) && !references['category_name']?.some(ref => ref.value.trim().toLowerCase() === key)) plannedCategories.set(key, name);
  }
  const newCategories = [...plannedCategories.values()];
  return { rows: scoped, postingRows, issues, normalizations, newCategories };
}
