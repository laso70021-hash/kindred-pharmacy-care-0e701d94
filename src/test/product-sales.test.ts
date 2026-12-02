import { expect, it } from "vitest";
import {
  calculateProductSales,
  productSalesCsv,
  productSalesPeriod,
  productSalesTotals,
} from "@/lib/product-sales";
import { salesItem, salesRecord, salesSource } from "./fixtures/product-sales";

it("allocates invoice discounts and tax using recorded line weights and historical costs", () => {
  const data = calculateProductSales(
    salesSource([
      salesRecord({
        total: 180,
        tax: 10,
        items: [
          salesItem({ total: 150 }),
          salesItem({
            id: "other",
            product_id: "other",
            name: "Other",
            total: 50,
            quantity: 1,
            unit_cost: 20,
          }),
        ],
      }),
    ]),
  );
  expect(data.rows[0]).toMatchObject({ sales: 127.5, cost: 80, profit: 47.5 });
  expect(productSalesTotals(data.rows)).toEqual({ units: 3, sales: 170, cost: 100, profit: 70 });
});

it("keeps penny allocations balanced and preserves zero costs and losses", () => {
  const data = calculateProductSales(
    salesSource([
      salesRecord({
        total: 0.01,
        items: [
          salesItem({ total: 1, quantity: 1, unit_cost: 0 }),
          salesItem({ id: "b", product_id: "b", total: 1, quantity: 1, unit_cost: 1 }),
        ],
      }),
    ]),
  );
  expect(data.rows[0]?.profit).toBe(0.01);
  expect(productSalesTotals(data.rows)).toMatchObject({ sales: 0.01, cost: 1, profit: -0.99 });
});

it("excludes rejected, cancelled and refunded sales and deduplicates repeated transaction IDs", () => {
  const paid = salesRecord();
  const data = calculateProductSales(
    salesSource([
      paid,
      paid,
      ...["refunded", "cancelled", "pending", "rejected"].map((status) =>
        salesRecord({ id: status, status }),
      ),
    ]),
  );
  expect(productSalesTotals(data.rows)).toEqual({ units: 2, sales: 180, cost: 80, profit: 100 });
});

it("does not replace missing historical costs with zero or partially report a product margin", () => {
  const data = calculateProductSales(
    salesSource([
      salesRecord(),
      salesRecord({ id: "missing", items: [salesItem({ unit_cost: null })] }),
    ]),
  );
  expect(data.rows[0]).toMatchObject({ units: 4, sales: 360, cost: null, profit: null });
  expect(productSalesTotals(data.rows)).toMatchObject({ cost: null, profit: null });
});

it("redacts costs even if a denied source contains stale cost fields", () => {
  const source = salesSource();
  source.scope.profit = false;
  expect(calculateProductSales(source).rows[0]).toMatchObject({ cost: null, profit: null });
});

it("filters the selected shift and applies recorded item returns", () => {
  const data = calculateProductSales(
    salesSource([
      salesRecord({ shift_id: "a", items: [salesItem({ refunded_quantity: 1, refund_net: 90 })] }),
      salesRecord({ id: "b", shift_id: "b" }),
    ]),
    "a",
  );
  expect(productSalesTotals(data.rows)).toEqual({ units: 1, sales: 90, cost: 40, profit: 50 });
});

it("uses Monday-to-Sunday weeks and calendar months across year and leap-day boundaries", () => {
  expect(productSalesPeriod("2027-01-01", "weekly")).toEqual({
    starts_on: "2026-12-28",
    ends_on: "2027-01-03",
  });
  expect(productSalesPeriod("2028-02-18", "monthly")).toEqual({
    starts_on: "2028-02-01",
    ends_on: "2028-02-29",
  });
  expect(() => productSalesPeriod("2026-02-31", "daily")).toThrow();
});

it("exports all filtered products and totals, quotes names and prevents spreadsheet formulas", () => {
  const rows = calculateProductSales(
    salesSource([salesRecord({ items: [salesItem({ name: '=HYPERLINK("bad")' })] })]),
  ).rows;
  const csv = productSalesCsv(rows, true);
  expect(csv).toContain('HYPERLINK(""bad"")');
  expect(csv).toContain("\"'=HYPERLINK");
  expect(csv).toContain('"Totals","2","180","80","100"');
  expect(productSalesCsv(rows, false)).not.toContain('"80"');
  expect(productSalesCsv(rows, false)).toContain('"Restricted"');
});
