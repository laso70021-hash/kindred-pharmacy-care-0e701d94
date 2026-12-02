import { expect, it } from "vitest";
import { comparativeReport, previousSalesPeriod, reportGrowth } from "@/lib/report-comparison";
import { salesSource, salesRecord, salesItem } from "./fixtures/product-sales";
import type { IntelligenceShift } from "@/lib/sales-intelligence";
const prior = (sales = 100) =>
  salesSource([salesRecord({ id: "prior", local_at: "2026-12-01T12:00:00", total: sales })]);
it("uses calendar boundaries across weeks, months, leap years and year changes", () => {
  expect(previousSalesPeriod("2026-01-01", "daily")).toEqual({
    starts_on: "2025-12-31",
    ends_on: "2025-12-31",
  });
  expect(previousSalesPeriod("2026-01-01", "weekly")).toEqual({
    starts_on: "2025-12-22",
    ends_on: "2025-12-28",
  });
  expect(previousSalesPeriod("2024-03-31", "monthly")).toEqual({
    starts_on: "2024-02-01",
    ends_on: "2024-02-29",
  });
  expect(previousSalesPeriod("2025-06-03", "annual")).toEqual({
    starts_on: "2024-01-01",
    ends_on: "2024-12-31",
  });
});
it("never produces infinite growth or invents unknown historical costs", () => {
  expect(reportGrowth(100, 0)).toMatchObject({ direction: "up", percent: null, delta: 100 });
  expect(reportGrowth(0, 100)).toMatchObject({ direction: "down", percent: -100 });
  const result = comparativeReport(
    salesSource(),
    salesSource([salesRecord({ items: [salesItem({ unit_cost: null })] })]),
    { date: "2026-12-02", period: "daily" },
  );
  expect(result.insights.growth.cost.direction).toBe("unavailable");
});
it("counts unique shifts once per employee identity, keeping equal names separate", () => {
  const current = salesSource();
  current.shifts = [
    { id: "s1", user_id: "a", employee_name: "Sam", shift_number: "test" },
    { id: "s1", user_id: "a", employee_name: "Sam", shift_number: "test" },
    { id: "s2", user_id: "a", employee_name: "Sam", shift_number: "test" },
    { id: "s3", user_id: "b", employee_name: "Sam", shift_number: "test" },
  ] as IntelligenceShift[];
  const result = comparativeReport(current, prior(), { date: "2026-12-02", period: "daily" });
  expect(result.insights.employees.filter((row) => row.name === "Sam")).toEqual([
    { id: "a", name: "Sam", shifts: 2, previousShifts: 0 },
    { id: "b", name: "Sam", shifts: 1, previousShifts: 0 },
  ]);
});
it("cross-filters facts while retaining the selected chart context and stable invoice allocations", () => {
  const current = salesSource([
    salesRecord({
      items: [
        salesItem({ product_id: "a", total: 100, quantity: 1 }),
        salesItem({ id: "b", product_id: "b", total: 100, quantity: 1 }),
      ],
    }),
  ]);
  const result = comparativeReport(current, prior(), {
    date: "2026-12-02",
    period: "daily",
    productIds: ["a"],
  });
  expect(result.current.totals.sales).toBe(90);
  expect(result.insights.facets.products).toHaveLength(2);
  expect(result.current.transactions[0]?.sales).toBe(90);
  const branch = comparativeReport(current, prior(), {
    date: "2026-12-02",
    period: "daily",
    branchId: "other",
  });
  expect(branch.current.totals.sales).toBe(0);
  expect(branch.insights.facets.branches[0]?.value).toBe(180);
});
it("compares the same current Top cohort and includes products whose sales fell to zero", () => {
  const before = salesSource([
    salesRecord({ id: "p", total: 400, items: [salesItem({ product_id: "gone" })] }),
    salesRecord({ id: "p2", total: 100 }),
  ]);
  const all = comparativeReport(salesSource(), before, { date: "2026-12-02", period: "daily" });
  expect(all.insights.products.find((row) => row.id === "gone")?.sales).toMatchObject({
    current: 0,
    previous: 400,
    percent: -100,
    direction: "down",
  });
  const top = comparativeReport(salesSource(), before, {
    date: "2026-12-02",
    period: "daily",
    top: 5,
  });
  expect(top.insights.previousTotals?.sales).toBe(100);
});
it("keeps branch identities distinct and reports their exact shares", () => {
  const source = salesSource([
    salesRecord({ branch_name: "Same" }),
    salesRecord({ id: "s2", branch_id: "other", branch_name: "Same", total: 60 }),
  ]);
  const result = comparativeReport(source, prior(), { date: "2026-12-02", period: "daily" });
  expect(result.insights.facets.branches.map((row) => row.percent)).toEqual([75, 25]);
});
it("compares hourly points to the previous day and marks nonexistent prior calendar days unavailable", () => {
  const result = comparativeReport(salesSource(), prior(), {
    date: "2026-12-02",
    period: "daily",
    bucket: "12:00",
  });
  expect(result.insights.previousTotals?.sales).toBe(100);
  expect(result.insights.facets.series).toHaveLength(24);
  expect(result.insights.facets.series.find((row) => row.bucket === "23:00")?.sales).toBeNull();
  const march = comparativeReport(salesSource(), prior(), {
    date: "2026-03-31",
    period: "monthly",
    bucket: "2026-03-31",
  });
  expect(march.insights.previousTotals).toBeNull();
});

it("filters every shift belonging to an employee without filtering by their display name", () => {
  const current = salesSource([
    salesRecord({ id: "a", employee_id: "one", employee_name: "Same", shift_id: "shift-a" }),
    salesRecord({ id: "b", employee_id: "one", employee_name: "Same", shift_id: "shift-b" }),
    salesRecord({ id: "c", employee_id: "two", employee_name: "Same" }),
  ]);
  const result = comparativeReport(current, salesSource([]), {
    date: "2026-12-02",
    period: "daily",
    employeeId: "one",
  });
  expect(result.insights.employees.find((row) => row.id === "one")?.shifts).toBe(2);
  expect(result.current.transactions).toHaveLength(2);
  expect(result.current.totals.sales).toBe(360);
});
