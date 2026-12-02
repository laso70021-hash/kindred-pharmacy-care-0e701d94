import { z } from "zod";
import type { EntryRow } from "./entry-model";
import type { ImportEvidence } from "./inventory-import";

export const TMDA_INFORMATION_URL = "https://www.tmda.go.tz/pages/approved-product-information";
export const TMDA_REGISTER_URL = "https://imis2.tmda.go.tz/portal/#/public/registered-medicines";
export const TMDA_API_URL =
  "https://imis2.tmda.go.tz/publicaccess/onSearchPublicRegisteredproducts";
export const tmdaMedicine = z.object({
  id: z.string(),
  brand: z.string(),
  generic: z.string(),
  dosageForm: z.string(),
  activeIngredient: z.string(),
  rawStrength: z.string(),
  manufacturer: z.string(),
  manufacturerCountry: z.string(),
  authorizationHolder: z.string(),
  classification: z.string(),
  therapeuticGroup: z.string(),
  physicalDescription: z.string(),
  registrationNumber: z.string(),
  registrationStatus: z.string(),
  registrationValidUntil: z.string(),
  sourceUrl: z.string().url(),
});
export type TmdaMedicine = z.infer<typeof tmdaMedicine>;
export const tmdaPublication = z.object({
  product: z.string(),
  generic: z.string(),
  url: z.string().url(),
  kind: z.enum(["SmPC", "TPAR"]),
});
export const tmdaCatalogue = z.object({
  version: z.literal(1),
  retrievedAt: z.string().datetime(),
  registryTotal: z.number().int().nonnegative(),
  coverageNote: z.string(),
  medicines: z.array(tmdaMedicine),
  publications: z.array(tmdaPublication),
});
export type TmdaCatalogue = z.infer<typeof tmdaCatalogue>;

const text = (value: unknown) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim()
    : typeof value === "number"
      ? String(value)
      : "";
/** Select public medicine facts only. Registry expiry is never an inventory batch expiry. */
export function mapTmdaMedicine(row: Record<string, unknown>): TmdaMedicine {
  const id = text(row["reg_product_id"]) || text(row["product_id"]);
  if (!id || !/^\d+$/.test(id)) throw new Error("Invalid TMDA product identifier.");
  return {
    id,
    brand: text(row["brand_name"]),
    generic: text(row["generic_name"]),
    dosageForm: text(row["dosage_form"]),
    activeIngredient: text(row["active_ingredient"]),
    rawStrength: text(row["product_strength"]),
    manufacturer: text(row["manufacturer"]),
    manufacturerCountry: text(row["manufacturer_country"]),
    authorizationHolder: text(row["registrant"]),
    classification: text(row["classification_name"]),
    therapeuticGroup: text(row["atc_code_description"]),
    physicalDescription: text(row["physical_description"]),
    registrationNumber: text(row["certificate_no"]),
    registrationStatus: text(row["registration_status"]) || text(row["validity_status"]),
    registrationValidUntil: text(row["app_expiry_Date"]).slice(0, 10),
    sourceUrl: TMDA_REGISTER_URL,
  };
}

export function tmdaName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f®™]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
const forms: [RegExp, string][] = [
  [/\b(?:eye|ophthalmic|opthalmic)\s+(?:drops|solution)\b/i, "Eye drops"],
  [/\b(?:film[ -]?coated\s+|coated\s+)?(?:tablets?|tabs?)\b/i, "Tablet"],
  [/\b(?:capsules?|caps?)\b/i, "Capsule"],
  [/\bsyrup\b/i, "Syrup"],
  [/\bsuspension\b/i, "Suspension"],
  [/\bcream\b/i, "Cream"],
  [/\bointment\b/i, "Ointment"],
  [/\bgel\b/i, "Gel"],
  [/\b(?:injection|injectable|infusion)\b/i, "Injection"],
  [/\bdrops\b/i, "Drops"],
  [/\bsolution\b/i, "Solution"],
  [/\bpowder\b/i, "Powder"],
];
export const tmdaForm = (value: string) =>
  forms.find(([pattern]) => pattern.test(value))?.[1] ?? "";
const withoutPack = (value: string) => {
  const name = value
    .replace(/\(\s*\d+\s*(?:s|tabs?|tablets?|capsules?)?\s*\)/gi, " ")
    .replace(/\b(cream|gel|ointment|lotion|syrup|drops)(?=\d)/gi, "$1 ");
  // Net tube/bottle contents are not ingredient strength. Injectable grams remain significant.
  return /\b(?:cream|gel|ointment|lotion|syrup|drops)\b/i.test(name)
    ? name.replace(/\s+\d+(?:\.\d+)?\s*(?:g|mls?)\s*$/i, " ")
    : name;
};
export function tmdaStrengths(value: string): string[] {
  return [
    ...withoutPack(value).matchAll(
      /\b\d+(?:\.\d+)?\s*(?:mg|mcg|µg|micrograms?|g|iu|i\.u\.|%)(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|g))?/gi,
    ),
  ]
    .map((match) =>
      match[0]
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/micrograms?|µg/g, "mcg"),
    )
    .sort();
}
function baseName(value: string): string {
  let name = withoutPack(value);
  for (const strength of [
    ...name.matchAll(
      /\b\d+(?:\.\d+)?\s*(?:mg|mcg|µg|micrograms?|g|iu|%)(?:\s*\/\s*\d*(?:\.\d+)?\s*(?:ml|g))?/gi,
    ),
  ])
    name = name.replace(strength[0], " ");
  for (const [pattern] of forms) name = name.replace(pattern, " ");
  return tmdaName(name).replaceAll(" ", "");
}
const empty = (value: string | undefined) =>
  !value?.trim() || /^(?:none|null|n\/a|unknown|—|-)$/i.test(value.trim());

const nameIndexes = new WeakMap<TmdaCatalogue, Map<string, TmdaMedicine[]>>();
function brandNames(medicine: TmdaMedicine) {
  const keys = new Set([baseName(medicine.brand)]);
  // Drop a numeric brand suffix only if its number is published as an ingredient strength.
  const suffix = medicine.brand.match(/^(.*?[\p{L}])\s*[- ]?\s*(\d+(?:\.\d+)?)$/u);
  if (
    suffix &&
    tmdaStrengths(medicine.activeIngredient).some(
      (value) =>
        value.startsWith(`${suffix[2]}mg`) ||
        value.startsWith(`${suffix[2]}mcg`) ||
        value === `${suffix[2]}g`,
    )
  )
    keys.add(baseName(suffix[1]!));
  return keys;
}
function indexedNames(catalogue: TmdaCatalogue) {
  let index = nameIndexes.get(catalogue);
  if (!index) {
    index = new Map();
    for (const medicine of catalogue.medicines) {
      const keys = new Set([...brandNames(medicine), baseName(medicine.generic)]);
      for (const key of keys) {
        if (key) index.set(key, [...(index.get(key) ?? []), medicine]);
      }
    }
    nameIndexes.set(catalogue, index);
  }
  return index;
}
/** Exact names only. Missing variants are never selected with fuzzy scores or AI confidence. */
export function matchTmdaMedicine(row: EntryRow, catalogue: TmdaCatalogue) {
  const original = row["name"] ?? "";
  const key = baseName(original);
  if (!key) return { candidates: [] as TmdaMedicine[], conflict: false };
  const named = indexedNames(catalogue).get(key) ?? [];
  const requestedStrength = tmdaStrengths(`${withoutPack(original)} ${row["strength"] ?? ""}`);
  const uniqueStrength = [...new Set(requestedStrength)];
  const requestedForm = tmdaForm(row["dosage_form"] ?? "") || tmdaForm(original);
  const candidates = named.filter((item) => {
    const strengths = [
      ...new Set(tmdaStrengths(`${item.activeIngredient} ${item.brand} ${item.generic}`)),
    ];
    const form = tmdaForm(item.dosageForm);
    return (
      (!uniqueStrength.length ||
        (strengths.length > 0 && uniqueStrength.every((value) => strengths.includes(value)))) &&
      (!requestedForm || (form !== "" && form === requestedForm))
    );
  });
  return { candidates, conflict: named.length > 0 && !candidates.length };
}

export function completeTmdaDetails(
  result: { rows: EntryRow[]; evidence: ImportEvidence[]; warnings: string[] },
  catalogue: TmdaCatalogue,
  today = new Date().toISOString().slice(0, 10),
  replaceDescriptive = false,
) {
  result.rows.forEach((row, index) => {
    // Uploaded name is the identity anchor. When it establishes one record, stale
    // or incorrect descriptive cells must not prevent that record's correction.
    let match = matchTmdaMedicine(
      replaceDescriptive ? { name: row["name"] ?? "" } : row,
      catalogue,
    );
    if (replaceDescriptive && match.candidates.length > 1) {
      const narrowed = matchTmdaMedicine(row, catalogue);
      if (narrowed.candidates.length === 1) match = narrowed;
    }
    if (match.conflict) {
      result.warnings.push(
        `Row ${index + 2}: TMDA name found, but strength or dosage form conflicts. Verify this medicine before importing.`,
      );
      return;
    }
    if (!match.candidates.length) return;
    const medicine = match.candidates[0]!;
    if (match.candidates.some((item) => /veterinary/i.test(item.classification))) {
      result.warnings.push(
        `Row ${index + 2}: TMDA includes a veterinary formulation for this name. Confirm the intended product; no human/veterinary substitution was made.`,
      );
      return;
    }
    if (
      match.candidates.some(
        (item) =>
          (item.registrationValidUntil && item.registrationValidUntil < today) ||
          !/^registered(?:\/|$)/i.test(item.registrationStatus),
      )
    ) {
      result.warnings.push(
        `Row ${index + 2}: TMDA record ${medicine.registrationNumber || medicine.id} needs current registration verification; its attributes were not autofilled.`,
      );
      return;
    }
    const set = (field: string, value: string) => {
      const before = row[field] ?? "";
      if (
        !value ||
        value.length > 4000 ||
        (!replaceDescriptive && !empty(before) && before !== row["name"]) ||
        before === value
      )
        return;
      row[field] = value;
      result.evidence.push({
        row: index + 2,
        field,
        original: before,
        value,
        source: `TMDA exact medicine record ${medicine.registrationNumber || medicine.id}; retrieved ${catalogue.retrievedAt}; ${medicine.sourceUrl}. Reference identity only; confirm current registration and local formulation.`,
      });
    };
    if (
      !replaceDescriptive &&
      !empty(row["generic_name"]) &&
      row["generic_name"] !== row["name"] &&
      match.candidates.every((item) => tmdaName(item.generic) !== tmdaName(row["generic_name"]!))
    )
      result.warnings.push(
        `Row ${index + 2}: supplied generic name differs from the matching TMDA records. Verify it; the supplied value was preserved.`,
      );
    const shared = (field: "generic" | "brand" | "dosageForm") => {
      const values = match.candidates.map((item) => item[field]);
      return values.every((value) => value && tmdaName(value) === tmdaName(values[0]!))
        ? values[0]!
        : "";
    };
    set("generic_name", shared("generic"));
    // A generic-name query cannot identify a commercial brand.
    if (brandNames(medicine).has(baseName(row["name"] ?? ""))) set("brand_name", shared("brand"));
    set("dosage_form", shared("dosageForm"));
    if (match.candidates.length !== 1) {
      result.warnings.push(
        `Row ${index + 2}: ${match.candidates.length} TMDA records match. Only shared descriptive fields were completed; specify exact strength and dosage form to resolve the variant.`,
      );
      return;
    }
    const publishedStrengths = tmdaStrengths(medicine.activeIngredient);
    if (publishedStrengths.length === 1) set("strength", publishedStrengths[0]!);
    // Keep ingredient-to-strength associations intact for combination formulations.
    if (publishedStrengths.length > 1) set("strength", medicine.activeIngredient);
    const description = [
      medicine.activeIngredient,
      medicine.dosageForm,
      medicine.therapeuticGroup ? `Therapeutic group: ${medicine.therapeuticGroup}` : "",
      medicine.manufacturer
        ? `Manufacturer: ${medicine.manufacturer}${medicine.manufacturerCountry ? ` (${medicine.manufacturerCountry})` : ""}`
        : "",
      medicine.registrationNumber ? `TMDA: ${medicine.registrationNumber}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    set("description", description);
    // Deliberately never populate stock, prices, barcode, batch, supplier or prescription status.
  });
  result.warnings = [...new Set(result.warnings)];
}
