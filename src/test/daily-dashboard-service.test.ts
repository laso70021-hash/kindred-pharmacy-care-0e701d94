import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  finance: false,
  buying: true,
  allow: true,
  actor: "actor",
  queries: [] as { table: string; filters: unknown[][]; columns?: string }[],
  rpc: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: db.actor } }, error: null }) },
    rpc: db.rpc,
    from: (table: string) => {
      const record: (typeof db.queries)[number] = { table, filters: [] as unknown[][] };
      db.queries.push(record);
      const query = {
        select: (columns?: string) => {
          if (columns) record.columns = columns;
          return query;
        },
        eq: (...args: unknown[]) => {
          record.filters.push(["eq", ...args]);
          return query;
        },
        neq: (...args: unknown[]) => {
          record.filters.push(["neq", ...args]);
          return query;
        },
        gte: (...args: unknown[]) => {
          record.filters.push(["gte", ...args]);
          return query;
        },
        lt: (...args: unknown[]) => {
          record.filters.push(["lt", ...args]);
          return query;
        },
        in: (...args: unknown[]) => {
          record.filters.push(["in", ...args]);
          return query;
        },
        order: () => query,
        range: async () => ({ data: [], error: null }),
      };
      return query;
    },
  },
}));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
import { DailyDashboardService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
const owner = { id: "business", role: "owner", business_type: "pharmacy" } as Workspace;
const period = {
  day: "2026-11-29",
  start: "2026-11-28T21:00:00.000Z",
  end: "2026-11-29T21:00:00.000Z",
  timezone: "Africa/Dar_es_Salaam",
  endTimezone: "Africa/Dar_es_Salaam",
};
beforeEach(() => {
  db.queries = [];
  db.finance = false;
  db.buying = true;
  db.allow = true;
  db.actor = "actor";
  db.rpc.mockImplementation(async (name, args) => ({
    data:
      name === "wholesale_product_profit_costs"
        ? []
        : args._permission === "reports.finance"
          ? db.finance
          : args._permission === "prices.buying"
            ? db.buying
            : db.allow,
    error: null,
  }));
});
it("retains server-enforced personal filters even if a caller presents an owner role in browser state", async () => {
  const data = await DailyDashboardService.load(owner, "actor", "b", ["b"], period);
  expect(data.team).toBe(false);
  expect(db.queries.find((q) => q.table === "sales")?.filters).toEqual(
    expect.arrayContaining([
      ["eq", "cashier_id", "actor"],
      ["in", "branch_id", ["b"]],
      ["gte", "created_at", period.start],
      ["lt", "created_at", period.end],
    ]),
  );
  expect(db.queries.find((q) => q.table === "sale_payments")?.filters).toContainEqual([
    "eq",
    "sales.cashier_id",
    "actor",
  ]);
});
it("never treats buyer branch ids as supplier warehouses", async () => {
  db.finance = true;
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.team).toBe(true);
  const query = db.queries.find((q) => q.table === "wholesale_orders");
  expect(query?.filters).toContainEqual(["eq", "supplier_id", "business"]);
  expect(query?.filters.some((filter) => filter[1] === "branch_id")).toBe(false);
});
it("blocks a changed session and skips sales reads when server permission is denied", async () => {
  await expect(
    DailyDashboardService.load(owner, "another-user", "b", ["b"], period),
  ).rejects.toThrow("session changed");
  db.allow = false;
  const result = await DailyDashboardService.load(owner, "actor", "b", ["b"], period);
  expect(result.salesAllowed).toBe(false);
  expect(
    db.queries.filter((query) =>
      ["sales", "sale_payments", "wholesale_orders"].includes(query.table),
    ),
  ).toHaveLength(0);
});

it("omits cost snapshot columns when the server denies buying-price permission", async () => {
  db.finance = true;
  db.buying = false;
  const result = await DailyDashboardService.load(owner, "actor", "b", ["b"], period);
  expect(result.profitAllowed).toBe(false);
  expect(db.queries.find((row) => row.table === "sales")?.columns).not.toContain(
    "report_unit_cost",
  );
});
it("uses the private supplier cost RPC only for authorized finance users", async () => {
  db.finance = true;
  await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(db.rpc).toHaveBeenCalledWith("wholesale_product_profit_costs", {
    _pharmacy: owner.id,
    _starts_at: period.start,
    _ends_at: period.end,
  });
  expect(db.queries.find((row) => row.table === "wholesale_orders")?.columns).not.toContain(
    "report_total_cost",
  );
});
