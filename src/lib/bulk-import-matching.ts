import { bulkToken, type BulkValues } from "./bulk-import";
import { sameProductIdentity } from './product-identity';
export interface BulkProduct {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  strength: string | null;
  dosage_form: string | null;
  unit_of_measurement: string | null;
  packaging: string | null;
  selling_price: number | null;
  cost_price: number | null;
  category_name?: string | null;
}
const numericIdentity = (value: string) => value.match(/\d+(?:\.\d+)?/g)?.join("|") ?? "";
function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const previous = row[j]!;
      row[j] = Math.min(previous + 1, row[j - 1]! + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = previous;
    }
  }
  return row[b.length]!;
}
export function matchBulkProduct(
  values: BulkValues,
  products: BulkProduct[],
): {
  product: BulkProduct | null;
  kind: "barcode" | "sku" | "name" | "fuzzy" | "ambiguous" | "none";
} {
  for (const field of ["barcode", "sku"] as const) {
    if (!values[field]) continue;
    const matches = products.filter(
      (product) =>
        (product[field] ?? "").trim().toLowerCase() === values[field].trim().toLowerCase(),
    );
    if (matches.length === 1) return sameProductIdentity(values,matches[0]!) ? { product: matches[0]!, kind: field } : {product:null,kind:'ambiguous'};
    if (matches.length > 1) return { product: null, kind: "ambiguous" };
  }
  const name = bulkToken(values.name);
  if (!name) return { product: null, kind: "none" };
  const variants = (product: BulkProduct) =>
    numericIdentity(values.name) === numericIdentity(product.name) &&
    (["strength", "dosage_form", "unit_of_measurement", "packaging"] as const).every(
      (field) =>
        !values[field] ||
        !product[field] ||
        bulkToken(values[field]) === bulkToken(product[field]!),
    );
  const exact = products.filter((product) => sameProductIdentity(values,product));
  if (exact.length === 1) return { product: exact[0]!, kind: "name" };
  if (exact.length > 1) return { product: null, kind: "ambiguous" };
  if (name.length < 6 || name.length > 160) return { product: null, kind: "none" };
  const fuzzy = products
    .filter(
      (product) =>
        Math.abs(name.length - bulkToken(product.name).length) <= name.length * 0.2 &&
        variants(product),
    )
    .map((product) => ({
      product,
      score:
        distance(name, bulkToken(product.name)) /
        Math.max(name.length, bulkToken(product.name).length),
    }))
    .filter((match) => match.score <= 0.16)
    .sort((a, b) => a.score - b.score);
  if (fuzzy.length && (!fuzzy[1] || fuzzy[0]!.score < fuzzy[1].score))
    return { product: fuzzy[0]!.product, kind: "fuzzy" };
  return { product: null, kind: fuzzy.length ? "ambiguous" : "none" };
}
