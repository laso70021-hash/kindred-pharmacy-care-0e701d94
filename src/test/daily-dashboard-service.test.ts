import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  finance: false,
  buying: true,
  allow: true,
  actor: "actor",
  supplierRows: [] as any[],
  posRows: [] as any[],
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
        range: async () => ({
          data:
            table === "wholesale_orders" ? db.supplierRows : table === "sales" ? db.posRows : [],
          error: null,
        }),
      };
      return query;
    },
  },
}));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
vi.mock("@/lib/local-stock-client", () => ({ localStockEnabled: false, localStockRpc: vi.fn() }));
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
  db.rpc.mockReset();
  db.queries = [];
  db.finance = false;
  db.buying = true;
  db.allow = true;
  db.actor = "actor";
  db.supplierRows = [];
  db.posRows = [];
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
it("combines supplier POS and confirmed wholesale facts once while filtering only POS by warehouse", async () => {
  db.finance = true;
  db.posRows = [
    {
      id: "pos",
      invoice_number: "INV",
      total: 50,
      tax: 0,
      created_at: period.start,
      cashier_id: "actor",
      customer_id: "customer",
      payment_method: "cash",
      payment_status: "paid",
      shift_id: "shift",
      sale_items: [],
    },
  ];
  db.supplierRows = [
    {
      id: "wholesale",
      order_number: "ORD",
      total_amount: 100,
      reviewed_at: period.start,
      reviewed_by: "actor",
      buyer_pharmacy_id: "buyer",
      payment_method: "bank",
      status: "confirmed",
      wholesale_order_items: [],
    },
  ];
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.sales.map((row) => [row.id, row.source, row.total])).toEqual([
    ["wholesale", "wholesale", 100],
    ["pos", "pos", 50],
  ]);
  expect(result.sales.reduce((sum, row) => sum + row.total, 0)).toBe(150);
  expect(db.queries.find((q) => q.table === "sales")?.filters).toContainEqual([
    "in",
    "branch_id",
    ["warehouse"],
  ]);
  expect(
    db.queries
      .find((q) => q.table === "wholesale_orders")
      ?.filters.some((filter) => filter[1] === "branch_id"),
  ).toBe(false);
});
it("supplier staff with branch POS permissions do not receive organization wholesale totals", async () => {
  const staff = {
    ...owner,
    business_type: "supplier",
    role: "manager",
    assigned_branch_ids: ["warehouse"],
    access: {
      permissions: ["sales.history", "prices.selling"],
      branch_permissions: {},
      organization_access: false,
      revision: "staff",
    },
  } as Workspace;
  const result = await DailyDashboardService.load(
    staff,
    "actor",
    "warehouse",
    ["warehouse"],
    period,
  );
  expect(result.posAllowed).toBe(true);
  expect(result.wholesaleAllowed).toBe(false);
  expect(result.team).toBe(false);
  expect(db.queries.some((q) => q.table === "wholesale_orders")).toBe(false);
  expect(db.queries.find((q) => q.table === "sales")?.filters).toContainEqual([
    "eq",
    "cashier_id",
    "actor",
  ]);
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
  db.supplierRows = [
    {
      id: "order",
      order_number: "ORDER-1",
      total_amount: 100,
      reviewed_at: period.start,
      reviewed_by: "actor",
      buyer_pharmacy_id: "buyer",
      payment_method: "cash",
      status: "confirmed",
      wholesale_order_items: [
        {
          id: "line",
          supplier_product_id: "product",
          product_name: "Product",
          total_price: 100,
          quantity: 1,
        },
      ],
    },
  ];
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

it("does not request restricted supplier costs when the activity period is empty", async () => {
  db.finance = true;
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    null,
    null,
    period,
  );
  expect(result.sales).toEqual([]);
  expect(db.rpc).not.toHaveBeenCalledWith("wholesale_product_profit_costs", expect.anything());
});

it("retains authorized supplier sales when the cost endpoint rejects profit access", async () => {
  db.finance = true;
  db.supplierRows = [
    {
      id: "order",
      order_number: "ORDER-1",
      total_amount: 100,
      reviewed_at: period.start,
      reviewed_by: "actor",
      buyer_pharmacy_id: "buyer",
      payment_method: "cash",
      status: "confirmed",
      wholesale_order_items: [
        {
          id: "line",
          supplier_product_id: "product",
          product_name: "Product",
          total_price: 100,
          quantity: 1,
        },
      ],
    },
  ];
  db.rpc.mockImplementation(async (name, args) =>
    name === "wholesale_product_profit_costs"
      ? { data: null, error: { code: "42501", message: "Supplier profit access denied" } }
      : { data: true, error: null },
  );
  const result = await DailyDashboardService.load(
    { ...owner, business_type: "supplier" },
    "actor",
    null,
    null,
    period,
  );
  expect(result.salesAllowed).toBe(true);
  expect(result.profitAllowed).toBe(false);
  expect(result.sales).toHaveLength(1);
  expect(result.sales[0]!.items[0]).not.toHaveProperty("totalCost");
});

it("does not hide transport or database failures as permission denials", async () => {
  db.finance = true;
  db.supplierRows = [{ id: "order", order_number: "ORDER-1", wholesale_order_items: [] }];
  db.rpc.mockImplementation(async (name) =>
    name === "wholesale_product_profit_costs"
      ? { data: null, error: { message: "Connection unavailable" } }
      : { data: true, error: null },
  );
  await expect(
    DailyDashboardService.load(
      { ...owner, business_type: "supplier" },
      "actor",
      null,
      null,
      period,
    ),
  ).rejects.toThrow("Connection unavailable");
});
