export interface SavedShiftSalesReport {
  shift_id: string;
  revision: number;
  status: "ready" | "failed";
  last_error: string | null;
  payload: {
    summary: { transactions: number; net: number; tax: number; discounts: number };
    products: {
      product_id: string;
      name: string;
      quantity: number;
      sales_before_invoice_discount: number;
    }[];
    payments: { method: string; transactions: number; amount: number }[];
  };
}
