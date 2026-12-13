export type PurchasingPage =
  "purchasing" | "purchase-approvals" | "goods-receiving" | "purchase-returns";
export interface PurchaseProduct {
  id: string;
  name: string;
  sku: string | null;
  cost: number;
  retail: number;
  wholesale: number;
}
export interface PurchaseLine {
  id: string;
  product_id: string;
  name: string;
  quantity: number;
  unit_cost: number;
  received: number;
}
export interface VendorOrder {
  id: string;
  number: string;
  supplier_id: string;
  supplier: string;
  status: string;
  category: "retail" | "wholesale";
  tax_rate: number;
  note: string;
  revision: number;
  created_by: string;
  created_by_name: string;
  created_at: string;
  items: PurchaseLine[];
}
export interface ReceiptItem {
  id: string;
  line_id: string | null;
  product_id: string;
  name: string;
  batch_id: string;
  batch_number: string;
  expiry_date: string;
  quantity: number;
  unit_cost: number;
  selling_price: number;
  available: number;
  returned: number;
}
export interface PurchaseReceipt {
  id: string;
  number: string;
  supplier_id: string;
  supplier: string;
  order_id: string | null;
  order_number: string | null;
  invoice: string;
  received_date: string;
  category: "retail" | "wholesale";
  tax_rate: number;
  status: string;
  note: string;
  created_by_name: string;
  created_at: string;
  items: ReceiptItem[];
  reversal_note: string | null;
}
export interface PurchaseReturn {
  reviewed_at?:string|null;
  id: string;
  number: string;
  item_id: string;
  product_name: string;
  bought_quantity: number;
  quantity: number;
  credit: number;
  refund_paid: number;
  status: string;
  reason: string;
  requested_by: string;
  requested_by_name?: string | null;
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  supplier: string;
  receipt_number: string;
  invoice: string;
  received_date: string;
  created_at: string;
  review_note: string | null;
  refunds: { amount: number; method: string; reference: string; at: string }[];
}
export interface PurchasingSnapshot {
  suppliers: { id: string; name: string; active: boolean }[];
  products: PurchaseProduct[];
  orders: VendorOrder[];
  receipts: PurchaseReceipt[];
  returns: PurchaseReturn[];
}
export interface PurchaseDraftItem {
  key: string;
  product_id: string;
  quantity: number;
  unit_cost: number;
  selling_price: number;
  line_id?: string;
  batch_number: string;
  expiry_date: string;
}
export interface PurchaseBatchReference {
  product_id: string;
  batch_number: string;
  expiry_date: string;
}
/** A batch number can only supply an expiry when its stored dates agree. */
export function purchaseBatchExpiry(batches: PurchaseBatchReference[], product: string, batch: string) {
  const dates = new Set(batches.filter(b => b.product_id === product && b.batch_number.trim() === batch.trim()).map(b => b.expiry_date).filter(Boolean));
  return dates.size === 1 ? [...dates][0]! : "";
}
export const purchasingStatus = (s: string) =>
  ({
    draft: "Draft",
    pending: "Pending approval",
    approved: "Approved",
    partial: "Partially received",
    received: "Received",
    rejected: "Rejected",
    cancelled: "Cancelled",
    posted: "Posted",
    reversed: "Reversed",
  })[s] ?? s;
export function purchaseTotals(
  items: { quantity: number; unit_cost: number; selling_price?: number }[],
  taxRate: number,
) {
  const subtotal = items.reduce((n, i) => n + i.quantity * i.unit_cost, 0);
  const tax = Math.round(subtotal * taxRate) / 100;
  const selling = items.reduce((n, i) => n + i.quantity * (i.selling_price ?? 0), 0);
  return { subtotal, tax, total: subtotal + tax, selling, profit: selling - subtotal };
}
export const localPurchaseDay = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
