export interface ValuationRow {
  id: string;
  branch_id: string;
  product_id: string;
  name: string;
  sku: string;
  batch: string;
  quantity: number;
  unit_cost: number;
  value: number;
  expiry: string;
}
export interface HistoricalValuation {
  available: boolean;
  coverage_start: string | null;
  as_of: string;
  rows: ValuationRow[];
  total: number | null;
  notice: string;
}
export type ProductPrices = {
  cost_price: number;
  selling_price: number;
  wholesale_price: number | null;
};
export interface PriceHistoryRow {
  id: number;
  product_id: string;
  name: string;
  at: string;
  kind: string;
  actor: string;
  before: Partial<ProductPrices>;
  after: Partial<ProductPrices>;
}
export interface PriceHistory {
  coverage_start: string | null;
  total: number;
  rows: PriceHistoryRow[];
}
export interface VendorSettlement {
  id: string;
  invoice_id: string;
  kind: "payment" | "refund" | "credit";
  amount: number;
  method: string;
  reference: string;
  note: string;
  paid_date: string;
  reverses: string | null;
  created_at: string;
}
export interface VendorInvoice {
  id: string;
  branch_id: string;
  vendor_id: string;
  vendor: string;
  number: string;
  issued_date: string;
  due_date: string;
  amount: number;
  paid_before: number;
  source_credit: number;
  balance: number;
  source_kind: "manual" | "receipt" | "purchase_order";
  source_id: string | null;
  note: string;
  revision: number;
  settlements: VendorSettlement[];
  history: {
    id: number;
    action: string;
    created_at: string;
    details: { request?: Record<string, unknown> };
  }[];
}
export interface VendorSource {
  source_kind: "receipt" | "purchase_order";
  source_id: string;
  branch_id: string | null;
  vendor_id: string;
  vendor: string;
  number: string;
  issued_date: string;
  amount: number;
}
export interface PlatformPayable {
  id: string;
  order_id: string;
  vendor_id: string;
  vendor: string;
  number: string;
  issued_at: string;
  amount: number;
  paid: number;
  credit: number;
  refunded: number;
  balance: number;
  status: string;
  readonly: true;
}
export interface VendorPayables {
  vendors: { id: string; name: string }[];
  invoices: VendorInvoice[];
  sources: VendorSource[];
  platform: PlatformPayable[];
  notice: string;
}
export function tanzaniaEndOfDay(day: string) {
  return new Date(Date.parse(day + "T00:00:00+03:00") + 86400000 - 1).toISOString();
}
export function safeReportCsv(rows: Record<string, unknown>[], columns?: string[]) {
  const keys = columns ?? [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    let s = v == null ? "" : String(v);
    if (typeof v === "string" && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [keys.map(cell).join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join(
      "\r\n",
    )
  );
}
