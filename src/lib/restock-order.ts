import type { WsProduct } from "./pharmacy-types";
import type { CatalogItem } from "./pharmacy-service";
const normalized = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export interface OrderCartLine {
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
}
/** Suggestions identify needs; supplier substitutions always require the user's choice. */
export function restockNeeds(products: WsProduct[]) {
  return products
    .filter(
      (product) =>
        product.is_active && (product.stock <= 0 || product.stock < product.min_stock_level),
    )
    .map((product) => ({
      product,
      reason: product.stock <= 0 ? "Out of stock" : "Below minimum stock",
      quantity:
        product.min_stock_level > 0
          ? Math.max(0, Math.ceil(product.min_stock_level - product.stock))
          : null,
    }));
}
export function exactRestockMatch(product: WsProduct, catalog: CatalogItem[]) {
  const matches = catalog.filter(
    (item) =>
      normalized(item.name) === normalized(product.name) &&
      normalized(item.strength) === normalized(product.strength) &&
      normalized(item.dosage_form) === normalized(product.dosage_form),
  );
  return matches.length === 1 ? matches[0] : null;
}
export function orderCartTotal(lines: OrderCartLine[]) {
  return lines.reduce((sum, row) => sum + Math.round(row.unit_price * 100) * row.quantity, 0) / 100;
}
export function addOrderCart(lines: OrderCartLine[], item: CatalogItem, quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999999)
    throw new Error("Enter a whole quantity between 1 and 999999");
  if (!Number.isFinite(item.unit_price) || item.unit_price < 0)
    throw new Error("Supplier pricing is unavailable");
  const existing = lines.find((row) => row.product_id === item.product_id);
  const next = (existing?.quantity ?? 0) + quantity;
  if (next > 999999) throw new Error("Maximum quantity is 999999");
  return existing
    ? lines.map((row) =>
        row.product_id === item.product_id
          ? { ...row, quantity: next, unit_price: item.unit_price }
          : row,
      )
    : [
        ...lines,
        { product_id: item.product_id, name: item.name, quantity, unit_price: item.unit_price },
      ];
}
export interface StockValueRow {
  product: string;
  sku: string;
  branch: string;
  batch: string;
  expiry: string;
  quantity: number;
  unitCost: number | null;
  value: number | null;
  expired: boolean;
}
export interface StockValueSnapshot {
  asOf: string;
  currency: string;
  basis: string;
  rows: StockValueRow[];
}
export function stockValueSummary(rows: StockValueRow[]) {
  const missing = rows.filter((row) => row.unitCost === null && row.quantity !== 0).length;
  const known = rows.reduce((sum, row) => sum + Math.round((row.value ?? 0) * 100), 0) / 100;
  return {
    quantity: rows.reduce((sum, row) => sum + row.quantity, 0),
    knownValue: known,
    total: missing ? null : known,
    missing,
    expiredValue:
      rows
        .filter((row) => row.expired)
        .reduce((sum, row) => sum + Math.round((row.value ?? 0) * 100), 0) / 100,
  };
}
