import { z } from "zod";
import { SMART_COLUMNS, type SmartChange } from "./smart-import";
import type { EntryRow } from "./entry-model";

export const SMART_MEMORY_TITLE = "[smart-import-memory:v1]";
export const transformationSchema = z
  .object({
    kind: z.enum(["fill_down", "fill_up", "copy", "trim"]),
    column: z.enum(SMART_COLUMNS as [string, ...string[]]),
    sourceColumn: z.enum(SMART_COLUMNS as [string, ...string[]]).nullable(),
  })
  .strict();
export type SmartTransformation = z.infer<typeof transformationSchema>;
export const memoryRuleSchema = z
  .object({
    id: z.string().uuid(),
    task: z.string().max(1200),
    operations: z.array(transformationSchema).max(12),
    createdAt: z.string().datetime(),
  })
  .strict();
export type SmartMemoryRule = z.infer<typeof memoryRuleSchema>;
export const automatedColumns = new Set([
  "generic_name",
  "brand_name",
  "category_name",
  "description",
  "dosage_form",
  "unit_of_measurement",
  "packaging",
  "supplier_name",
]);

/** Manual transforms copy real cells only. AI/saved automation cannot modify protected fields. */
export function transformSmartRows(
  rows: EntryRow[],
  operation: SmartTransformation,
  options: {
    sources?: string[];
    excluded?: Set<number>;
    automated?: boolean;
  } = {},
) {
  transformationSchema.parse(operation);
  if (options.automated && !automatedColumns.has(operation.column))
    throw new Error(
      "Automatic rules cannot change prices, quantities, expiry, batches, identifiers or prescription flags.",
    );
  const next = rows.map((row) => ({ ...row }));
  const changes: SmartChange[] = [];
  const indices = rows.map((_, index) => index);
  if (operation.kind === "fill_up") indices.reverse();
  let donor: { value: string; row: number } | null = null;
  let group: string | undefined;
  for (const index of indices) {
    const source = options.sources?.[index];
    if (source !== group || options.excluded?.has(index)) donor = null;
    group = source;
    if (options.excluded?.has(index)) continue;
    const before = next[index]![operation.column] ?? "";
    let value = before;
    let provenance = "";
    if (operation.kind === "trim") {
      value = before.trim();
      provenance = "Trimmed whitespace from existing cell";
    } else if (operation.kind === "copy") {
      if (!operation.sourceColumn) throw new Error("Choose a source column.");
      if (!before.trim()) {
        value = next[index]![operation.sourceColumn] ?? "";
        provenance = `Copied existing ${operation.sourceColumn} from row ${index + 1}; not an inferred medicine identity`;
      }
    } else if (before.trim()) donor = { value: before, row: index + 1 };
    else if (donor) {
      value = donor.value;
      provenance = `${operation.kind === "fill_down" ? "Fill Down" : "Fill Up"} from row ${donor.row}, ${operation.column}; review shared context`;
    }
    if (value !== before && value.trim()) {
      next[index]![operation.column] = value;
      changes.push({
        row: index + 2,
        field: operation.column,
        original: before,
        value,
        source: provenance,
      });
    }
  }
  return { rows: next, changes };
}
