import { afyadawaBarcode, ENTRY_MODELS, type EntryReferences, type EntryRow } from "./entry-model";
import { normalizeImportValue, normalizeProductUnit } from "./import-normalize";
import { normalizedProductName, type ProductProposal } from "./covlo-documents";
import { completeProductImportRows } from "./product-import-defaults";
import { sameProductIdentity, productIdentityText } from './product-identity';

export type ImportEvidence = {
  row: number;
  field: string;
  original: string;
  value: string;
  source: string;
};
const identityFields = [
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
  "supplier_name",
  "is_prescription_required",
] as const;
export function createInventorySkuAllocator(records: EntryRow[]) {
  const used = new Set(records.map((row) => (row["sku"] ?? "").trim().toLowerCase()));
  return (name = "") => {
    const prefix =
      name
        .trim()
        .split(/\s+/)[0]
        ?.normalize("NFKC")
        .replace(/[^\p{L}\p{N}]/gu, "")
        .slice(0, 24)
        .toUpperCase() || "PRODUCT";
    let sku = prefix;
    for (let suffix = 2; used.has(sku.toLowerCase()); suffix++) sku = `${prefix}-${suffix}`;
    used.add(sku.toLowerCase());
    return sku;
  };
}
/** Complete staging rows only; never posts inventory or manufactures receipt evidence. */
export function prepareInventoryImport(
  proposals: ProductProposal[],
  existing: EntryRow[],
  refs: EntryReferences,
  newSku: (name?: string) => string,
  importedAt = new Date(),
) {
  const evidence: ImportEvidence[] = [];
  const warnings: string[] = [];
  const used = new Set(
    [...existing.map((p) => p["sku"] ?? ""), ...proposals.map((p) => p.sku ?? "")].map((v) =>
      v.toLowerCase(),
    ),
  );
  const rows = proposals.map((p, index) => {
    const row: EntryRow = {};
    for (const field of ENTRY_MODELS.products.fields) {
      const value = p[field.key as keyof ProductProposal];
      row[field.key] =
        typeof value === "string" || typeof value === "number"
          ? normalizeImportValue(field, String(value))
          : "";
    }
    row["name"] ||= p.source_name.trim();
    const sourceUnit = p.unit_of_measurement?.trim() ?? "";
    const unit = normalizeProductUnit(sourceUnit);
    if (unit && unit !== sourceUnit) {
      row["unit_of_measurement"] = unit;
      evidence.push({
        row: index + 2,
        field: "unit_of_measurement",
        original: sourceUnit,
        value: unit,
        source: "Canonical unit wording; no quantity or package conversion",
      });
    }
    if (!row["dosage_form"] && sourceUnit && ['tablet', 'capsule'].includes(row['unit_of_measurement'] ?? ''))
      row['dosage_form'] = sourceUnit;
    const matches = existing.filter((product) =>
      (product["sku"]?.trim().toLowerCase() === p.sku?.trim().toLowerCase() && !!p.sku)
        || productIdentityText(product['name']) === productIdentityText(row['name']) || sameProductIdentity(product,row),
    );
    const compatible = matches.filter((product) => ['strength','dosage_form','packaging','unit_of_measurement'].every(field => !row[field] || !product[field] || productIdentityText(row[field])===productIdentityText(product[field])));
    const set = (field: string, value: string, source: string) => {
      const original = row[field] ?? "";
      if (!value || original === value) return;
      row[field] = value;
      evidence.push({ row: index + 2, field, original, value, source });
    };
    if (compatible.length === 1) {
      const product = compatible[0]!;
      for (const field of identityFields)
        if (!row[field] || field === "name" || field === "sku")
          set(field, product[field] ?? "", `Inventory ${product["id"] ?? product["sku"]}`);
      for (const field of ["cost_price", "selling_price", "min_stock_level", "is_active"])
        if (!row[field])
          set(field, product[field] ?? "", `Inventory ${product["id"] ?? product["sku"]}`);
    } else if (matches.length)
      warnings.push(
        `Row ${index + 2}: existing product match is ambiguous or conflicts with its variant. Verify identity.`,
      );
    if (!row["sku"] && row["name"]?.trim() && !matches.length) {
      let sku = "";
      for (let attempts = 0; attempts < 10; attempts++) {
        const value = newSku(p.source_name || row["name"]);
        if (value && !used.has(value.toLowerCase())) {
          sku = value;
          break;
        }
      }
      if (!sku) throw new Error("Could not allocate a unique internal SKU. Retry extraction.");
      used.add(sku.toLowerCase());
      set("sku", sku, "System-generated internal SKU (not a barcode)");
    }
    for (const field of ENTRY_MODELS.products.fields.filter((f) =>
      ["min_stock_level", "is_active"].includes(f.key),
    ))
      if (!row[field.key])
        set(field.key, field.default ?? "", `Configured product default: ${field.key}`);
    for (const field of ["category_name", "supplier_name"]) {
      const options = (refs[field] ?? []).filter(
        (ref) => normalizedProductName(ref.value) === normalizedProductName(row[field] ?? ""),
      );
      if (options.length === 1) set(field, options[0]!.value, "Authorized reference");
    }
    for (const issue of p.issues) warnings.push(`Row ${index + 2}: ${issue}`);
    if (p.suggested_fields.length)
      warnings.push(`Row ${index + 2}: verify AI suggestions: ${p.suggested_fields.join(", ")}`);
    // User-requested name copies are display fallbacks, not verified ingredient/brand identities.
    const originalName = p.source_name.trim() || row["name"] || "";
    if (originalName) {
      set("name", originalName, "Original product text from source document");
      for (const field of ["brand_name", "generic_name"])
        if (!row[field]?.trim())
          set(
            field,
            originalName,
            "User-requested copy of original product name; not a verified pharmaceutical identity",
          );
    }
    const completed = completeProductImportRows([row], importedAt)[0]!;
    for (const [field, value] of Object.entries(completed))
      if (value !== row[field]) evidence.push({
        row: index + 2, field, original: row[field] ?? '', value,
        source: field === 'expiry_date'
          ? 'User-configured default: import date + 3 years; not a manufacturer-verified expiry'
          : 'Original product wording copied into an empty display field',
      });
    // Prescription status must be verified rather than inheriting a false spreadsheet default.
    return completed;
  });
  return { rows, evidence, warnings };
}

/** The Fix button preserves prices and stock; only missing expiry dates receive the requested default. */
export function autofillInventoryRows(
  originals: EntryRow[],
  existing: EntryRow[],
  refs: EntryReferences,
  newSku: (name?: string) => string,
  newBarcode: () => string = () => afyadawaBarcode(),
) {
  const legacySku = (row: EntryRow) =>
    /^(CV-[a-f\d-]+|AFY-[a-f\d]{32})$/i.test(row["sku"] ?? "") &&
    !existing.some((product) => product["sku"] === row["sku"]);
  const proposals: ProductProposal[] = originals.map((row, index) => ({
    existing_product_id: null,
    source_name: row["name"] ?? "",
    name: row["name"] || null,
    sku: legacySku(row) ? null : row["sku"] || null,
    generic_name: row["generic_name"] || null,
    brand_name: row["brand_name"] || null,
    dosage_form: row["dosage_form"] || null,
    strength: row["strength"] || null,
    unit_of_measurement: row["unit_of_measurement"] || null,
    packaging: row["packaging"] || null,
    category_name: row["category_name"] || null,
    quantity: null,
    cost_price: null,
    selling_price: null,
    batch_number: null,
    expiry_date: null,
    source_refs: [`datasheet:${index + 2}`],
    suggested_fields: [],
    issues: [],
  }));
  const prepared = prepareInventoryImport(proposals, existing, refs, newSku);
  const protectedFields = new Set([
    "cost_price",
    "selling_price",
    "quantity",
    "batch_number",
  ]);
  prepared.rows = prepared.rows.map((next, index) => {
    const before = originals[index]!;
    // Retain every existing value except safe name/unit/reference normalization.
    for (const [field, value] of Object.entries(before)) {
      if (
        protectedFields.has(field) ||
        (value.trim() &&
          ![
            "name",
            "unit_of_measurement",
            "category_name",
            "supplier_name",
            ...(legacySku(before) ? ["sku"] : []),
          ].includes(field))
      )
        next[field] = value;
    }
    for (const field of protectedFields) next[field] = before[field] ?? "";
    return { ...before, ...next };
  });
  prepared.evidence = prepared.evidence.filter(
    (change) =>
      !protectedFields.has(change.field) &&
      prepared.rows[change.row - 2]?.[change.field] !== originals[change.row - 2]?.[change.field],
  );
  const usedBarcodes = new Set(
    [...existing, ...originals].map((row) => row["barcode"] ?? "").filter(Boolean),
  );
  prepared.rows.forEach((row, index) => {
    const set = (field: string, value: string, source: string) => {
      if (!value || row[field]?.trim()) return;
      const original = row[field] ?? "";
      row[field] = value;
      prepared.evidence.push({ row: index + 2, field, original, value, source });
    };
    const name = row["name"]?.trim() ?? "";
    if (!name) return;
    set("description", name, "Original product wording; no clinical claims added");
    const form = [
      [/\b(?:tabs?|tablets?)\b/i, "Tablet"],
      [/\b(?:caps?|capsules?)\b/i, "Capsule"],
      [/\bsyrup\b/i, "Syrup"],
      [/\bgel\b/i, "Gel"],
      [/\bcream\b/i, "Cream"],
      [/\bointment\b/i, "Ointment"],
      [/\bsuspension\b/i, "Suspension"],
      [/\bdrops\b/i, "Drops"],
    ] as const;
    const forms = form.filter(([pattern]) => pattern.test(name));
    if (forms.length === 1)
      set("dosage_form", forms[0]![1], "Dosage form explicitly written in product name");
    const writtenStrength =
      name
        .replace(/\([^)]*\)/g, "")
        .match(/\b\d+(?:\.\d+)?\s*(?:mcg|mg|IU)(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|g))?\b/gi) ?? [];
    if (writtenStrength.length === 1)
      set("strength", writtenStrength[0]!.trim(), "Strength explicitly written in product name");
    const packages = [...name.matchAll(/\(([^)]+)\)/g)]
      .map((match) => match[1]!.trim())
      .filter((value) =>
        /^\d+(?:\.\d+)?\s*(?:s|mls?|g|kg|tablets?|tabs?|capsules?|caps?|pcs?|pieces?)?$/i.test(
          value,
        ),
      );
    if (packages.length === 1)
      set(
        "packaging",
        packages[0]!,
        "Parenthetical text copied verbatim from original name; no unit conversion",
      );
    if (!row["barcode"]) {
      let code = "";
      for (let attempts = 0; attempts < 20; attempts++) {
        const candidate = newBarcode();
        if (/^29\d{11}$/.test(candidate) && !usedBarcodes.has(candidate)) {
          code = candidate;
          break;
        }
      }
      if (code) {
        set(
          "barcode",
          code,
          "Generated AfyaDawa internal store barcode; not a manufacturer barcode",
        );
        usedBarcodes.add(code);
      } else
        prepared.warnings.push(
          `Row ${index + 2}: could not allocate a unique internal barcode. Retry Auto Fix.`,
        );
    }
  });
  return prepared;
}
