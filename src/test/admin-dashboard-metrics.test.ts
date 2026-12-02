import { expect, it } from "vitest";
import {
  businessPlanDistribution,
  confirmedRevenueTrend,
  recordedAIRequests,
  recordedOCRDocuments,
  subscriptionRevenue,
} from "@/lib/admin-dashboard-metrics";
import { customRange } from "@/lib/date-range";
it("counts each processed review once in the selected date range", () => {
  const records = [
    { id: "one", createdAt: "2026-12-01T10:00:00Z" },
    { id: "one", createdAt: "2026-12-01T10:00:00Z" },
    { id: "old", createdAt: "2026-11-01T10:00:00Z" },
  ];
  expect(recordedOCRDocuments(records, customRange("2026-12-01", "2026-12-01"))).toBe(1);
  expect(recordedOCRDocuments([], null)).toBe(0);
});

it("recognizes confirmed subscriptions on confirmation dates independently of tenant sales", () => {
  const receipts = [
    { id: "old", amount: 120, confirmedAt: "2026-10-31T12:00:00Z" },
    { id: "first", amount: 600, confirmedAt: "2026-11-01T12:00:00Z" },
    { id: "second", amount: 300, confirmedAt: "2026-11-01T13:00:00Z" },
    { id: "last", amount: 90, confirmedAt: "2026-11-29T12:00:00Z" },
    { id: "future", amount: 450, confirmedAt: "2026-12-01T12:00:00Z" },
  ];
  const range = customRange("2026-11-01", "2026-11-29");
  expect(subscriptionRevenue(receipts, range)).toBe(990);
  expect(confirmedRevenueTrend(receipts, range)).toEqual([
    { date: "01 Nov", revenue: 900 },
    { date: "29 Nov", revenue: 90 },
  ]);
  expect(subscriptionRevenue([], range)).toBe(0);
  expect(confirmedRevenueTrend([], range)).toEqual([]);
});
it("counts recorded AI completions in the selected dates without assuming feature toggles equal usage", () => {
  expect(
    recordedAIRequests(
      [
        { id: "a", createdAt: "2026-11-29T12:00:00Z" },
        { id: "b", createdAt: "2026-11-28T12:00:00Z" },
      ],
      customRange("2026-11-29", "2026-11-29"),
    ),
  ).toBe(1);
  expect(recordedAIRequests([], null)).toBe(0);
});
it("shows only actual plan populations, counts trial separately, and includes unfamiliar plans", () => {
  const chart = businessPlanDistribution([
    { plan: "Professional", subscription_status: "trial" },
    { plan: "Professional", subscription_status: "active" },
    { plan: "Starter", subscription_status: "active" },
  ]);
  expect(chart.map(({ name, value }) => ({ name, value }))).toEqual([
    { name: "Professional", value: 1 },
    { name: "Starter", value: 1 },
    { name: "Trial", value: 1 },
  ]);
  expect(chart.reduce((sum, row) => sum + row.value, 0)).toBe(3);
  expect(chart.find((row) => row.name === "Enterprise")).toBeUndefined();
  expect(businessPlanDistribution([])).toEqual([]);
});
