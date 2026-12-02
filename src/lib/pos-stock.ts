import type { WsBatch, WsProduct } from "./pharmacy-types";

/** POS sells only unexpired, unreserved stock in the selected branch. */
export function posAvailableStock(
  products: WsProduct[],
  batches: WsBatch[],
  branch: string,
  today = new Date().toISOString().slice(0, 10),
) {
  const physical = new Map<string, number>();
  if (branch)
    for (const batch of batches) {
      if (
        batch.branch_id !== branch ||
        !Number.isFinite(batch.quantity) ||
        batch.quantity <= 0 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(batch.expiry_date) ||
        batch.expiry_date < today
      )
        continue;
      physical.set(batch.product_id, (physical.get(batch.product_id) ?? 0) + batch.quantity);
    }
  return new Map(
    products.map((product) => [
      product.id,
      product.is_active
        ? Math.max(0, (physical.get(product.id) ?? 0) - (product.reserved_by_branch?.[branch] ?? 0))
        : 0,
    ]),
  );
}
