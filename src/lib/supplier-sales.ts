import type { BizDoc } from "./document-service";

export interface SupplierCustomer {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  tin: string | null;
  business_kind: string;
  connected_pharmacy_id: string | null;
  receiving_branch_id: string | null;
  price_category: "retail" | "wholesale";
  credit_limit: number;
  grace_days: number;
  is_active: boolean;
  outstanding: number;
  committed: number;
  overdue: number;
}
export interface SupplierSaleProduct {
  category?: string | null;
  id: string;
  name: string;
  image_src?: string | null;
  generic_name: string | null;
  barcode: string | null;
  sku: string | null;
  strength: string | null;
  retail_price: number;
  wholesale_price: number;
  tax_rate: number;
  tax_inclusive: boolean;
  prescription_required: boolean;
  available: number;
  batches: { id: string; number: string; expiry: string; available: number }[];
}
export interface SupplierCartLine {
  product_id: string;
  quantity: number;
  unit_price?: number;
}
export interface SupplierSalePayload {
  customer_id: string;
  kind: "cash" | "credit";
  category: "retail" | "wholesale";
  items: SupplierCartLine[];
  discount: number;
  paid: number;
  tendered: number;
  method: string;
  reference: string;
  grace_days: number;
  counter: boolean;
  rx_checked: boolean;
  note: string;
  draft_id?: string;
  draft_revision?: number;
}
export interface SupplierInvoicePayment {
  id?: string;
  amount: number;
  method: string;
  reference: string;
  paid_at: string;
}
export interface SupplierSaleSummary {
  kind: "cash" | "credit";
  due_date: string;
  accepted: boolean;
  invoice: BizDoc;
  paid: number;
  credited?: number;
  payments: SupplierInvoicePayment[];
}
export interface SupplierSale extends SupplierSaleSummary {
  order_id: string;
  order_number: string;
  status: string;
  customer_id: string;
  customer_name: string;
  counter: boolean;
  created_at: string;
}
export interface SupplierSaleDraft {
  id: string;
  revision: number;
  payload: SupplierSalePayload;
  updated_at: string;
}
export const supplierPaymentMethods = [
  ["cash", "Cash"],
  ["mpesa", "M-Pesa"],
  ["tigopesa", "Mixx by Yas"],
  ["airtel", "Airtel Money"],
  ["card", "Card"],
  ["bank", "Bank"],
] as const;
const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
/** Preview only. The transactional RPC always recalculates from the catalogue. */
export function supplierSaleTotals(
  lines: SupplierCartLine[],
  products: SupplierSaleProduct[],
  category: "retail" | "wholesale",
  discount: number,
) {
  let subtotal = 0,
    tax = 0;
  for (const line of lines) {
    const p = products.find((p) => p.id === line.product_id);
    if (!p) continue;
    const gross = money(
      (line.unit_price ?? (category === "retail" ? p.retail_price : p.wholesale_price)) *
        line.quantity,
    );
    const lineTax = p.tax_inclusive
      ? money(gross - gross / (1 + p.tax_rate / 100))
      : money((gross * p.tax_rate) / 100);
    subtotal += p.tax_inclusive ? gross - lineTax : gross;
    tax += lineTax;
  }
  tax = subtotal > 0 ? money((tax * (subtotal - discount)) / subtotal) : 0;
  return { subtotal: money(subtotal), tax, total: money(subtotal - discount + tax) };
}
export function supplierInvoiceBalance(sale: Pick<SupplierSale, "paid" | "invoice" | "credited">) {
  return Math.max(0, money(sale.invoice.total - sale.paid - (sale.credited ?? 0)));
}
export function supplierPaymentStatus(sale: Pick<SupplierSale, "paid" | "invoice" | "credited">) {
  return supplierInvoiceBalance(sale) <= 0
    ? "Full Paid"
    : sale.paid > 0
      ? "Partial Paid"
      : "Not Paid";
}
