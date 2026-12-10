export type ReturnChannel = "pos" | "wholesale";
export interface ReturnSourceLink {
  channel: ReturnChannel;
  id: string;
}
export interface ReturnBatch {
  id: string;
  number: string;
  expiry: string;
  quantity: number;
  branch: string;
}
export interface ReturnItem {
  id: string;
  product_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  amount: number;
  credited_total: number;
  batches: ReturnBatch[];
}
export interface ReturnSource extends ReturnSourceLink {
  number: string;
  seller_id: string;
  buyer_id: string | null;
  branch_id: string | null;
  buyer_branch: string | null;
  customer: string;
  seller_name: string;
  at: string;
  created_by: string;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paid: number;
  credited: number;
  status: string;
  items: ReturnItem[];
}
export type ReturnStatus =
  "awaiting_customer" | "pending" | "approved" | "shipped" | "received" | "rejected" | "cancelled";
export interface SalesReturn {
  id: string;
  number: string;
  channel: ReturnChannel;
  source_id: string;
  item_id: string;
  source_batch: string;
  seller_id: string;
  buyer_id: string | null;
  requester_business: string;
  quantity: number;
  credit: number;
  status: ReturnStatus;
  reason: string;
  created_at: string;
  source_at: string;
  source_number: string;
  customer: string;
  seller_name: string;
  product_name: string;
  bought_quantity: number;
  credit_number: string | null;
  refund_due: number;
  refund_paid: number;
  can_review: boolean;
  events: { id: string; action: string; note: string | null; created_at: string }[];
}
export interface SalesReturnWorkspace {
  sources: ReturnSource[];
  returns: SalesReturn[];
  delivery_notes: {
    id: string;
    number: string;
    source_id: string;
    channel: ReturnChannel;
    customer: string;
    at: string;
    created_by: string;
  }[];
  limit: number;
}
export function remainingReturnQuantity(
  source: ReturnSource,
  item: ReturnItem,
  returns: SalesReturn[],
  batchId?: string,
) {
  const active = returns.filter(
    (r) =>
      r.source_id === source.id &&
      r.channel === source.channel &&
      r.item_id === item.id &&
      !["rejected", "cancelled"].includes(r.status),
  );
  const remaining = item.quantity - active.reduce((n, r) => n + r.quantity, 0);
  if (!batchId) return Math.max(0, remaining);
  return Math.max(
    0,
    Math.min(
      remaining,
      (item.batches.find((b) => b.id === batchId)?.quantity ?? 0) -
        active.filter((r) => r.source_batch === batchId).reduce((n, r) => n + r.quantity, 0),
    ),
  );
}
