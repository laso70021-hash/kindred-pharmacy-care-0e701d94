import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  finance: false,
  allow: true,
  actor: "actor",
  rows: {} as Record<string, unknown[]>,
  queries: [] as { table: string; filters: unknown[][] }[],
  rpc: vi.fn(),
}));
vi.mock("@/lib/cloudhike-browser-client", () => ({
  cloudhike: {
    auth: { getUser: async () => ({ data: { user: { id: db.actor } }, error: null }) },
    rpc: db.rpc,
    from: (table: string) => {
      const record = { table, filters: [] as unknown[][] };
      db.queries.push(record);
      const query = {
        select: () => query,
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
        range: async () => ({ data: db.rows[table] ?? [], error: null }),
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
  db.rows = {};
  db.finance = false;
  db.allow = true;
  db.actor = "actor";
  db.rpc.mockClear();
  db.rpc.mockImplementation(async (_name, args) => ({
    data:
      _name === "dashboard_pos_records"
        ? { sales: db.rows["sales"] ?? [], payments: db.rows["sale_payments"] ?? [] }
        : _name === "wholesale_product_profit_costs"
          ? []
          : args._permission === "reports.finance"
            ? db.finance
            : db.allow,
    error: null,
  }));
});
it("retains server-enforced personal filters even if a caller presents an owner role in browser state", async () => {
  const data = await DailyDashboardService.load(owner, "actor", "b", ["b"], period);
  expect(data.team).toBe(false);
  expect(db.rpc).toHaveBeenCalledWith(
    "dashboard_pos_records",
    expect.objectContaining({
      _pharmacy: "business",
      _branches: ["b"],
      _starts_at: period.start,
      _ends_at: period.end,
    }),
  );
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

it("includes supplier POS and wholesale once, with warehouse-scoped POS payments", async () => {
  db.finance = true;
  db.rows["wholesale_orders"] = [
    {
      id: "order",
      order_number: "WO-1",
      total_amount: 400,
      reviewed_at: period.start,
      reviewed_by: "actor",
      status: "confirmed",
      payment_method: "cash",
      wholesale_order_items: [],
    },
  ];
  db.rows["sales"] = [
    {
      id: "sale",
      invoice_number: "INV-1",
      total: 100,
      tax: 0,
      created_at: period.start,
      cashier_id: "actor",
      payment_status: "paid",
      payment_method: "mpesa",
      sale_items: [],
    },
  ];
  db.rows["sale_payments"] = [
    {
      id: "payment",
      sale_id: "sale",
      amount: 100,
      payment_method: "mpesa",
      paid_at: period.start,
      sales: { invoice_number: "INV-1", payment_status: "paid" },
    },
  ];
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.sales.map((row) => row.channel).sort()).toEqual(["pos", "wholesale"]);
  expect(result.sales.reduce((sum, row) => sum + row.total, 0)).toBe(500);
  expect(result.payments.reduce((sum, row) => sum + row.amount, 0)).toBe(500);
  expect(db.rpc).toHaveBeenCalledWith(
    "dashboard_pos_records",
    expect.objectContaining({ _pharmacy: "business", _branches: ["warehouse"] }),
  );
});
it("does not read supplier POS when its independent sales permission is denied", async () => {
  db.rpc.mockImplementation(async (name, args) => ({
    data:
      name === "wholesale_product_profit_costs"
        ? []
        : args._permission === "sales.history"
          ? false
          : args._permission === "reports.finance"
            ? true
            : true,
    error: null,
  }));
  await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(db.queries.some((q) => q.table === "wholesale_orders")).toBe(true);
  expect(db.queries.some((q) => q.table === "sales" || q.table === "sale_payments")).toBe(false);
});

it("loads all-time supplier ledgers without requesting the bounded cost-report RPC", async () => {
  db.finance = true;
  await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    { ...period, start: "1900-01-01T00:00:00Z", end: "2100-01-01T00:00:00Z" },
    { includeCosts: false },
  );
  expect(db.rpc.mock.calls.some(([name]) => name === "wholesale_product_profit_costs")).toBe(false);
});
it("keeps warehouse finance and profit available when business-wide wholesale access is denied", async () => {
  const ws = {
    ...owner,
    business_type: "supplier",
    role: "manager",
    assigned_branch_ids: ["warehouse"],
    access: {
      permissions: [
        "sales.history",
        "prices.selling",
        "prices.buying",
        "reports.finance",
        "inventory.view",
      ],
      branch_permissions: {},
      organization_access: false,
    },
  } as Workspace;
  db.rpc.mockImplementation(async (name, args) => ({
    data:
      name === "dashboard_pos_records" ? { sales: [], payments: [] } : args._branch === "warehouse",
    error: null,
  }));
  const result = await DailyDashboardService.load(ws, "actor", "warehouse", ["warehouse"], period);
  expect(result).toMatchObject({ salesAllowed: true, profitAllowed: true, team: true });
  expect(db.queries.some((q) => q.table === "wholesale_orders")).toBe(false);
  expect(db.rpc).toHaveBeenCalledWith(
    "dashboard_pos_records",
    expect.objectContaining({ _include_costs: true, _branches: ["warehouse"] }),
  );
});
it("does not let a denied POS finance permission hide authorized team wholesale records", async () => {
  db.rpc.mockImplementation(async (name, args) => ({
    data:
      name === "dashboard_pos_records"
        ? { sales: [], payments: [] }
        : name === "wholesale_product_profit_costs"
          ? []
          : args._permission === "reports.finance"
            ? args._branch === null
            : true,
    error: null,
  }));
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.team).toBe(false);
  expect(db.queries.find((q) => q.table === "wholesale_orders")?.filters).not.toContainEqual([
    "eq",
    "reviewed_by",
    "actor",
  ]);
});
it("keeps buying costs restricted when the authoritative permission check denies them", async () => {
  db.rpc.mockImplementation(async (name, args) => ({
    data:
      name === "dashboard_pos_records"
        ? { sales: [], payments: [] }
        : args._permission === "prices.buying"
          ? false
          : true,
    error: null,
  }));
  const result = await DailyDashboardService.load(
    owner,
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.profitAllowed).toBe(false);
  expect(db.rpc).toHaveBeenCalledWith(
    "dashboard_pos_records",
    expect.objectContaining({ _include_costs: false }),
  );
});
