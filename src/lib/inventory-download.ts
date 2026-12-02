import type { StockValueSnapshot, OrderCartLine } from "./restock-order";
import { stockValueSummary, orderCartTotal } from "./restock-order";
export function stockValueSheet(snapshot: StockValueSnapshot) {
  const total = stockValueSummary(snapshot.rows);
  return [
    ["Stock valuation · TZS", snapshot.asOf],
    [snapshot.basis],
    [
      "Product",
      "SKU",
      "Branch",
      "Batch",
      "Expiry",
      "Quantity",
      "Unit cost (TZS)",
      "Stock value (TZS)",
      "Expiry status",
    ],
    ...snapshot.rows.map((row) => [
      row.product,
      row.sku,
      row.branch,
      row.batch,
      row.expiry,
      row.quantity,
      row.unitCost ?? "Cost unavailable",
      row.value ?? "Cost unavailable",
      row.expired ? "Expired" : "Unexpired",
    ]),
    ["Totals", "", "", "", "", total.quantity, "", total.total ?? "Incomplete — costs unavailable"],
    ["Known cost subtotal (TZS)", total.knownValue],
    ["Batches with missing costs", total.missing],
    ["Expired stock · known cost (TZS)", total.expiredValue],
  ];
}
export function orderSheet(
  lines: OrderCartLine[],
  details: {
    buyer: string;
    supplier: string;
    branch: string;
    reference: string;
    status: string;
    note?: string | undefined;
  },
) {
  return [
    ["Afyadawa purchase order", details.reference],
    ["Buyer", details.buyer],
    ["Supplier", details.supplier],
    ["Receiving branch", details.branch],
    ["Status", details.status],
    ["Note", details.note ?? ""],
    ["Product", "Quantity", "Unit price (TZS)", "Amount (TZS)"],
    ...lines.map((line) => [
      line.name,
      line.quantity,
      line.unit_price,
      Math.round(line.quantity * line.unit_price * 100) / 100,
    ]),
    ["Total (TZS)", "", "", orderCartTotal(lines)],
  ];
}
export async function downloadExcel(rows: (string | number)[][], filename: string) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  // aoa_to_sheet stores strings as text; product names are never interpreted as formulas.
  sheet["!cols"] = [{ wch: 40 }, ...Array.from({ length: 8 }, () => ({ wch: 22 }))];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Report");
  XLSX.writeFile(workbook, filename, { bookType: "xlsx" });
}
