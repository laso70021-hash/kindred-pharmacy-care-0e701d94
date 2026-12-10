import { allocateSaleNet } from "./sales-intelligence";
export const REPORT_GROUPS = {
  sales: [
    "Sales Details Report",
    "Sales Summary Report",
    "Sales Total Report",
    "Cash Sales Details Report",
    "Cash Sales Summary Report",
    "Cash Sales Total Report",
    "Credit Sales Details Report",
    "Credit Sales Summary Report",
    "Credit Sales Total Report",
    "Credit Payments Report",
    "Customer Credit Payment Statement",
    "Price List Report",
    "Sales Returns Report",
    "Sales Comparison Report",
    "Discount Report",
  ],
  purchasing: [
    "Material Received Report",
    "Material Received Summary Report",
    "Invoice Summary Report",
    "List of Supplier",
    "Supplier Statement Report",
    "Purchase Order Details Report",
    "Purchase Order Summary Report",
    "Purchase Return Report",
  ],
  inventory: [
    "Current Stock Summary Report",
    "Current Stock Detailed Report",
    "Product Details Report",
    "Product Ledger Summary Report",
    "Product Ledger Detailed Report",
    "Out Of Stock Report",
    "Outgoing Stock Summary Report",
    "Outgoing Stock Detailed Report",
    "Fast Moving Products Report",
    "Dead Stock Report",
    "Stock Adjustment Report",
    "Stock Requisition Report",
    "Stock Issue Report",
    "Stock Transfer Report",
    "Stock Above Maximum Level Report",
    "Stock Below Minimum Level Report",
  ],
  accounting: [
    "Current Stock Value",
    "Gross Profit Detail",
    "Gross Profit Summary",
    "Petty Cash Report",
    "Invoice Payment Report",
    "Expense Report",
    "Income Statement Report",
  ],
} as const;
export type ReportGroup = keyof typeof REPORT_GROUPS;
export const reportId = (name: string) =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replace(/-$/, "");
export const OPERATIONAL_REPORTS = Object.entries(REPORT_GROUPS).flatMap(([group, names]) =>
  names.map((name) => ({ id: reportId(name), name, group: group as ReportGroup })),
);
export type ReportRow = Record<string, string | number | null | undefined>;
export interface OperationalReport {
  id: string;
  name: string;
  rows: ReportRow[];
  totals: Record<string, number | null>;
  notes: string[];
  complete: boolean;
}
export interface ReportFacts {
  sales: ReportRow[];
  lines: ReportRow[];
  payments: ReportRow[];
  returns: ReportRow[];
  products: ReportRow[];
  batches: ReportRow[];
  movements: ReportRow[];
  transfers: ReportRow[];
  purchases: ReportRow[];
  purchaseLines: ReportRow[];
  purchaseReturns: ReportRow[];
  vendors: ReportRow[];
  invoices: ReportRow[];
  vendorEvents: ReportRow[];
  cash: ReportRow[];
  expenses: ReportRow[];
  notes: string[];
  stock_available: boolean;
  data_complete?: boolean;
  subjects?: { id: string; name: string }[];
  unverified_vendors?: string[];
  coverage_start: string | null;
  from: string;
  to: string;
  branch: string | null;
  as_of: string;
}
const n = (value: unknown) => Number(value ?? 0);
const sum = (rows: ReportRow[], key: string) =>
  Math.round(rows.reduce((s, r) => s + n(r[key]), 0) * 100) / 100;
const grouped = (rows: ReportRow[], keys: string[], measures: string[]): ReportRow[] => {
  const result = new Map<string, ReportRow>();
  for (const r of rows) {
    const id = JSON.stringify(keys.map((k) => r[k] ?? null));
    const current =
      result.get(id) ??
      Object.fromEntries([...keys.map((k) => [k, r[k] ?? null]), ...measures.map((k) => [k, 0])]);
    for (const k of measures) current[k] = n(current[k]) + n(r[k]);
    result.set(id, current);
  }
  return [...result.values()];
};
const between = (r: ReportRow, key: string, f: ReportFacts) => {
  const day = String(r[key] ?? "").slice(0, 10);
  return day >= f.from && day <= f.to;
};
const pick = (rows: ReportRow[], keys: string[]) =>
  rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k] ?? null])));
export function buildOperationalReport(
  id: string,
  f: ReportFacts,
  options: { subject?: string; threshold?: number } = {},
): OperationalReport {
  const net = new Map<string, number>();
  for (const s of f.sales) {
    const lines = f.lines.filter((l) => l["sale_id"] === s["id"]);
    const amounts = allocateSaleNet(
      n(s["total"]),
      n(s["tax"]),
      lines.map((l) => n(l["gross"])),
    );
    lines.forEach((l, i) => net.set(String(l["id"]), amounts[i] ?? 0));
  }
  f = {
    ...f,
    lines: f.lines.map((l) => ({ ...l, net: net.get(String(l["id"])) ?? l["net"] ?? null })),
  };
  const spec = OPERATIONAL_REPORTS.find((r) => r.id === id);
  if (!spec) throw Error("Unknown report");
  let rows: ReportRow[] = [],
    totals: Record<string, number | null> = {},
    complete = f.data_complete !== false;
  const notes = [...f.notes];
  const sales = f.sales.filter((s) => between(s, "date", f)),
    saleIds = new Set(sales.map((s) => s["id"]));
  const lines = f.lines.filter((l) => saleIds.has(l["sale_id"]));
  const productMap = new Map(f.products.map((p) => [p["id"], p]));
  const stock: ReportRow[] = grouped(f.batches, ["product_id"], ["quantity", "value"]).map((r) => ({
    ...r,
    name: productMap.get(r["product_id"])?.["name"] ?? "Historical product",
    sku: productMap.get(r["product_id"])?.["sku"] ?? "",
    minimum: productMap.get(r["product_id"])?.["minimum"] ?? 0,
  }));
  const stockRows: ReportRow[] = f.products.map((p) => {
    const row = stock.find((s) => s["product_id"] === p["id"]) ?? {
      product_id: p["id"],
      name: p["name"] ?? "",
      sku: p["sku"] ?? "",
      minimum: p["minimum"] ?? 0,
      quantity: 0,
      value: 0,
    };
    return {
      ...row,
      value:
        n(row["quantity"]) === 0
          ? 0
          : f.batches.some((b) => b["product_id"] === p["id"] && b["value"] != null)
            ? row["value"]
            : null,
    };
  });
  const returns = f.returns.filter((r) => between(r, "date", f));
  if (
    spec.group === "sales" &&
    ![
      "price-list-report",
      "sales-returns-report",
      "credit-payments-report",
      "customer-credit-payment-statement",
      "sales-comparison-report",
      "discount-report",
    ].includes(id)
  ) {
    const kind = id.startsWith("cash-") ? "cash" : id.startsWith("credit-") ? "credit" : null;
    const selected = sales.filter((s) => !kind || s["kind"] === kind),
      ids = new Set(selected.map((s) => s["id"]));
    if (id.includes("details"))
      rows = f.lines
        .filter((l) => ids.has(l["sale_id"]))
        .map((l) => {
          const s = selected.find((s) => s["id"] === l["sale_id"])!;
          return {
            date: s["date"] ?? null,
            invoice: s["number"] ?? null,
            kind: s["kind"] ?? null,
            customer: s["customer"] ?? null,
            product: l["product"] ?? null,
            quantity: l["quantity"] ?? null,
            unit_price: l["unit_price"] ?? null,
            gross: l["gross"] ?? null,
            net: l["net"] ?? null,
          };
        });
    else if (id.includes("summary"))
      rows = grouped(
        selected.map((s) => ({
          day: String(s["date"]).slice(0, 10),
          kind: s["kind"] ?? null,
          invoices: 1,
          revenue: s["total"] ?? 0,
          tax: s["tax"] ?? 0,
          discount: s["discount"] ?? 0,
        })),
        ["day", "kind"],
        ["invoices", "revenue", "tax", "discount"],
      );
    else
      rows = [
        {
          invoices: selected.length,
          revenue: sum(selected, "total"),
          tax: sum(selected, "tax"),
          discount: sum(selected, "discount"),
        },
      ];
    totals = { invoices: selected.length, revenue: sum(selected, "total") };
  } else
    switch (id) {
      case "price-list-report":
        rows = pick(f.products, ["name", "sku", "retail", "wholesale", "cost"]);
        break;
      case "credit-payments-report":
        rows = pick(
          f.payments.filter((p) => p["kind"] === "credit" && between(p, "date", f)),
          ["date", "invoice", "customer", "method", "reference", "amount"],
        );
        totals = { payments: sum(rows, "amount") };
        break;
      case "customer-credit-payment-statement": {
        if (!options.subject) {
          notes.push("Choose one customer for an opening and running balance.");
          complete = false;
          break;
        }
        const journal: ReportRow[] = [
          ...f.sales
            .filter((s) => s["kind"] === "credit" && s["customer_id"] === options.subject)
            .map((s) => ({
              id: s["id"] ?? null,
              date: s["date"] ?? null,
              reference: s["number"] ?? null,
              entry: "Invoice",
              debit: s["total"] ?? 0,
              credit: 0,
            })),
          ...f.payments
            .filter((p) => p["kind"] === "credit" && p["customer_id"] === options.subject)
            .map((p) => ({
              id: p["id"] ?? null,
              date: p["date"] ?? null,
              reference: p["reference"] ?? p["invoice"] ?? null,
              entry: "Payment",
              debit: 0,
              credit: p["amount"] ?? 0,
            })),
          ...f.returns
            .filter((r) => r["customer_id"] === options.subject && r["status"] === "received")
            .map((r) => ({
              id: r["id"] ?? null,
              date: r["posted_date"] ?? null,
              reference: r["number"] ?? null,
              entry: "Return credit",
              debit: 0,
              credit: r["credit"] ?? 0,
            })),
          ...f.payments
            .filter((p) => p["kind"] === "customer_refund" && p["customer_id"] === options.subject)
            .map((p) => ({
              id: p["id"] ?? null,
              date: p["date"] ?? null,
              reference: p["reference"] ?? null,
              entry: "Refund",
              debit: p["amount"] ?? 0,
              credit: 0,
            })),
        ].sort(
          (a, b) =>
            String(a.date).localeCompare(String(b.date)) ||
            String(a.id).localeCompare(String(b.id)),
        );
        let balance = 0,
          opening = 0;
        for (const e of journal) {
          if (String(e["date"]).slice(0, 10) > f.to) continue;
          balance += n(e["debit"]) - n(e["credit"]);
          if (String(e["date"]).slice(0, 10) < f.from) opening = balance;
          else rows.push({ ...e, balance });
        }
        totals = {
          opening,
          debits: sum(rows, "debit"),
          credits: sum(rows, "credit"),
          closing: balance,
        };
        break;
      }
      case "sales-returns-report":
        rows = pick(returns, [
          "number",
          "date",
          "posted_date",
          "invoice",
          "product",
          "quantity",
          "credit",
          "status",
        ]);
        totals = {
          received_credit: sum(
            returns.filter((r) => r["status"] === "received"),
            "credit",
          ),
        };
        break;
      case "sales-comparison-report": {
        const start = Date.parse(f.from + "T00:00:00Z"),
          end = Date.parse(f.to + "T00:00:00Z"),
          duration = end - start + 86400000;
        const previousFrom = new Date(start - duration).toISOString().slice(0, 10),
          previousTo = new Date(start - 86400000).toISOString().slice(0, 10);
        const previous = f.sales.filter(
          (s) =>
            String(s["date"]).slice(0, 10) >= previousFrom &&
            String(s["date"]).slice(0, 10) <= previousTo,
        );
        const before = sum(previous, "total"),
          current = sum(sales, "total");
        rows = [
          { period: `${previousFrom} – ${previousTo}`, invoices: previous.length, revenue: before },
          { period: `${f.from} – ${f.to}`, invoices: sales.length, revenue: current },
        ];
        totals = {
          change: current - before,
          change_percent: before ? ((current - before) / before) * 100 : null,
        };
        break;
      }
      case "discount-report":
        rows = pick(
          sales.filter((s) => n(s["discount"]) > 0),
          ["date", "number", "customer", "subtotal", "discount", "total"],
        );
        totals = { discount: sum(rows, "discount") };
        break;
      case "material-received-report":
        rows = f.purchaseLines.filter((l) => l["source"] === "receipt" && between(l, "date", f));
        totals = {
          quantity: sum(rows, "quantity"),
          net_cost: complete ? sum(rows, "amount") : null,
        };
        break;
      case "material-received-summary-report":
        rows = grouped(
          f.purchaseLines.filter((l) => l["source"] === "receipt" && between(l, "date", f)),
          ["vendor", "product"],
          ["quantity", "amount"],
        );
        totals = { net_cost: complete ? sum(rows, "amount") : null };
        break;
      case "invoice-summary-report":
        if (f.unverified_vendors?.length) {
          complete = false;
          notes.push(
            "Only verified registered invoices are included. Unreviewed bills and prior payments are not assumed to be unpaid.",
          );
        }
        rows = f.invoices.filter((r) => between(r, "date", f));
        totals = { gross: sum(rows, "amount"), current_balance: sum(rows, "balance") };
        notes.push(
          "Balance is the current verified balance; the date filter selects invoice issue dates.",
        );
        break;
      case "list-of-supplier":
        rows = f.vendors;
        break;
      case "supplier-statement-report": {
        if (!options.subject) {
          complete = false;
          notes.push("Choose one vendor to generate the statement.");
          break;
        }
        if (f.unverified_vendors?.includes(options.subject)) {
          complete = false;
          notes.push(
            "Unreviewed vendor bills exist. The verified ledger does not establish this vendor’s complete outstanding balance.",
          );
        }
        const selected = f.invoices.filter((i) => i["vendor_id"] === options.subject),
          ids = new Set(selected.map((i) => i["id"]));
        const journal: ReportRow[] = [
          ...selected.map((i) => ({
            date: i["date"] ?? null,
            reference: i["number"] ?? null,
            entry: "Vendor invoice",
            debit: i["amount"] ?? 0,
            credit: 0,
          })),
          ...f.vendorEvents
            .filter((e) => ids.has(e["invoice_id"]))
            .map((e) => {
              const debit = ["refund", "reversal_payment", "reversal_credit"].includes(
                String(e["kind"]),
              );
              return {
                date: e["date"] ?? null,
                reference: e["reference"] ?? null,
                entry: e["kind"] ?? null,
                debit: debit ? (e["amount"] ?? 0) : 0,
                credit: debit ? 0 : (e["amount"] ?? 0),
              };
            }),
        ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
        let balance = 0,
          opening = 0;
        for (const e of journal) {
          if (String(e["date"]).slice(0, 10) > f.to) continue;
          balance += n(e["debit"]) - n(e["credit"]);
          if (String(e["date"]).slice(0, 10) < f.from) opening = balance;
          else rows.push({ ...e, balance });
        }
        const unknownOpening = selected.some(
          (i) =>
            n(i["paid_before"]) > 0 &&
            i["verified_at"] &&
            String(i["date"]).slice(0, 10) < f.from &&
            String(i["verified_at"]).slice(0, 10) >= f.from,
        );
        const unknownClosing = selected.some(
          (i) =>
            n(i["paid_before"]) > 0 &&
            i["verified_at"] &&
            String(i["verified_at"]).slice(0, 10) > f.to,
        );
        if (unknownOpening || unknownClosing) {
          complete = false;
          notes.push(
            "Historical balances before prior-payment verification cannot be established without original payment dates.",
          );
        }
        totals = {
          opening: unknownOpening ? null : opening,
          closing: unknownClosing ? null : balance,
          current_verified_balance: sum(selected, "balance"),
        };
        notes.push(
          "Prior-payment adjustments use their verification date, since their original payment dates were not recorded.",
        );
        break;
      }
      case "purchase-order-details-report":
        rows = f.purchaseLines.filter((l) => l["source"] === "order" && between(l, "date", f));
        break;
      case "purchase-order-summary-report":
        rows = f.purchases.filter((r) => r["source"] === "order" && between(r, "date", f));
        totals = { orders: rows.length, commitments: sum(rows, "amount") };
        notes.push("Purchase orders are commitments, not posted goods receipts or cash expenses.");
        break;
      case "purchase-return-report":
        rows = f.purchaseReturns.filter((r) => between(r, "date", f));
        totals = {
          approved_credit: sum(
            rows.filter((r) => r["status"] === "approved" || r["status"] === "received"),
            "credit",
          ),
        };
        break;
      case "current-stock-summary-report":
        rows = stockRows;
        break;
      case "current-stock-detailed-report":
        rows = f.batches;
        break;
      case "product-details-report":
        rows = f.products;
        break;
      case "product-ledger-summary-report":
        rows = grouped(f.movements, ["product_id", "product", "type"], ["quantity"]);
        break;
      case "product-ledger-detailed-report":
        rows = f.movements;
        notes.push("Movement quantities retain their stored signs and movement types.");
        break;
      case "out-of-stock-report":
        rows = stockRows.filter((r) => n(r["quantity"]) <= 0);
        break;
      case "outgoing-stock-summary-report":
        rows = grouped(
          f.movements.filter((r) => n(r["quantity"]) < 0),
          ["product_id", "product"],
          ["quantity"],
        );
        break;
      case "outgoing-stock-detailed-report":
        rows = f.movements.filter((r) => n(r["quantity"]) < 0);
        break;
      case "fast-moving-products-report":
        rows = grouped(lines, ["product_id", "product"], ["quantity", "net"]).sort(
          (a, b) => n(b["quantity"]) - n(a["quantity"]),
        );
        break;
      case "dead-stock-report": {
        const sold = new Set(lines.map((l) => l["product_id"]));
        rows = stockRows.filter((p) => n(p["quantity"]) > 0 && !sold.has(p["product_id"]));
        notes.push(
          "Dead stock means currently held products with no recorded sales in the selected period.",
        );
        break;
      }
      case "stock-adjustment-report":
        rows = f.movements.filter((r) =>
          ["adjustment", "correction", "stock_adjustment"].includes(String(r["type"])),
        );
        break;
      case "stock-requisition-report":
        rows = f.transfers;
        break;
      case "stock-issue-report":
        rows = f.transfers.filter((r) => r["dispatched_at"]);
        break;
      case "stock-transfer-report":
        rows = f.transfers;
        break;
      case "stock-above-maximum-level-report":
        if (!Number.isFinite(options.threshold) || n(options.threshold) <= 0) {
          complete = false;
          notes.push("Enter a positive maximum-stock threshold.");
        } else rows = stockRows.filter((r) => n(r["quantity"]) > n(options.threshold));
        break;
      case "stock-below-minimum-level-report":
        rows = stockRows.filter((r) => n(r["quantity"]) < (options.threshold ?? n(r["minimum"])));
        break;
      case "current-stock-value":
        rows = f.batches;
        totals = { stock_value: sum(rows, "value") };
        break;
      case "gross-profit-detail":
      case "gross-profit-summary":
      case "income-statement-report": {
        const recognised = f.lines.filter((l) => saleIds.has(l["sale_id"])),
          missing = recognised.filter((l) => l["cost"] === null);
        const postedReturns = f.returns.filter(
          (r) => r["status"] === "received" && between(r, "posted_date", f),
        );
        const netRevenue =
          sum(sales, "total") - sum(sales, "tax") - sum(postedReturns, "credit_net");
        const costs = sum(recognised, "cost") - sum(postedReturns, "cost_restored");
        const unknown =
          missing.length + postedReturns.filter((r) => r["cost_restored"] === null).length;
        if (unknown) {
          complete = false;
          notes.push(
            `${unknown} line(s) lack a frozen cost. Gross profit is unavailable; current product costs are never substituted.`,
          );
        }
        const profit = unknown ? null : netRevenue - costs;
        rows =
          id === "gross-profit-detail"
            ? recognised.map((l) => ({
                invoice: l["invoice"] ?? null,
                product: l["product"] ?? null,
                quantity: l["quantity"] ?? null,
                net_revenue: l["net"] ?? null,
                cost: l["cost"] ?? null,
                gross_profit: l["cost"] === null ? null : n(l["net"]) - n(l["cost"]),
              }))
            : [
                {
                  net_revenue: netRevenue,
                  recorded_cost: unknown ? null : costs,
                  gross_profit: profit,
                },
              ];
        totals = { net_revenue: netRevenue, cost: unknown ? null : costs, gross_profit: profit };
        if (id === "income-statement-report") {
          const expense = sum(f.expenses, "amount");
          totals["expenses"] = f.branch ? null : expense;
          totals["net_profit"] = f.branch || profit === null ? null : profit - expense;
          rows = [totals];
          if (f.branch) {
            complete = false;
            notes.push(
              "Expenses have no branch allocation. Select organization-wide scope for the business income statement.",
            );
          }
        }
        break;
      }
      case "petty-cash-report": {
        let opening = 0,
          balance = 0;
        for (const c of [...f.cash].sort(
          (a, b) =>
            String(a["date"]).localeCompare(String(b["date"])) ||
            String(a["id"]).localeCompare(String(b["id"])),
        )) {
          if (String(c["date"]).slice(0, 10) > f.to) continue;
          balance += (c["kind"] === "received" ? 1 : -1) * n(c["amount"]);
          if (String(c["date"]).slice(0, 10) < f.from) opening = balance;
          else rows.push({ ...c, balance });
        }
        totals = { opening, closing: balance };
        notes.push("Petty cash is a separate fund and is not added to revenue or expenses.");
        break;
      }
      case "invoice-payment-report":
        rows = f.vendorEvents.filter(
          (e) =>
            [
              "payment",
              "refund",
              "opening_payment",
              "reversal_payment",
              "reversal_refund",
            ].includes(String(e["kind"])) && between(e, "date", f),
        );
        totals = {
          paid:
            sum(
              rows.filter((r) => r["kind"] === "payment"),
              "amount",
            ) -
            sum(
              rows.filter((r) => r["kind"] === "reversal_payment"),
              "amount",
            ),
          refunds:
            sum(
              rows.filter((r) => r["kind"] === "refund"),
              "amount",
            ) -
            sum(
              rows.filter((r) => r["kind"] === "reversal_refund"),
              "amount",
            ),
        };
        if (rows.some((r) => r["kind"] === "opening_payment")) {
          complete = false;
          totals["verified_prior_payment_adjustments"] = sum(
            rows.filter((r) => r["kind"] === "opening_payment"),
            "amount",
          );
          notes.push(
            "Verified prior-payment adjustments have no original payment dates and are excluded from cash-paid totals.",
          );
        }
        break;
      case "expense-report":
        rows = f.expenses;
        totals = { expenses: f.branch ? null : sum(rows, "amount") };
        if (f.branch) complete = false;
        break;
      default:
        throw Error("Report implementation missing: " + id);
    }
  const usesStock = [
    "current-stock-summary-report",
    "current-stock-detailed-report",
    "current-stock-value",
    "out-of-stock-report",
    "dead-stock-report",
    "stock-above-maximum-level-report",
    "stock-below-minimum-level-report",
  ].includes(id);
  if (
    (usesStock || ["price-list-report", "product-details-report"].includes(id)) &&
    !f.stock_available
  ) {
    rows = [];
    totals = {};
    complete = false;
    notes.push(
      `Verified stock history begins ${f.coverage_start ?? "when the baseline is captured"}. No valuation is available before that time.`,
    );
  }
  if (usesStock || ["price-list-report", "product-details-report"].includes(id))
    notes.push(
      `Stock and catalogue snapshot recorded as of ${f.as_of}. The start date does not change a point-in-time snapshot. Quantities include expired and held physical stock.`,
    );
  return { id, name: spec.name, rows, totals, notes: [...new Set(notes)], complete };
}
