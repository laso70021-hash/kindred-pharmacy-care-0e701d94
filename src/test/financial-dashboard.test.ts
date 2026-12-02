import { describe, expect, it } from "vitest";
import { financialDashboard } from "@/lib/financial-dashboard";
import { productSalesPeriod } from "@/lib/product-sales";
import { salesSource, salesRecord, salesItem } from "./fixtures/product-sales";
import { saleFigures, trend } from "@/lib/analytics";
import { profitSummary } from "@/lib/workspace";
import type { WsSale } from "@/lib/pharmacy-types";

describe("financial reports share confirmed historical facts", () => {
  it("keeps all transactions of a selected product even when its recorded name changed", () => {
    const source = salesSource([
      salesRecord({ items: [salesItem({ name: "Original name" })] }),
      salesRecord({ id: "second", items: [salesItem({ name: "Renamed product" })] }),
    ]);
    const report = financialDashboard(source, "daily", null, "Original", 5);
    expect(report.transactions).toHaveLength(2);
    expect(report.totals.sales).toBe(360);
    expect(report.rows[0]?.sales).toBe(360);
  });
  it("ranks Top products after filtering and keeps allocated invoice amounts aligned across all results", () => {
    const items = [600, 500, 400, 300, 200, 100].map((total, index) =>
      salesItem({
        id: `line-${index}`,
        product_id: `product-${index}`,
        name: `Product ${index}`,
        quantity: 1,
        total,
      }),
    );
    const source = salesSource([
      salesRecord({ subtotal: 2100, total: 1890, discount: 210, items }),
    ]);
    const top = financialDashboard(source, "daily", null, "", 5);
    expect(top.rows.map((row) => row.id)).toEqual([
      "product-0",
      "product-1",
      "product-2",
      "product-3",
      "product-4",
    ]);
    expect(top.totals).toEqual({ units: 5, sales: 1800, cost: 200, profit: 1600 });
    expect(top.transactions[0]?.sales).toBe(1800);
    expect(top.series[0]?.sales).toBe(1800);
    expect(top.expenses).toBeNull();
    expect(financialDashboard(source, "daily", null, "Product 5", 5).rows[0]?.sales).toBe(90);
    expect(financialDashboard(source, "daily", null, "", null).totals.sales).toBe(1890);
  });
  it("keeps transaction totals, product totals and series aligned after invoice discounts and tax", () => {
    const source = salesSource([
      salesRecord({ total: 200, tax: 20 }),
      salesRecord({ id: "void", status: "cancelled" }),
      salesRecord({ id: "refund", status: "refunded" }),
    ]);
    const report = financialDashboard(source, "daily");
    expect(report.transactions).toHaveLength(1);
    expect(report.totals).toEqual({ units: 2, sales: 180, cost: 80, profit: 100 });
    expect(report.series).toEqual([{ date: "12:00", sales: 180, cost: 80, profit: 100 }]);
  });
  it("searches before pagination without reallocating the invoice discount to the matching product", () => {
    const source = salesSource([
      salesRecord({
        total: 180,
        items: [
          salesItem({ product_id: "a", name: "Alpha", quantity: 1, total: 100 }),
          salesItem({ id: "b", product_id: "b", name: "Beta", quantity: 1, total: 100 }),
        ],
      }),
    ]);
    const report = financialDashboard(source, "monthly", null, "beta");
    expect(report.rows).toHaveLength(1);
    expect(report.transactions).toHaveLength(1);
    expect(report.totals.sales).toBe(90);
    expect(report.transactions[0]?.sales).toBe(90);
    expect(report.expenses).toBeNull();
  });
  it("marks historical costs and unallocated expenses incomplete, while preserving a true zero cost", () => {
    const missing = financialDashboard(
      salesSource([salesRecord({ items: [salesItem({ unit_cost: null })] })]),
      "daily",
    );
    expect(missing.totals.cost).toBeNull();
    expect(missing.totals.profit).toBeNull();
    expect(missing.netProfit).toBeNull();
    const source = salesSource([salesRecord({ items: [salesItem({ unit_cost: 0 })] })]);
    source.scope.organization = true;
    source.expenses = [{ id: "expense", date: "2026-12-02", amount: 30, category: "Rent" }];
    const complete = financialDashboard(source, "annual");
    expect(complete.totals.cost).toBe(0);
    expect(complete.netProfit).toBe(150);
    expect(financialDashboard(source, "annual", "shift").expenses).toBeNull();
  });
  it("uses local calendar years including leap days", () => {
    expect(productSalesPeriod("2024-02-29", "annual")).toEqual({
      starts_on: "2024-01-01",
      ends_on: "2024-12-31",
    });
  });
  it("does not turn missing costs into zero in older reports", () => {
    const sale = {
      id: "s",
      invoice_number: "INV",
      total: 200,
      tax: 20,
      branch_id: "b",
      payment_method: "cash",
      created_at: "2026-12-02T09:00:00Z",
      items: [{ product_id: "p", quantity: 2, unit_cost: null, line_total: 180 }],
    } satisfies WsSale;
    expect(saleFigures(sale)).toEqual({ revenue: 180, cost: null });
    expect(trend([sale], [], "day")[0]?.gross).toBeNull();
    expect(profitSummary([sale], []).netProfit).toBeNull();
  });
});
