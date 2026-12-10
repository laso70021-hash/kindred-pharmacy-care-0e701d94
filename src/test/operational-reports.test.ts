import { describe, expect, it } from "vitest";
import {
  OPERATIONAL_REPORTS,
  buildOperationalReport,
  type ReportFacts,
} from "@/lib/operational-reports";
import { safeReportCsv } from "@/lib/workspace-history";
const facts = (): ReportFacts => ({
  from: "2026-12-01",
  to: "2026-12-10",
  branch: null,
  as_of: "2026-12-10T18:00:00+03:00",
  coverage_start: "2026-12-01",
  stock_available: true,
  notes: [],
  sales: [
    {
      id: "s1",
      number: "INV001",
      kind: "cash",
      date: "2026-12-03",
      customer_id: "c",
      customer: "Customer",
      total: 100,
      tax: 10,
      discount: 0,
      subtotal: 100,
    },
    {
      id: "s2",
      number: "INV002",
      kind: "credit",
      date: "2026-12-04",
      customer_id: "c",
      customer: "Customer",
      total: 200,
      tax: 20,
      discount: 30,
      subtotal: 210,
    },
    {
      id: "old",
      number: "INV000",
      kind: "credit",
      date: "2026-11-28",
      customer_id: "c",
      total: 50,
      tax: 0,
    },
  ],
  lines: [
    {
      id: "l1",
      sale_id: "s1",
      invoice: "INV001",
      product_id: "a",
      product: "A",
      quantity: 2,
      gross: 100,
      unit_price: 50,
      cost: 40,
    },
    {
      id: "l2",
      sale_id: "s2",
      invoice: "INV002",
      product_id: "a",
      product: "A",
      quantity: 3,
      gross: 210,
      unit_price: 70,
      cost: 100,
    },
  ],
  payments: [
    { id: "p0", sale_id: "old", kind: "credit", customer_id: "c", date: "2026-11-30", amount: 10 },
    { id: "p1", sale_id: "s2", kind: "credit", customer_id: "c", date: "2026-12-05", amount: 70 },
    {
      id: "f1",
      sale_id: "s2",
      kind: "customer_refund",
      customer_id: "c",
      date: "2026-12-09",
      amount: 5,
    },
  ],
  returns: [
    {
      id: "r1",
      customer_id: "c",
      date: "2026-12-06",
      posted_date: "2026-12-08",
      status: "received",
      credit: 20,
      credit_net: 18,
      cost_restored: 10,
    },
  ],
  products: [
    { id: "a", name: "A", sku: "A1", minimum: 10, cost: 20, retail: 50, wholesale: 40 },
    { id: "b", name: "B", sku: "B1", minimum: 1, cost: 8, retail: 10 },
  ],
  batches: [
    {
      id: "b1",
      product_id: "a",
      product: "A",
      batch: "B1",
      quantity: 5,
      unit_cost: 20,
      value: 100,
    },
  ],
  movements: [
    { id: "m1", product_id: "a", product: "A", type: "sale", quantity: -2, date: "2026-12-03" },
    {
      id: "m2",
      product_id: "a",
      product: "A",
      type: "adjustment",
      quantity: 1,
      date: "2026-12-04",
    },
  ],
  transfers: [
    {
      number: "TR1",
      product_id: "a",
      requested: 2,
      dispatched: 2,
      received: 2,
      status: "received",
      dispatched_at: "2026-12-05",
    },
  ],
  purchases: [{ id: "po1", source: "order", number: "PO1", date: "2026-12-03", amount: 500 }],
  purchaseLines: [
    {
      source: "receipt",
      date: "2026-12-03",
      vendor: "Vendor",
      product: "A",
      quantity: 5,
      amount: 100,
    },
    { source: "order", date: "2026-12-02", vendor: "Vendor", quantity: 5, amount: 100 },
  ],
  purchaseReturns: [{ date: "2026-12-04", credit: 10, status: "approved" }],
  vendors: [{ id: "v", vendor: "Vendor" }],
  invoices: [
    {
      id: "vi",
      vendor_id: "v",
      vendor: "Vendor",
      number: "VI1",
      date: "2026-12-01",
      amount: 100,
      balance: 90,
    },
  ],
  vendorEvents: [
    { invoice_id: "vi", kind: "payment", date: "2026-12-02", amount: 20 },
    { invoice_id: "vi", kind: "reversal_payment", date: "2026-12-03", amount: 20 },
    { invoice_id: "vi", kind: "credit", date: "2026-12-04", amount: 10 },
  ],
  cash: [
    { id: "cash0", date: "2026-11-30", kind: "received", amount: 100 },
    { id: "cash1", date: "2026-12-03", kind: "paid_out", amount: 30 },
  ],
  expenses: [{ id: "e", date: "2026-12-03", amount: 30, category: "Rent" }],
});
describe("all operational report contracts", () => {
  it("contains all 46 distinct clone reports with an implementation", () => {
    expect(OPERATIONAL_REPORTS).toHaveLength(46);
    expect(new Set(OPERATIONAL_REPORTS.map((r) => r.id)).size).toBe(46);
    for (const r of OPERATIONAL_REPORTS) {
      const report = buildOperationalReport(r.id, facts(), {
        subject: r.group === "purchasing" ? "v" : "c",
        threshold: 4,
      });
      expect(report.name).toBe(r.name);
      expect(Array.isArray(report.rows)).toBe(true);
    }
  });
  it("separates cash and credit invoice totals without summing payment receipts as revenue", () => {
    expect(buildOperationalReport("cash-sales-total-report", facts()).totals["revenue"]).toBe(100);
    expect(buildOperationalReport("credit-sales-total-report", facts()).totals["revenue"]).toBe(
      200,
    );
    expect(buildOperationalReport("sales-total-report", facts()).totals["revenue"]).toBe(300);
    expect(buildOperationalReport("credit-payments-report", facts()).totals["payments"]).toBe(70);
  });
  it("preserves customer opening and running balances across payments, returns and refunds", () => {
    const r = buildOperationalReport("customer-credit-payment-statement", facts(), {
      subject: "c",
    });
    expect(r.totals["opening"]).toBe(40);
    expect(r.totals["closing"]).toBe(155);
    expect(r.rows.at(-1)?.["balance"]).toBe(155);
  });
  it("computes net-of-tax profit using frozen costs and restored return costs", () => {
    const r = buildOperationalReport("income-statement-report", facts());
    expect(r.totals).toMatchObject({
      net_revenue: 252,
      cost: 130,
      gross_profit: 122,
      expenses: 30,
      net_profit: 92,
    });
  });
  it("refuses to substitute current product cost for missing historical cost", () => {
    const f = facts();
    f.lines[0]!["cost"] = null;
    const r = buildOperationalReport("gross-profit-summary", f);
    expect(r.complete).toBe(false);
    expect(r.totals["gross_profit"]).toBeNull();
    expect(r.notes.join()).toContain("current product costs are never substituted");
  });
  it("does not attribute organization expenses to a branch", () => {
    const f = facts();
    f.branch = "branch";
    expect(buildOperationalReport("income-statement-report", f).totals["net_profit"]).toBeNull();
    expect(buildOperationalReport("expense-report", f).totals["expenses"]).toBeNull();
  });
  it("does not manufacture old stock values before the verified baseline", () => {
    const f = facts();
    f.stock_available = false;
    expect(buildOperationalReport("current-stock-value", f)).toMatchObject({
      complete: false,
      rows: [],
      totals: {},
    });
  });
  it("keeps vendor reversal history instead of removing the original payment from an earlier period", () => {
    const f = facts();
    const r = buildOperationalReport("supplier-statement-report", f, { subject: "v" });
    expect(r.rows).toHaveLength(4);
    expect(r.totals["closing"]).toBe(90);
    f.to = "2026-12-02";
    expect(
      buildOperationalReport("supplier-statement-report", f, { subject: "v" }).totals["closing"],
    ).toBe(80);
    expect(buildOperationalReport("invoice-payment-report", facts()).totals["paid"]).toBe(0);
  });
  it("keeps petty cash outside revenue and preserves its opening balance", () => {
    expect(buildOperationalReport("petty-cash-report", facts()).totals).toEqual({
      opening: 100,
      closing: 70,
    });
  });
  it("escapes spreadsheet formula text while keeping numeric negative quantities numeric", () => {
    const csv = safeReportCsv([{ Product: '=HYPERLINK("bad")', Quantity: -2, Note: "line\nnext" }]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"-2"');
    expect(csv).toContain('"line\nnext"');
  });
});
