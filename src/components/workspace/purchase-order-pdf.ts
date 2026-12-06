import type { ProcurementRequest } from "@/lib/procurement";

/** Vector PDF of the reviewed request; it never submits, pays or changes stock. */
export async function downloadPurchaseOrder(
  request: ProcurementRequest,
  business: string,
  branch: string,
  supplierName: (id: string) => string,
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 20;
  const money = (n: number) => `TZS ${Math.round(n).toLocaleString("en-GB")}`;
  const page = (height: number) => {
    if (y + height > 275) {
      doc.addPage();
      y = 20;
    }
  };
  const text = (value: string, x: number, at: number, size = 9, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor("#0F172A");
    doc.text(value, x, at);
  };
  text("Purchase order request", 16, y, 21, true);
  y += 9;
  text(`${request.number} | ${request.status.replaceAll("_", " ")} | ${business}`, 16, y);
  y += 6;
  text(`Deliver to: ${branch} | Expected: ${request.expected_delivery ?? "Not set"}`, 16, y);
  y += 12;
  doc.setFillColor("#EAF0FF");
  doc.roundedRect(16, y - 4, 178, 15, 3, 3, "F");
  text(
    `Order total: ${money(request.total)}     Products: ${request.items.length}     Suppliers: ${new Set(request.items.map((i) => i.supplier_id)).size}`,
    20,
    y + 3,
    10,
    true,
  );
  y += 22;
  for (const id of new Set(request.items.map((i) => i.supplier_id))) {
    const items = request.items.filter((i) => i.supplier_id === id);
    page(30);
    text(supplierName(id), 16, y, 12, true);
    y += 9;
    doc.setFillColor("#F3F5F9");
    doc.rect(16, y - 5, 178, 9, "F");
    text("PRODUCT", 19, y, 8, true);
    text("QTY", 119, y, 8, true);
    text("UNIT COST", 137, y, 8, true);
    text("LINE TOTAL", 169, y, 8, true);
    y += 9;
    for (const item of items) {
      const lines = doc.splitTextToSize(
        `${item.name}${item.strength ? ` ${item.strength}` : ""}`,
        93,
      ) as string[];
      const height = Math.max(10, lines.length * 4 + 5);
      page(height);
      lines.forEach((line, i) => text(line, 19, y + i * 4, 8, true));
      text(String(item.quantity), 120, y, 9);
      text(Math.round(item.unit_cost).toLocaleString("en-GB"), 139, y, 9);
      text(Math.round(item.quantity * item.unit_cost).toLocaleString("en-GB"), 174, y, 9);
      y += height;
      doc.setDrawColor("#E3E8F0");
      doc.line(16, y - 4, 194, y - 4);
    }
    text(
      `Subtotal: ${money(items.reduce((n, i) => n + i.quantity * i.unit_cost, 0))}`,
      136,
      y,
      10,
      true,
    );
    y += 15;
  }
  page(45);
  text(`Payment terms: ${request.payment_terms ?? "Not specified"}`, 16, y);
  y += 7;
  const note = doc.splitTextToSize(`Note: ${request.note ?? "None"}`, 174) as string[];
  for (const line of note) {
    page(8);
    text(line, 16, y);
    y += 5;
  }
  y += 7;
  page(20);
  text("Approval does not confirm delivery or payment.", 16, y, 9, true);
  y += 6;
  text("Stock changes only through the platform receiving workflow.", 16, y);
  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p);
    text(`${request.number} | ${p} / ${doc.getNumberOfPages()}`, 16, 289, 8);
  }
  doc.save(`${request.number}.pdf`);
}
