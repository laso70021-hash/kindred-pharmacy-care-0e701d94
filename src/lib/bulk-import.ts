import { z } from "zod";
import { normalizeProductUnit } from './import-normalize';
import { completeProductImportRows } from './product-import-defaults';
export const BULK_LIMITS = {
  bytes: 20 * 1024 * 1024,
  pages: 20,
  rows: 5000,
  columns: 100,
  partBytes: 1024 * 1024,
  aiRows: 25,
} as const;
/** Google Drive desktop shortcuts contain a document reference, not worksheet rows. */
export function googleSheetShortcutUrl(text: string): string {
  let shortcut;
  try {
    shortcut = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("This Google Sheets shortcut cannot be read. Paste the document link instead.");
  }
  const id = shortcut?.doc_id;
  if (typeof id === "string" && /^[A-Za-z0-9_-]+$/.test(id))
    return "https://docs.google.com/spreadsheets/d/" + id;
  if (typeof shortcut?.url === "string") {
    const url = new URL(shortcut.url);
    const match = /^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/.exec(url.pathname);
    if (url.origin === "https://docs.google.com" && match)
      return "https://docs.google.com/spreadsheets/d/" + match[1];
  }
  throw new Error("Choose a Google Sheets shortcut or paste the document link.");
}
export const BULK_KEYS = [
  "name",
  "generic_name",
  "brand_name",
  "category_name",
  "description",
  "sku",
  "barcode",
  "dosage_form",
  "strength",
  "unit_of_measurement",
  "packaging",
  "cost_price",
  "selling_price",
  "min_stock_level",
  "supplier_name",
  "is_prescription_required",
  "is_active",
  "quantity",
  "branch_code",
  "batch_number",
  "expiry_date",
] as const;
export type BulkField = (typeof BULK_KEYS)[number];
export const BULK_REQUIRED: BulkField[] = [
  "name",
  "quantity",
  "cost_price",
  "selling_price",
  "category_name",
];
export const BULK_NUMERIC: BulkField[] = [
  "quantity",
  "cost_price",
  "selling_price",
  "min_stock_level",
];
export const BULK_PROTECTED: BulkField[] = [
  "quantity",
  "cost_price",
  "selling_price",
  "barcode",
  "batch_number",
  "expiry_date",
];
export const BULK_FIELDS: { key: BulkField; label: string; width: number; core?: boolean }[] = [
  { key: "name", label: "Product name", width: 270, core: true },
  { key: "quantity", label: "Quantity", width: 96, core: true },
  { key: "cost_price", label: "Buying price", width: 112, core: true },
  { key: "selling_price", label: "Selling price", width: 112, core: true },
  { key: "category_name", label: "Category", width: 200, core: true },
  { key: "dosage_form", label: "Form", width: 110, core: true },
  { key: "strength", label: "Strength", width: 100, core: true },
  { key: "unit_of_measurement", label: "Unit", width: 110, core: true },
  { key: "expiry_date", label: "Expiry", width: 118, core: true },
  { key: "batch_number", label: "Batch", width: 110, core: true },
  { key: "generic_name", label: "Generic name", width: 170 },
  { key: "brand_name", label: "Brand", width: 130 },
  { key: "packaging", label: "Packaging", width: 120 },
  { key: "sku", label: "SKU", width: 110 },
  { key: "barcode", label: "Barcode", width: 130 },
  { key: "supplier_name", label: "Supplier", width: 150 },
  { key: "min_stock_level", label: "Min stock", width: 96 },
  { key: "is_prescription_required", label: "Prescription", width: 110 },
  { key: "is_active", label: "Active", width: 84 },
  { key: "description", label: "Description", width: 200 },
  { key: "branch_code", label: "Branch", width: 90 },
];
export const bulkValuesSchema = z
  .object(
    Object.fromEntries(BULK_KEYS.map((key) => [key, z.string().max(4000)])) as Record<
      BulkField,
      z.ZodString
    >,
  )
  .strict();
export type BulkValues = Record<BulkField, string>;
export const cellMetaSchema = z
  .object({
    source: z.enum(["source", "ai", "corrected", "user", "user_bulk", "default", "suggestion"]),
    original: z.string().nullable(),
    confidence: z.number().min(0).max(1).nullable(),
    suggestion: z.string().optional(),
    sourceRef: z.string().optional(),
  })
  .strict();
export type BulkCellMeta = z.infer<typeof cellMetaSchema>;
export type BulkMeta = Partial<Record<BulkField, BulkCellMeta>>;
export type BulkMode = "new" | "update_stock" | "skip" | "unresolved";
export interface BulkRow {
  id: string;
  job_id: string;
  sheet_name: string;
  row_index: number;
  values_json: BulkValues;
  meta_json: BulkMeta;
  revision: number;
  mode: BulkMode;
  existing_product_id: string | null;
  match_label?: string | null;
  status: "review" | "committed" | "skipped" | "undone";
  errors_json: Partial<Record<BulkField, string>>;
  created_product_id?: string | null;
  created_batch_id?: string | null;
  pending_quantity?: number;
  enrichment_pending?: boolean;
}
export interface BulkMapping {
  source: number;
  target: BulkField | null;
  confidence: number;
  userOverridden?: boolean;
}
export interface BulkSheet {
  name: string;
  headers: string[];
  rows: string[][];
  cellEvidence?: BulkMeta[];
  mapping: BulkMapping[];
  warnings: string[];
}
export interface BulkJob {
  id: string;
  pharmacy_id: string;
  branch_id: string;
  created_by: string;
  file_name: string;
  file_type: string;
  status: string;
  step: number;
  progress: string;
  revision: number;
  selected_sheet: string;
  sheet_names: string[];
  summary_json: Record<string, number | string>;
  warnings_json: string[];
  error_message: string | null;
  created_at: string;
  committed_at: string | null;
  undone_at: string | null;
  scan_status: string;
}
export const bulkToken = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const aliases: Partial<Record<BulkField, string[]>> = {
  name: [
    "product",
    "productname",
    "item",
    "itemname",
    "medicine",
    "drug",
    "medicinename",
    "bidhaa",
    "jina",
  ],
  generic_name: ["generic", "activeingredient"],
  brand_name: ["brand"],
  category_name: ["category", "group", "class", "kundi"],
  sku: ["code", "itemcode", "productcode"],
  dosage_form: ["form", "presentation"],
  strength: ["dose", "potency"],
  unit_of_measurement: ["unit", "uom", "unitofmeasure", "sellingunit"],
  packaging: ["pack", "packsize", "packing"],
  quantity: ["qty", "stock", "onhand", "balance", "stockonhand", "idadi", "units"],
  cost_price: [
    "cost",
    "buyingprice",
    "buyprice",
    "purchaseprice",
    "unitcost",
    "buying",
    "buyingpricetzs",
  ],
  selling_price: [
    "selling",
    "sellprice",
    "retail",
    "retailprice",
    "saleprice",
    "salesprice",
    "sellingpricetzs",
  ],
  min_stock_level: ["minstock", "minimumstock", "reorder", "reorderlevel"],
  supplier_name: ["supplier", "vendor"],
  is_prescription_required: ["prescription", "rx"],
  is_active: ["active"],
  branch_code: ["branch", "branchcode"],
  batch_number: ["batch", "batchno", "lot"],
  expiry_date: ["expiry", "exp", "expdate", "expirationdate"],
};
export function mapBulkColumns(headers: string[]): BulkMapping[] {
  const used = new Set<BulkField>();
  return headers.map((header, source) => {
    const key = bulkToken(header);
    const target =
      BULK_KEYS.find(
        (field) => !used.has(field) && (bulkToken(field) === key || aliases[field]?.includes(key)),
      ) ?? null;
    if (target) used.add(target);
    return { source, target, confidence: target ? (bulkToken(target) === key ? 1 : 0.95) : 0 };
  });
}
export function emptyBulkValues(branch = ""): BulkValues {
  return {
    ...Object.fromEntries(BULK_KEYS.map((key) => [key, ""])),
    min_stock_level: "0",
    is_prescription_required: "false",
    is_active: "true",
    branch_code: branch,
  } as BulkValues;
}
export function normalizeBulkValue(field: BulkField, raw: unknown): string {
  let value = String(raw ?? "").trim();
  if (["-", "—", "N/A", "null"].includes(value)) return "";
  if (BULK_NUMERIC.includes(field)) {
    value = value.replace(/^(?:TSh|TZS|Tshs)\.?\s*/i, "").replace(/\s/g, "");
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replaceAll(",", "");
    else if (/^\d+,\d{1,2}$/.test(value)) value = value.replace(",", ".");
  }
  if (field === "expiry_date") {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
    if (match) value = `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}`;
  }
  if (field === "is_active" || field === "is_prescription_required") {
    if (/^(true|yes|y|1|rx)$/i.test(value)) return "true";
    if (/^(false|no|n|0)$/i.test(value)) return "false";
  }
  if (field === "unit_of_measurement") value = normalizeProductUnit(value);
  return value;
}
export function mappedBulkRow(
  cells: string[],
  mapping: BulkMapping[],
  branch: string,
  sourceRef: string,
  importedAt = new Date(),
) {
  const values = emptyBulkValues(branch),
    meta: BulkMeta = {};
  for (const key of [
    "min_stock_level",
    "is_prescription_required",
    "is_active",
    "branch_code",
  ] as BulkField[])
    meta[key] = { source: "default", original: null, confidence: 1 };
  for (const column of mapping) {
    if (!column.target) continue;
    const raw = cells[column.source] ?? "";
    values[column.target] = normalizeBulkValue(column.target, raw);
    meta[column.target] = {
      source: "source",
      original: raw,
      confidence: column.confidence,
      sourceRef,
    };
  }
  applyBulkProductDefaults(values, meta, importedAt);
  return { values, meta };
}

export function applyBulkProductDefaults(values: BulkValues, meta: BulkMeta, importedAt = new Date()) {
  const completed = completeProductImportRows([values], importedAt)[0]!;
  for (const field of BULK_KEYS) {
    const value = completed[field] ?? '';
    if (value === values[field]) continue;
    meta[field] = {source:'default', original:meta[field]?.original ?? (values[field] || null), confidence:1,
      ...(field === 'expiry_date' ? {sourceRef:'Import date + 3 years default; not manufacturer-verified'} : {}),
    };
    values[field] = value;
  }
}
export function validBulkDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function bulkRowErrors(
  row: Pick<BulkRow, "values_json" | "mode">,
  categories: string[],
  branchCode: string,
): Partial<Record<BulkField, string>> {
  if (row.mode === "skip") return {};
  const values = row.values_json,
    errors: Partial<Record<BulkField, string>> = {};
  for (const key of BULK_REQUIRED) if (!values[key]?.trim()) errors[key] = "Required";
  for (const key of BULK_NUMERIC)
    if (
      values[key] &&
      (!/^(?:\d+)(?:\.\d+)?$/.test(values[key]) ||
        !Number.isFinite(Number(values[key])) ||
        Number(values[key]) > 1e12)
    )
      errors[key] = "Enter a non-negative number";
  for (const key of ["quantity", "min_stock_level"] as BulkField[])
    if (
      values[key] &&
      (!Number.isSafeInteger(Number(values[key])) || Number(values[key]) > 2147483647)
    )
      errors[key] = "Enter a non-negative whole number";
  if (values.category_name && !categories.includes(values.category_name))
    errors.category_name = "Choose an active category from this business";
  if (values.branch_code && values.branch_code !== branchCode)
    errors.branch_code = "Use the selected branch code";
  if (values.expiry_date && !validBulkDate(values.expiry_date))
    errors.expiry_date = "Use a valid YYYY-MM-DD date";
  for (const key of ["is_active", "is_prescription_required"] as BulkField[])
    if (values[key] && !["true", "false"].includes(values[key])) errors[key] = "Use true or false";
  if (row.mode === "unresolved") errors.name = "Review the existing product match";
  return errors;
}
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
export function learnedMarkup(rows: Pick<BulkRow, "values_json" | "meta_json">[]): number | null {
  const ratios = rows
    .filter(
      (row) =>
        row.meta_json.selling_price?.source === "user" &&
        Number(row.values_json.cost_price) > 0 &&
        row.values_json.selling_price.trim() !== "",
    )
    .map((row) => Number(row.values_json.selling_price) / Number(row.values_json.cost_price))
    .filter(Number.isFinite);
  if (ratios.length < 3) return null;
  const middle = median(ratios);
  return middle > 0 && Math.max(...ratios) - Math.min(...ratios) <= middle * 0.25
    ? middle - 1
    : null;
}
export function suggestedSellingPrice(cost: number, markup: number): number {
  const value = cost * (1 + markup),
    step = value < 500 ? 10 : value < 5000 ? 50 : 100;
  return Math.round(value / step) * step;
}
export function learnedQuantity(rows: Pick<BulkRow, "values_json" | "meta_json">[]): string | null {
  const examples = rows
    .filter(
      (row) => row.meta_json.quantity?.source === "user" && /^\d+$/.test(row.values_json.quantity),
    )
    .map((row) => String(Number(row.values_json.quantity)));
  if (examples.length < 3) return null;
  const counts = new Map<string, number>();
  for (const value of examples) counts.set(value, (counts.get(value) ?? 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  return sorted[0] && sorted[0][1] >= 2 && (sorted.length === 1 || sorted[0][1] > sorted[1]![1])
    ? sorted[0][0]
    : null;
}
export function privateColumn(header: string) {
  return /patient|phone|mobile|telephone|passport|nationalid|dateofbirth|dob|contact|customername|email|address|prescriber/i.test(
    bulkToken(header),
  );
}
export function safeCsvValue(value: string) {
  return /^[=+@\-\t\r]/.test(value) ? "'" + value : value;
}
export function pasteBulkCells(
  rows: BulkRow[],
  start: number,
  keys: BulkField[],
  startColumn: number,
  text: string,
): { rows: BulkRow[]; extra: BulkValues[] } {
  const pasted = text
    .replace(/\r\n/g, "\n")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t"));
  if (start + pasted.length > BULK_LIMITS.rows) throw new Error("Import at most 5,000 rows");
  const next = [...rows],
    extra: BulkValues[] = [];
  for (const [dy, cells] of pasted.entries()) {
    const source = next[start + dy],
      values = source
        ? { ...source.values_json }
        : emptyBulkValues(rows[0]?.values_json.branch_code),
      meta: BulkMeta = source ? { ...source.meta_json } : {};
    for (const [dx, value] of cells.entries()) {
      const key = keys[startColumn + dx];
      if (!key) continue;
      values[key] = normalizeBulkValue(key, value);
      meta[key] = {
        source: "user_bulk",
        original: source?.values_json[key] ?? null,
        confidence: 1,
      };
    }
    if (source) next[start + dy] = { ...source, values_json: values, meta_json: meta };
    else extra.push(values);
  }
  return { rows: next, extra };
}
