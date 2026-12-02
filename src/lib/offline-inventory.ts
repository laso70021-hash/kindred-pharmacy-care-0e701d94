import type { WsBatch, WsProduct } from "./pharmacy-types";
import type { OfflineOperation } from "./offline-store";
import { inventoryProducts } from "./inventory-scope";
export const needsLocalProjection = (operation: OfflineOperation, snapshotAt: number) =>
  operation.status !== "cancelled" &&
  operation.confirmedRejected !== true &&
  (operation.status !== "synced" || (operation.confirmedAt ?? 0) > snapshotAt);
export function projectOfflineInventory(
  products: WsProduct[],
  batches: WsBatch[],
  catalogue: WsProduct[],
  operations: OfflineOperation[],
  pharmacyId: string,
  branch: string,
  snapshotAt: number,
) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const projected = batches.map((b) => ({ ...b }));
  for (const operation of operations) {
    if (
      operation.pharmacyId !== pharmacyId ||
      (branch && operation.branchId !== branch) ||
      !needsLocalProjection(operation, snapshotAt)
    )
      continue;
    if (operation.kind === "receive" && operation.status !== "review") {
      const product = [...byId.values(), ...catalogue].find(
        (p) =>
          p.sku.toLowerCase() === String(operation.payload["product_sku"]).trim().toLowerCase(),
      );
      if (!product || !operation.branchId) continue;
      byId.set(product.id, product);
      const expiry = String(operation.payload["expiry_date"] ?? "");
      projected.push({
        id: `device-${operation.id}`,
        product_id: product.id,
        product_name: product.name,
        branch_id: operation.branchId,
        batch_number: String(operation.payload["batch_number"] ?? ""),
        quantity: Number(operation.payload["quantity"] ?? 0),
        cost_per_unit: Number(operation.payload["cost_per_unit"] ?? 0),
        expiry_date: expiry,
        received_date: String(
          operation.payload["received_date"] || operation.capturedAt.slice(0, 10),
        ),
        created_at: operation.capturedAt,
        days_to_expiry: Math.round(
          (new Date(expiry + "T00:00:00Z").getTime() -
            new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z").getTime()) /
            86400000,
        ),
      });
    }
    if (operation.kind === "sale" && Array.isArray(operation.payload["items"])) {
      for (const item of operation.payload["items"] as { product_id: string; quantity: number }[]) {
        let needed = item.quantity;
        for (const batch of projected
          .filter(
            (b) =>
              b.product_id === item.product_id &&
              b.branch_id === operation.branchId &&
              b.quantity > 0 &&
              b.days_to_expiry >= 0,
          )
          .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))) {
          const take = Math.min(batch.quantity, needed);
          batch.quantity -= take;
          needed -= take;
          if (!needed) break;
        }
      }
    }
  }
  return { products: inventoryProducts([...byId.values()], projected, branch), batches: projected };
}
