import { expect, it } from "vitest";
import {
  dashboardPeriod,
  dailyTrend,
  dailyCapabilities,
  dailySalesByUser,
  isWithinDay,
  type DailySale,
} from "@/lib/daily-dashboard";
import type { BusinessHoursSnapshot } from "@/lib/business-hours-contract";
import type { Workspace } from "@/lib/pharmacy-types";
function configuration(
  zone = "Africa/Dar_es_Salaam",
  cutoff = "00:00",
  at = "2026-11-29T10:00:00Z",
) {
  return {
    configuration: { timezone: zone, turnover_time: cutoff },
    reporting_history: [],
    server_time: at,
  } as unknown as BusinessHoursSnapshot;
}
it("defaults to a single owner-configured reporting day and excludes the next boundary", () => {
  const period = dashboardPeriod(
    configuration("Africa/Dar_es_Salaam", "06:00", "2026-11-29T02:59:59Z"),
  );
  expect(period.day).toBe("2026-11-28");
  expect(period.start).toBe("2026-11-28T03:00:00.000Z");
  expect(period.end).toBe("2026-11-29T03:00:00.000Z");
  expect(isWithinDay("2026-11-29T03:00:00Z", period)).toBe(false);
  expect(
    dashboardPeriod(configuration("Africa/Dar_es_Salaam", "06:00", "2026-11-29T03:00:00Z")).day,
  ).toBe("2026-11-29");
});
it("orders overnight trend buckets by actual time instead of putting midnight before the prior evening", () => {
  const period = dashboardPeriod(configuration("Africa/Dar_es_Salaam", "06:00"), "2026-11-28");
  const sale = (at: string, total: number) => ({ at, total }) as DailySale;
  expect(
    dailyTrend(
      [sale("2026-11-29T01:15:00Z", 20), sale("2026-11-28T20:15:00Z", 10), sale(period.end, 50)],
      period,
    ),
  ).toEqual([
    { at: "2026-11-28T20:00:00.000Z", amount: 10 },
    { at: "2026-11-29T01:00:00.000Z", amount: 20 },
  ]);
});
it("preserves historical and transitional boundaries instead of applying new cutoff retroactively", () => {
  const snapshot = configuration("Africa/Dar_es_Salaam", "06:00", "2026-11-28T23:00:00Z");
  snapshot.reporting_history = [
    { effective_day: "0001-01-01", timezone: "Africa/Dar_es_Salaam", turnover_time: "00:00" },
    { effective_day: "2026-11-29", timezone: "Africa/Dar_es_Salaam", turnover_time: "06:00" },
  ];
  const period = dashboardPeriod(snapshot);
  expect(period.day).toBe("2026-11-28");
  expect((Date.parse(period.end) - Date.parse(period.start)) / 3600000).toBe(30);
  const historical = dashboardPeriod(snapshot, "2026-11-27");
  expect(historical.start).toBe("2026-11-26T21:00:00.000Z");
  expect(historical.end).toBe("2026-11-27T21:00:00.000Z");
});
it("handles DST lengths and matches PostgreSQL overlap disambiguation", () => {
  const snapshot = configuration("America/New_York");
  const spring = dashboardPeriod(snapshot, "2026-03-08"),
    fall = dashboardPeriod(snapshot, "2026-11-01");
  expect((Date.parse(spring.end) - Date.parse(spring.start)) / 3600000).toBe(23);
  expect((Date.parse(fall.end) - Date.parse(fall.start)) / 3600000).toBe(25);
  expect(dashboardPeriod(configuration("America/New_York", "01:30"), "2026-11-01").start).toBe(
    "2026-11-01T06:30:00.000Z",
  );
});
it("hides recorded financial totals from cashiers and operational staff", () => {
  const base = {
    business_type: "pharmacy",
    status: "active",
    assigned_branch_ids: ["b"],
    access: {
      permissions: ["sales.history", "prices.selling", "inventory.view"],
      branch_permissions: {},
      organization_access: false,
    },
  } as unknown as Workspace;
  expect(dailyCapabilities({ ...base, role: "cashier" }, "b")).toMatchObject({
    sales: false,
    team: false,
    inventory: true,
    rider: false,
  });
  expect(
    dailyCapabilities(
      {
        ...base,
        role: "inventory_manager",
        access: { ...base.access!, permissions: ["inventory.view"] },
      },
      "b",
    ),
  ).toMatchObject({ sales: false, inventory: true });
  expect(
    dailyCapabilities(
      { ...base, role: "delivery_rider", access: { ...base.access!, permissions: [] } },
      "b",
    ),
  ).toMatchObject({ sales: false, team: false, rider: true });
  expect(dailyCapabilities({ ...base, role: "cashier" }, "other").sales).toBe(false);
});
it('uses assigned finance permissions for accountant dashboards instead of a role-name whitelist',()=>{
 const ws={business_type:'pharmacy',status:'active',role:'accountant',assigned_branch_ids:['b'],access:{permissions:['sales.history','prices.selling','reports.finance','shifts.finance'],branch_permissions:{},organization_access:false}} as unknown as Workspace;
 expect(dailyCapabilities(ws,'b')).toMatchObject({sales:true,team:true});
 expect(dailyCapabilities(ws,'other')).toMatchObject({sales:false,team:false});
});
it("counts every order as one customer including repeat customers and anonymous walk-ins", () => {
  const sale = (id: string, userId: string, total: number, customerId: string | null) =>
    ({ id, userId, total, customerId }) as DailySale;
  const rows = dailySalesByUser([
    sale("1", "a", 100, "customer"),
    sale("2", "a", 100, "customer"),
    sale("3", "a", 100, null),
    sale("4", "b", 300, null),
  ]);
  expect(rows).toEqual([
    { id: "a", total: 300, transactions: 3, customers: 3, percent: 50 },
    { id: "b", total: 300, transactions: 1, customers: 1, percent: 50 },
  ]);
});
