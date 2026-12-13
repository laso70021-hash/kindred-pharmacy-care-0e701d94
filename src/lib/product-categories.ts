import type { EntryReferences } from "./entry-model";
import type { BusinessCategory } from "./enterprise-elite";

export const ACCOUNT_TYPE_LABELS = {
  supplier: "Supplier",
  pharmacy: "Pharmacy",
  other: "Other Business",
} as const;

// Registration and catalogue entries have different storage contracts.
export const PRODUCT_CATEGORY_LABELS = {
  Cosmetics: "Cosmetics & Personal Care",
  Medicine: "Pharmaceuticals",
  Other: "Non-Pharmaceutical Products",
} satisfies Record<BusinessCategory, string>;

export const STANDARD_CATEGORIES = {
  COSMETICS: PRODUCT_CATEGORY_LABELS.Cosmetics,
  MEDICINES: PRODUCT_CATEGORY_LABELS.Medicine,
  "NON PHARMACEUTICALS": PRODUCT_CATEGORY_LABELS.Other,
};

const aliases = new Map<string, string>();
for (const [value, label] of Object.entries(STANDARD_CATEGORIES)) {
  aliases.set(value, label);
  aliases.set(label.toUpperCase(), label);
}
aliases.set("MEDICINE", PRODUCT_CATEGORY_LABELS.Medicine);
aliases.set("NON-PHARMACEUTICALS", PRODUCT_CATEGORY_LABELS.Other);
aliases.set("NON PHARMACEUTICAL PRODUCTS", PRODUCT_CATEGORY_LABELS.Other);

export function productCategoryLabel(value?: string | null) {
  const name = value?.trim() || "Uncategorised";
  return aliases.get(name.toUpperCase()) ?? name;
}

const defaultNames = Object.keys(STANDARD_CATEGORIES);
export function productCategoryChoices(references: EntryReferences, current = "") {
  const choices = (references["category_name"] ?? []).map((choice) => ({
    ...choice,
    label: productCategoryLabel(choice.label),
  }));
  if (current && !choices.some((c) => c.value === current))
    choices.push({ value: current, label: productCategoryLabel(current) });
  for (const value of defaultNames)
    if (!choices.some((c) => c.label === productCategoryLabel(value)))
      choices.push({ value, label: productCategoryLabel(value) });
  return choices;
}
