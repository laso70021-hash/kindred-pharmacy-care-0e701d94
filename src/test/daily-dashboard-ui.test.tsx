vi.mock("@/lib/shift-schedule-service", () => ({ ShiftScheduleService: { team: async () => [] } }));
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DailyWorkspaceDashboard } from "@/components/workspace/DailyWorkspaceDashboard";
import type { Workspace } from "@/lib/pharmacy-types";
import type { DailyDashboardData } from "@/lib/daily-dashboard";
const mocks = vi.hoisted(() => ({ load: vi.fn(), data: null as DailyDashboardData | null }));
vi.mock("@/lib/pharmacy-service", () => ({
  BusinessHoursService: {
    load: async () => ({
      server_time: "2026-11-29T10:00:00Z",
      configuration: { timezone: "Africa/Dar_es_Salaam", turnover_time: "06:00" },
      reporting_history: [],
    }),
  },
  DailyDashboardService: {
    load: (...args: unknown[]) => {
      mocks.load(...args);
      return Promise.resolve(mocks.data);
    },
  },
  WorkspaceService: {
    getProducts: async () => [],
    getBatches: async () => [],
    getStaff: async () => [],
  },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "b",
    branches: [{ id: "b", name: "Assigned branch" }],
    ready: true,
    allowAll: false,
    setBranch: vi.fn(),
  }),
}));
vi.mock("@/hooks/useShiftState", () => ({
  useShiftState: () => ({
    snapshot: { shifts: [] },
    mine: null,
    now: Date.parse("2026-11-29T10:00:00Z"),
  }),
}));
vi.mock("recharts", () => ({
  ResponsiveContainer: () => null,
  Bar: () => null,
  BarChart: () => null,
  CartesianGrid: () => null,
  Cell: () => null,
  Line: () => null,
  LineChart: () => null,
  Pie: () => null,
  PieChart: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.data = {
    sales: [
      {
        id: "s",
        number: "INV-1",
        total: 100,
        at: "2026-11-29T10:00:00Z",
        userId: "actor",
        customerId: null,
        method: "cash",
        status: "completed",
        shiftId: null,
        items: [],
      },
    ],
    payments: [],
    salesAllowed: true,
    team: true,
    profitAllowed: true,
    prescriptions: { pending: 0, dispensed: 0 },
    deliveries: [],
  };
});
afterEach(cleanup);
function mount(ws: Partial<Workspace> = {}) {
  const base = {
    id: "business",
    business_type: "pharmacy",
    role: "owner",
    status: "active",
    assigned_branch_ids: ["b"],
    ...ws,
  } as Workspace;
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DailyWorkspaceDashboard
        ws={base}
        userId="actor"
        onNavigate={vi.fn()}
        allowedTabs={["inventory", "shifts", "pos", "rx", "orders", "deliveries"]}
      />
    </QueryClientProvider>,
  );
}
it("starts with one business day and changing the reporting date changes both query boundaries", async () => {
  mount();
  await screen.findByRole("heading", { name: "Sales by User" }, { timeout: 5000 });
  expect(mocks.load).toHaveBeenCalledWith(
    expect.anything(),
    "actor",
    "b",
    ["b"],
    expect.objectContaining({
      day: "2026-11-29",
      start: "2026-11-29T03:00:00.000Z",
      end: "2026-11-30T03:00:00.000Z",
    }),
  );
  fireEvent.change(screen.getByLabelText("Reporting day"), { target: { value: "2026-11-28" } });
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.anything(),
      "actor",
      "b",
      ["b"],
      expect.objectContaining({
        day: "2026-11-28",
        start: "2026-11-28T03:00:00.000Z",
        end: "2026-11-29T03:00:00.000Z",
      }),
    ),
  );
});
it("cashiers never see recorded sales even if stale data is supplied", async () => {
  mocks.data!.team = false;
  mount({
    role: "cashier",
    access: {
      permissions: ["sales.history", "prices.selling"],
      branch_permissions: {},
      organization_access: false,
      profile_name: "Cashier",
      revision: "1",
    },
  });
  await screen.findByTestId("daily-workspace-dashboard");
  expect(screen.queryByRole("heading", { name: "My Sales" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Sales by User" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Top Products by Profit" })).toBeNull();
});
it("inventory staff see current stock cards without financial dashboard panels", async () => {
  mocks.data!.sales = [];
  mocks.data!.salesAllowed = false;
  mocks.data!.team = false;
  mount({
    role: "inventory_manager",
    access: {
      permissions: ["inventory.view"],
      branch_permissions: {},
      organization_access: false,
      profile_name: "Stock team",
      revision: "2",
    },
  });
  await screen.findByRole("heading", { name: "Out of Stock Products" });
  expect(screen.getByRole("heading", { name: "Out of stock now" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Sales Trends" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Recent Payments" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Open POS" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Prescriptions" })).toBeNull();
});
it("formats supplier order averages as currency rather than overflowing the metric card", async () => {
  const original = mocks.data!.sales[0]!;
  mocks.data!.sales = [30, 30, 40].map((total, i) => ({ ...original, id: `order-${i}`, total }));
  mount({ business_type: "supplier" });
  await screen.findByRole("heading", { name: "Average transaction" });
  expect(screen.getByText("TZS 33.33")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Supplier Business Insights" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Sales by Channel" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Sales Trends" })).toBeInTheDocument();
});
it("uses the same supplier overview charts for authorized staff with their own records only", async () => {
  mocks.data!.team = false;
  mocks.data!.profitAllowed = false;
  mount({
    business_type: "supplier",
    role: "manager",
    access: {
      permissions: ["sales.history", "prices.selling"],
      branch_permissions: {},
      organization_access: false,
      profile_name: "Sales staff",
      revision: "staff",
    },
  });
  await screen.findByRole("heading", { name: "Supplier Business Insights" });
  await screen.findByRole("heading", { name: "Sales Trends" });
  expect(screen.getByRole("heading", { name: "My Sales" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Sales by Channel" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Top Products by Profit" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Sales by Staff" })).toBeNull();
});

it("renders recorded-cost profit results instead of a permanent unavailable placeholder", async () => {
  mocks.data!.sales[0]!.items = [
    { productId: "p", name: "Recorded product", amount: 100, quantity: 2, unitCost: 10 },
  ];
  mount();
  await screen.findByRole("heading", { name: "Top Products by Profit" });
  expect(screen.queryByText(/Reliable cost-at-sale snapshots are not recorded/)).toBeNull();
  expect(screen.getByText(/Gross profit after invoice discounts/)).toBeInTheDocument();
});
it("hides profit when the server denies buying-price access even for a browser owner role", async () => {
  mocks.data!.profitAllowed = false;
  mount();
  await screen.findByTestId("daily-workspace-dashboard");
  expect(screen.queryByRole("heading", { name: "Top Products by Profit" })).toBeNull();
});
