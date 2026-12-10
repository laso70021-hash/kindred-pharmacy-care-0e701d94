import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
const fixture = vi.hoisted(() => ({ allowCosts: true, activityAt: "2026-12-03T15:36:00Z" }));
vi.mock("@/lib/pharmacy-service", () => ({
  BusinessHoursService: {
    load: async () => ({
      server_time: "2026-12-06T10:00:00Z",
      configuration: { timezone: "Africa/Dar_es_Salaam", turnover_time: "00:00" },
      reporting_history: [],
    }),
  },
  DailyDashboardService: {
    load: async (
      _ws: unknown,
      _user: unknown,
      _branch: unknown,
      _branches: unknown,
      p: { start: string; end: string },
    ) => ({
      salesAllowed: true,
      profitAllowed: fixture.allowCosts,
      team: false,
      prescriptions: { pending: 0, dispensed: 0 },
      deliveries: [],
      payments: [],
      sales:
        Date.parse(p.start) <= Date.parse(fixture.activityAt) &&
        Date.parse(p.end) > Date.parse(fixture.activityAt)
          ? [
              {
                id: "sale",
                at: fixture.activityAt,
                total: 22750,
                userId: "actor",
                items: [
                  {
                    productId: "product",
                    name: "Recorded product",
                    amount: 22750,
                    quantity: 1,
                    cost: 10000,
                  },
                ],
              },
            ]
          : [],
    }),
  },
  WorkspaceService: { getStaff: async () => [] },
  ProcurementService: { snapshot: async () => ({ requests: [] }) },
  WholesaleService: { orders: async () => [] },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "warehouse",
    key: (...parts: unknown[]) => ["business", "warehouse", ...parts],
    queryIds: ["warehouse"],
    branches: [{ id: "warehouse", name: "Warehouse" }],
    setBranch: vi.fn(),
    allowAll: false,
    ready: true,
    isLoading: false,
    error: null,
    products: [],
    batches: [],
  }),
}));
vi.mock("@/hooks/useShiftState", () => ({
  useShiftState: () => ({ snapshot: { shifts: [] }, now: Date.parse("2026-12-06T10:00:00Z") }),
}));
vi.mock("@/lib/shift-schedule-service", () => ({ ShiftScheduleService: { team: async () => [] } }));
vi.mock("@/components/workspace/DashboardAIInsights", () => ({ DashboardAIInsights: () => null }));
vi.mock("recharts", () => ({
  ResponsiveContainer: () => null,
  Bar: () => null,
  BarChart: () => null,
  CartesianGrid: () => null,
  Cell: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));
import { BusinessDashboard } from "@/components/workspace/BusinessDashboard";
afterEach(() => {
  cleanup();
  fixture.allowCosts = true;
  fixture.activityAt = "2026-12-03T15:36:00Z";
  vi.useRealTimers();
});
function mount() {
  const ws = {
    id: "business",
    name: "Supplier",
    business_type: "supplier",
    role: "manager",
    status: "active",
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
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BusinessDashboard
        ws={ws}
        userId="actor"
        onNavigate={vi.fn()}
        allowedTabs={[]}
        onCreatePurchase={vi.fn()}
      />
    </QueryClientProvider>,
  );
}
it("explains an empty day and opens the latest authorized activity without moving past sales into today", async () => {
  mount();
  const latest = await screen.findByRole(
    "button",
    { name: "View latest activity" },
    { timeout: 5000 },
  );
  expect(screen.getByRole("status")).toHaveTextContent("No recorded sales in the selected period");
  const gross = screen.getByText("Gross profit", { selector: ".bd-kpi-title" }).closest("section")!;
  expect(within(gross).getByText("TZS 0")).toBeInTheDocument();
  fireEvent.click(latest);
  await waitFor(() => expect(within(gross).getByText("TZS 12,750")).toBeInTheDocument());
  expect(screen.getByLabelText("Date")).toHaveValue("2026-12-03");
});
it("keeps profit restricted when the server denies cost visibility", async () => {
  fixture.allowCosts = false;
  mount();
  await screen.findByRole("button", { name: "View latest activity" }, { timeout: 5000 });
  expect(
    within(
      screen.getByText("Gross profit", { selector: ".bd-kpi-title" }).closest("section")!,
    ).getByText("Restricted"),
  ).toBeInTheDocument();
});
it('refreshes new current-day sales on demand without changing the reporting date',async()=>{
 mount();await screen.findByRole('button',{name:'View latest activity'},{timeout:5000});
 fixture.activityAt='2026-12-06T10:00:00Z';fireEvent.click(screen.getByRole('button',{name:'Refresh analytics'}));
 const sales=screen.getByText('Sales',{selector:'.bd-kpi-title'}).closest('section')!;
 await waitFor(()=>expect(within(sales).getByText('TZS 22,750')).toBeInTheDocument());
 expect(screen.getByLabelText('Reporting date')).toHaveValue('2026-12-06');expect(screen.getByText(/Last successful activity refresh/)).toBeInTheDocument();
});
it('automatically picks up new confirmed sales on the next live refresh',async()=>{
 vi.useFakeTimers({toFake:['setInterval','clearInterval']});
 mount();await screen.findByRole('button',{name:'View latest activity'},{timeout:5000});fixture.activityAt='2026-12-06T10:00:00Z';
 await act(async()=>{await vi.advanceTimersByTimeAsync(15000);});
 const sales=screen.getByText('Sales',{selector:'.bd-kpi-title'}).closest('section')!;
 await waitFor(()=>expect(within(sales).getByText('TZS 22,750')).toBeInTheDocument());
 expect(screen.getByLabelText('Reporting date')).toHaveValue('2026-12-06');
});
