import { ENTRY_MODELS, type EntryReferences, type EntryRow } from "./entry-model";
import type { ImportEvidence } from "./inventory-import";
import { normalizedProductName } from "./covlo-documents";
import { matchTmdaMedicine, tmdaStrengths, type TmdaCatalogue } from "./tmda-reference";
import { smartImportDefaultDate, threeYearsAfter } from "./smart-import-defaults";

export type CellHint = {
  kind: "provided" | "filled" | "suggested" | "unavailable";
  reason: string;
  source: string;
  candidates: string[];
};
export type RowHints = Record<string, CellHint>;
export type OwnedCells = Record<string, string>;
export const cellKey = (index: number, column: string) => `${index}:${column}`;
export const hasCellValue = (value: string | undefined) => value != null && value.trim() !== "";
const protectedFields = new Set([
  "cost_price",
  "selling_price",
  "quantity",
  "batch_number",
  "expiry_date",
]);
const identityFields = new Set([
  "name",
  "sku",
  "barcode",
  "generic_name",
  "brand_name",
  "strength",
  "dosage_form",
  "packaging",
]);
const dependentFields = new Set([
  "sku",
  "barcode",
  "generic_name",
  "brand_name",
  "strength",
  "dosage_form",
  "description",
  "category_name",
  "packaging",
  "unit_of_measurement",
  "supplier_name",
  "is_prescription_required",
]);
const reasons: Record<string, string> = {
  name: "Product name unavailable",
  generic_name: "Verified generic name unavailable",
  brand_name: "Brand name unavailable",
  category_name: "Verified category unavailable",
  description: "Verified description unavailable",
  sku: "SKU needs a product identity",
  barcode: "Verified barcode unavailable",
  dosage_form: "Dosage form unavailable",
  strength: "Verified strength unavailable",
  unit_of_measurement: "Selling unit unavailable",
  packaging: "Pack size unavailable",
  cost_price: "Document cost price unavailable",
  selling_price: "Selling price unavailable",
  min_stock_level: "Reorder setting unavailable",
  supplier_name: "Supplier unavailable",
  is_prescription_required: "Pharmacist verification required",
  is_active: "Active status unavailable",
  quantity: "Source quantity unavailable",
  branch_code: "Choose an authorized branch",
  batch_number: "Batch number unavailable",
  expiry_date: "Batch expiry unavailable",
};
export function unavailableCell(column: string): CellHint {
  return {
    kind: "unavailable",
    reason: reasons[column] ?? "Verified detail unavailable",
    source: "",
    candidates: [],
  };
}

function verifiedInventorySource(row: EntryRow, source: string, products: Map<string, EntryRow>) {
  const record = products.get(source);
  if (!record) return false;
  const equal = (a: string | undefined, b: string | undefined) =>
    !!a && !!b && normalizedProductName(a) === normalizedProductName(b);
  if (row["barcode"] && record["barcode"] && !equal(row["barcode"], record["barcode"]))
    return false;
  if (row["sku"] && record["sku"] && !equal(row["sku"], record["sku"])) return false;
  for (const field of ["strength", "dosage_form", "packaging"]) {
    if (
      hasCellValue(row[field]) &&
      hasCellValue(record[field]) &&
      !equal(row[field], record[field])
    )
      return false;
  }
  if (row["name"])
    return [record["name"], record["generic_name"], record["brand_name"]].some((name) =>
      equal(row["name"], name),
    );
  return equal(row["sku"], record["sku"]) || equal(row["barcode"], record["barcode"]);
}
function isVerified(change: ImportEvidence, row: EntryRow, products: Map<string, EntryRow>) {
  if (protectedFields.has(change.field)) return false;
  if (change.source.startsWith("Inventory "))
    return verifiedInventorySource(row, change.source, products);
  if (/\bAI\b|review required|suggestion/i.test(change.source)) return false;
  return /^(TMDA exact medicine record|Dosage form explicitly|Strength explicitly|Parenthetical text|Configured product default|System-generated internal SKU|Generated AfyaDawa internal store barcode|System-generated internal store|Afyadawa.*internal|Internal store|Canonical unit wording|Summary of document)/i.test(
    change.source,
  );
}

/** Only proven completions enter rows. Suggestions and absence explanations remain metadata. */
export function planCellCompletion(
  originals: EntryRow[],
  proposed: { rows: EntryRow[]; evidence: ImportEvidence[] },
  products: EntryRow[],
  references: EntryReferences,
  catalogue: TmdaCatalogue,
  branchCode: string,
  defaults?: { businessName: string; today?: string },
) {
  const evidence: ImportEvidence[] = [];
  const hints: RowHints[] = [];
  const today = defaults?.today ?? smartImportDefaultDate();
  const inventory = new Map(
    products.map((product) => [`Inventory ${product["id"] ?? product["sku"]}`, product]),
  );
  const rowEvidence = new Map<number, ImportEvidence[]>();
  const evidenceByCell = new Map<string, ImportEvidence>();
  for (const item of proposed.evidence) {
    const items = rowEvidence.get(item.row) ?? [];
    items.push(item);
    rowEvidence.set(item.row, items);
    if (item.value === proposed.rows[item.row - 2]?.[item.field])
      evidenceByCell.set(cellKey(item.row - 2, item.field), item);
  }
  const rows = originals.map((original, index) => {
    const next = { ...original };
    const rowHints: RowHints = {};
    const match = matchTmdaMedicine(original, catalogue);
    const conflictingInventory = (rowEvidence.get(index + 2) ?? []).some(
      (change) =>
        change.row === index + 2 &&
        change.source.startsWith("Inventory ") &&
        !verifiedInventorySource(original, change.source, inventory),
    );
    for (const field of ENTRY_MODELS.products.fields) {
      const column = field.key;
      if (hasCellValue(original[column])) {
        rowHints[column] = {
          kind: "provided",
          reason: "Document or user value preserved",
          source: "",
          candidates: [],
        };
        continue;
      }
      if (defaults) {
        const value =
          column === "generic_name" || column === "brand_name"
            ? (original["name"] ?? "")
            : column === "batch_number" && branchCode
              ? `${branchCode}-${today.slice(2, 4)}`
              : column === "expiry_date"
                ? threeYearsAfter(today)
                : column === "supplier_name"
                  ? defaults.businessName
                  : "";
        if (hasCellValue(value)) {
          const explanation =
            column === "expiry_date"
              ? "Import date plus three years; verify the actual package expiry before stock receipt"
              : column === "batch_number"
                ? "Internal branch/year batch label, not a manufacturer batch number"
                : column === "supplier_name"
                  ? "Business name used as the default stock source"
                  : "Product name copied as a name alias, not a verified ingredient or brand identity";
          const source = `Configured import default: ${explanation}`;
          next[column] = value;
          evidence.push({
            row: index + 2,
            field: column,
            original: original[column] ?? "",
            value,
            source,
          });
          rowHints[column] = { kind: "filled", reason: explanation, source, candidates: [] };
          continue;
        }
      }
      const change = evidenceByCell.get(cellKey(index, column));
      if (
        change &&
        hasCellValue(change.value) &&
        isVerified(change, original, inventory) &&
        !(conflictingInventory && /^(Summary of document|TMDA |NLM |openFDA )/.test(change.source))
      ) {
        next[column] = change.value;
        evidence.push(change);
        rowHints[column] = {
          kind: "filled",
          reason: "Filled from verified evidence",
          source: change.source,
          candidates: [],
        };
        continue;
      }
      if (column === "branch_code" && branchCode) {
        next[column] = branchCode;
        const source = "Authorized branch selected for this import";
        evidence.push({
          row: index + 2,
          field: column,
          original: original[column] ?? "",
          value: branchCode,
          source,
        });
        rowHints[column] = { kind: "filled", reason: source, source, candidates: [] };
        continue;
      }
      if (column === "category_name" && match.candidates.length && !match.conflict) {
        const group = match.candidates[0]!.therapeuticGroup;
        const confirmed =
          group &&
          match.candidates.every(
            (item) =>
              normalizedProductName(item.therapeuticGroup) === normalizedProductName(group) &&
              !/veterinary/i.test(item.classification) &&
              /^registered(?:\/|$)/i.test(item.registrationStatus) &&
              (!item.registrationValidUntil ||
                item.registrationValidUntil >= new Date().toISOString().slice(0, 10)),
          );
        const category =
          confirmed &&
          references["category_name"]?.find((item) =>
            [item.value, item.label].some(
              (value) => normalizedProductName(value) === normalizedProductName(group),
            ),
          );
        if (category) {
          const source = `TMDA therapeutic group matches authorized category; retrieved ${catalogue.retrievedAt}; ${match.candidates.map((item) => item.registrationNumber).join(", ")}`;
          next[column] = category.value;
          evidence.push({
            row: index + 2,
            field: column,
            original: "",
            value: category.value,
            source,
          });
          rowHints[column] = {
            kind: "filled",
            reason: "Category confirmed by TMDA and this business",
            source,
            candidates: [],
          };
          continue;
        }
      }
      const hint = unavailableCell(column);
      if (change && hasCellValue(change.value) && !protectedFields.has(column)) {
        hint.kind = "suggested";
        hint.candidates = [change.value];
        hint.source = change.source;
        hint.reason = change.source.startsWith("Inventory ")
          ? "Inventory identity needs confirmation against the whole row"
          : "Suggested value needs confirmation";
      } else if (!protectedFields.has(column)) {
        const fields: Record<string, "generic" | "brand" | "dosageForm"> = {
          generic_name: "generic",
          brand_name: "brand",
          dosage_form: "dosageForm",
        };
        const sourceField = fields[column];
        let options: string[] = [];
        if (sourceField) options = match.candidates.map((item) => item[sourceField]);
        if (column === "strength")
          options = match.candidates.map((item) => {
            const strengths = tmdaStrengths(item.activeIngredient);
            return strengths.length === 1
              ? strengths[0]!
              : strengths.length > 1
                ? item.activeIngredient
                : "";
          });
        options = [...new Set(options.filter(Boolean))].slice(0, 6);
        if (options.length) {
          hint.kind = "suggested";
          hint.candidates = options;
          hint.source = `TMDA reference catalogue, retrieved ${catalogue.retrievedAt}`;
          hint.reason =
            options.length > 1
              ? "Multiple TMDA variants; verify the product"
              : "TMDA candidate needs product confirmation";
        }
        if (match.conflict && !options.length)
          hint.reason = "TMDA strength or dosage form conflicts with this row";
      }
      if (
        column === "category_name" &&
        hint.candidates.length &&
        !references["category_name"]?.some((item) => item.value === hint.candidates[0])
      ) {
        hint.kind = "unavailable";
        hint.candidates = [];
        hint.reason = "Category is not available in this business";
      }
      rowHints[column] = hint;
    }
    hints.push(rowHints);
    return next;
  });
  return { rows, evidence, hints };
}

/** Invalidate only values this process owns; explicit user edits and source zeroes survive. */
export function editCompletionRow(
  row: EntryRow,
  index: number,
  column: string,
  value: string,
  owned: OwnedCells,
) {
  const next = { ...row, [column]: value };
  const ownership = { ...owned };
  delete ownership[cellKey(index, column)];
  if (identityFields.has(column) && row[column] !== value)
    for (const field of dependentFields) {
      const key = cellKey(index, field);
      if (field !== column && hasCellValue(ownership[key]) && row[field] === ownership[key]) {
        next[field] = "";
        delete ownership[key];
      }
    }
  return { row: next, owned: ownership };
}

export function claimCompletions(owned: OwnedCells, evidence: ImportEvidence[]): OwnedCells {
  const next = { ...owned };
  for (const change of evidence)
    if (!hasCellValue(change.original) && hasCellValue(change.value) && change.field !== "name")
      next[cellKey(change.row - 2, change.field)] = change.value;
  return next;
}
