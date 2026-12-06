import { expect, it } from "vitest";
import {
  businessDashboardPeriods,
  dashboardReorders,
  expiryWindows,
  changePercent,
  dashboardProducts,
  dashboardProfit,
  latestDashboardActivity,
} from "@/lib/business-dashboard";
import { allocateSaleNet } from "@/lib/sales-intelligence";
import { procurementOnOrder, type ProcurementRequest } from "@/lib/procurement";
import { heldSalesSchema, resumeHeldLines } from "@/lib/pos-held-sales";
import type { BusinessHoursSnapshot } from "@/lib/business-hours-contract";
import type { WsProduct, WsBatch } from "@/lib/pharmacy-types";
import type { DailySale } from "@/lib/daily-dashboard";

const clock = {
  configuration: { timezone: "Africa/Dar_es_Salaam", turnover_time: "06:00" },
  reporting_history: [],
  server_time: "2026-12-05T02:00:00Z",
} as unknown as BusinessHoursSnapshot;
it("finds the latest authorized activity using the actual reporting cutoff", () => {
  expect(latestDashboardActivity([{ at: "2026-12-04T02:00:00Z" } as DailySale], clock)).toBe(
    "2026-12-03",
  );
  expect(latestDashboardActivity([], clock)).toBeNull();
  expect(latestDashboardActivity([{ at: "invalid" } as DailySale], clock)).toBeNull();
});
it("uses business-day cutoffs for Monday weeks, full months and current 30-day demand", () => {
  const week = businessDashboardPeriods(clock, "2026-12-03", "week");
  expect(week.current.start).toBe("2026-11-30T03:00:00.000Z");
  expect(week.current.end).toBe("2026-12-07T03:00:00.000Z");
  expect(week.previous.start).toBe("2026-11-23T03:00:00.000Z");
  const month = businessDashboardPeriods(clock, "2026-12-03", "month");
  expect(month.previous.start).toBe("2026-11-01T03:00:00.000Z");
  expect(month.current.end).toBe("2027-01-01T03:00:00.000Z");
  expect(month.demand.start).toBe("2026-11-05T03:00:00.000Z");
  expect(month.demand.end).toBe("2026-12-05T03:00:00.000Z");
});
it("does not invent demand or growth when the baseline is missing", () => {
  const p = {
    id: "a",
    name: "Medicine",
    is_active: true,
    stock: 0,
    min_stock_level: 0,
  } as WsProduct;
  expect(dashboardReorders([p], [])[0]).toMatchObject({ daily: 0, cover: null, quantity: 0 });
  expect(changePercent(50, 0)).toBeNull();
  expect(changePercent(0, 0)).toBe(0);
});
it("subtracts committed purchases from ten-day demand plus minimum safety stock", () => {
  const product = {
    id: "a",
    name: "Medicine",
    is_active: true,
    stock: 10,
    min_stock_level: 5,
  } as WsProduct;
  const demand = [{ items: [{ productId: "a", quantity: 90 }] }] as DailySale[];
  expect(dashboardReorders([product], demand, { a: 20 })[0]).toMatchObject({
    daily: 3,
    quantity: 5,
    ordered: 20,
  });
  const request = (status: string, orders: unknown[] = []) =>
    ({
      status,
      items: [{ product_id: "a", supplier_id: "s", quantity: 20 }],
      orders,
    }) as ProcurementRequest;
  expect(procurementOnOrder([request("draft"), request("rejected")])).toEqual({});
  expect(procurementOnOrder([request("pending_approval")])).toEqual({ a: 20 });
  expect(
    procurementOnOrder(
      [request("approved", [{ supplier_id: "s", order_id: "o" }])],
      [{ id: "o", status: "completed" }],
    ),
  ).toEqual({});
  expect(
    procurementOnOrder(
      [request("approved", [{ supplier_id: "s", order_id: "o" }])],
      [{ id: "o", status: "dispatched" }],
    ),
  ).toEqual({ a: 20 });
});
it("places positive batches in disjoint expiry windows", () => {
  const batches = [-1, 0, 30, 31, 60, 61, 90, 91].map((days) => ({
    days_to_expiry: days,
    quantity: 2,
    cost_per_unit: 10,
  })) as WsBatch[];
  expect(expiryWindows(batches).map((w) => [w.batches, w.value])).toEqual([
    [1, 20],
    [2, 40],
    [2, 40],
    [2, 40],
  ]);
});
it("resumes held identifiers at current stock and rejects persisted prices", () => {
  const lines = [
    { id: "a", qty: 10 },
    { id: "b", qty: 3 },
    { id: "c", qty: 1 },
  ];
  expect(
    resumeHeldLines(lines, [
      { id: "a", stock: 4, is_active: true },
      { id: "b", stock: 7, is_active: false },
    ]),
  ).toEqual([{ id: "a", qty: 4 }]);
  expect(
    heldSalesSchema.safeParse([
      {
        id: "f5b32b86-3953-4e34-9a67-42936f68e43c",
        at: "2026-12-05",
        lines: [],
        patient: "Sensitive",
      },
    ]).success,
  ).toBe(false);
});

it("reconciles discounted tax-exclusive profit across products and multiple batch lines", () => {
  const net = allocateSaleNet(110, 10, [60, 60]);
  expect(net).toEqual([50, 50]);
  const sales = [
    {
      items: [
        { productId: "a", quantity: 2, amount: 60, netAmount: net[0], cost: 30 },
        { productId: "a", quantity: 1, amount: 60, netAmount: net[1], cost: 20 },
      ],
    },
  ] as DailySale[];
  expect(dashboardProfit(sales)).toMatchObject({
    complete: true,
    revenue: 100,
    cost: 50,
    profit: 50,
    margin: 50,
  });
  expect(dashboardProducts(sales, [{ id: "a", cost_price: 99999 } as WsProduct])[0]).toMatchObject({
    units: 3,
    profit: 50,
    margin: 50,
  });
  expect(allocateSaleNet(1, 0, [1, 1, 1])).toEqual([0.34, 0.33, 0.33]);
});
it("keeps missing costs distinct from zero costs and preserves negative gross profit", () => {
  const sale = (cost: number | null) =>
    [{ items: [{ productId: "a", quantity: 1, amount: 10, netAmount: 10, cost }] }] as DailySale[];
  expect(dashboardProfit(sale(null))).toMatchObject({
    complete: false,
    profit: null,
    margin: null,
  });
  expect(dashboardProfit(sale(0))).toMatchObject({ complete: true, profit: 10, margin: 100 });
  expect(dashboardProfit(sale(15))).toMatchObject({ complete: true, profit: -5, margin: -50 });
  expect(dashboardProfit([])).toMatchObject({ complete: true, profit: 0, margin: null });
});
