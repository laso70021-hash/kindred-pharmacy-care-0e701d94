import { beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  denied: false,
  patient: false,
  supplier: false,
  finance: true,
  buying: true,
  rows: [] as Record<string, unknown>[],
  tableRows: {} as Record<string, Record<string,unknown>[]>,
  selections: [] as string[],
  malformed: false,
  filters: [] as [string, string, unknown][],
  read: vi.fn(),
  generate: vi.fn(),
  finalize: vi.fn(),
  uncertain: vi.fn(),
}));
vi.mock("@/lib/covlo-scope.server", () => ({
  requireCovloScope: async () => {
    if (state.denied) throw new Error("AI access denied");
    return {
      patient: state.patient,
      business: {
        business_type: state.supplier ? "supplier" : "pharmacy",
        name: "Verified tenant",
      },
      permission: async (p: string) => p === 'prices.buying' ? state.buying : p !== "reports.finance" || state.finance,
    };
  },
}));
vi.mock("@/lib/plan-access.server", () => ({ requirePlanFeature: vi.fn() }));
vi.mock("@/lib/covlo-context.server", () => ({
  loadCovloContext: (...args: unknown[]) => {
    state.read(...args);
    return { facts: { source: "caller-scoped" } };
  },
}));
vi.mock("@/lib/openrouter.server", () => ({
  AI_MODEL: "fixed-model",
  generateResponse: (...args: unknown[]) => {
    state.generate(...args);
    return { usage: { promptTokens: 2, completionTokens: 3 } };
  },
  responseText: () =>
    state.malformed
      ? "{}"
      : JSON.stringify({
          cards: [
            {
              category: "stock",
              title: "Review current stock",
              detail: "Use the current inventory snapshot.",
              action: "inventory",
              actionLabel: "Open inventory",
            },
          ],
        }),
}));
vi.mock("@/lib/covlo-audit.server", () => ({
  admitCovloRequest: async () => "audit",
  finalizeCovloRequest: (...args: unknown[]) => state.finalize(...args),
  recordUncertainCovloRequest: (...args: unknown[]) => state.uncertain(...args),
}));
import { generateDashboardInsights } from "@/lib/dashboard-insights.server";
const input = {
  pharmacyId: "tenant",
  branchId: "warehouse",
  day: "2026-12-03",
  span: "day" as const,
};
function client() {
  return {
    rpc: async (name:string,args:any) => {if(name==='dashboard_pos_records'){state.filters.push(['sales','pharmacy_id',args._pharmacy]);if(args._branches?.[0])state.filters.push(['sales','branch_id',args._branches[0]]);}return ({
      data: name === 'dashboard_pos_records' ? {sales:state.tableRows['sales']??state.rows} : name === 'wholesale_product_profit_costs' ? [] : {
        configuration: { timezone: "Africa/Dar_es_Salaam", turnover_time: "00:00" },
        reporting_history: [],
        server_time: "2026-12-05T12:00:00Z",
      },
      error: null,
    });},
    from: (table: string) => {
      const q: any = {
        select: (columns: string) => { if (table === 'sales') state.selections.push(columns); return q; },
        insert: () => q,
        single: async () => ({ data: { id: "thread" }, error: null }),
        eq: (name: string, value: unknown) => {
          state.filters.push([table, name, value]);
          return q;
        },
        neq: () => q,
        in: () => q,
        gte: () => q,
        lt: () => q,
        order: () => q,
        range: async () => ({ data: state.tableRows[table] ?? state.rows, error: null }),
      };
      return q;
    },
  } as any;
}
beforeEach(() => {
  state.denied = false;
  state.patient = false;
  state.supplier = false;
  state.finance = true;
  state.buying = true;
  state.rows = [];
  state.tableRows = {};
  state.selections = [];
  state.malformed = false;
  state.filters = [];
  vi.clearAllMocks();
});
it("rejects unauthorized scope before reading business facts or calling AI", async () => {
  state.denied = true;
  await expect(generateDashboardInsights(client(), "actor", input)).rejects.toThrow(
    "AI access denied",
  );
  expect(state.read).not.toHaveBeenCalled();
  expect(state.generate).not.toHaveBeenCalled();
});
it("rejects patient personas from business insights", async () => {
  state.patient = true;
  await expect(generateDashboardInsights(client(), "actor", input)).rejects.toThrow(
    "business staff account",
  );
  expect(state.read).not.toHaveBeenCalled();
});
it("keeps supplier warehouse ids out of buyer-branch order filters", async () => {
  state.supplier = true;
  state.finance = false;
  await generateDashboardInsights(client(), "actor", input);
  expect(state.filters).toContainEqual(["wholesale_orders", "supplier_id", "tenant"]);
  expect(state.filters).toContainEqual(["wholesale_orders", "reviewed_by", "actor"]);
  expect(
    state.filters.some(([table, key]) => table === "wholesale_orders" && key === "branch_id"),
  ).toBe(false);
  expect(state.read).not.toHaveBeenCalled();
  expect(state.finalize).toHaveBeenCalledWith(
    "audit",
    { promptTokens: 2, completionTokens: 3 },
    ["dashboard_insights"],
    "fixed-model",
  );
});
it("scopes pharmacy sales to the selected branch and caller when finance is restricted", async () => {
  state.finance = false;
  await generateDashboardInsights(client(), "actor", input);
  expect(state.filters).toContainEqual(["sales", "pharmacy_id", "tenant"]);
  expect(state.filters).toContainEqual(["sales", "branch_id", "warehouse"]);
  // The native RPC applies the current actor and finance permission in SQL.
});
it("retains an uncertain audit reservation when provider output fails validation", async () => {
  state.malformed = true;
  await expect(generateDashboardInsights(client(), "actor", input)).rejects.toThrow();
  expect(state.finalize).not.toHaveBeenCalled();
  expect(state.uncertain).toHaveBeenCalledWith("audit", ["dashboard_insights"]);
});
it('passes verified discounted profit to AI using recorded cost snapshots', async () => {
  state.rows = [{ id: 'sale', total: 110, tax: 10, payment_method: 'cash', created_at: '2026-12-03T10:00:00Z', sale_items: [{ product_id: 'medicine', quantity: 2, total_price: 120, report_unit_cost: 60 }] }];
  await generateDashboardInsights(client(), 'actor', input);
  const payload = JSON.parse(state.generate.mock.calls[0]![0].input);
  expect(payload.selectedPeriod.profitability).toMatchObject({ complete: true, revenue: 100, cost: 120, profit: -20, margin: -20 });
});
it('does not select or disclose recorded costs without buying-price access', async () => {
  state.buying = false;
  await generateDashboardInsights(client(), 'actor', input);
  expect(state.selections.some(columns => columns.includes('report_unit_cost'))).toBe(false);
  const payload = JSON.parse(state.generate.mock.calls[0]![0].input);
  expect(payload.selectedPeriod.profitability).toMatchObject({ complete: false, reason: 'Buying-price access is required.' });
});

it('includes supplier POS alongside wholesale in the authenticated AI reporting facts',async()=>{
 state.supplier=true;
 state.tableRows['sales']=[{id:'pos',total:100,tax:0,created_at:'2026-12-03T10:00:00Z',payment_method:'cash',sale_items:[]}];
 state.tableRows['wholesale_orders']=[{id:'order',total_amount:400,reviewed_at:'2026-12-03T10:00:00Z',payment_method:'mpesa',wholesale_order_items:[]}];
 await generateDashboardInsights(client(),'actor',input);
 const payload=JSON.parse(state.generate.mock.calls[0]![0].input);
 expect(payload.selectedPeriod.recordedSales).toBe(500);
 expect(payload.selectedPeriod.transactions).toBe(2);
 expect(state.filters).toContainEqual(['sales','branch_id','warehouse']);
 expect(state.filters.some(([table,key])=>table==='wholesale_orders'&&key==='branch_id')).toBe(false);
});
