import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AdminOverview } from "@/components/dashboard/AdminOverview";
import { overviewFixture } from "./fixtures/admin-overview";
const service = vi.hoisted(() => ({
  getAdminProductSales: vi.fn(async () => [
    {
      id: "line",
      productId: "p",
      name: "Demo medicine",
      amount: 15000,
      createdAt: "2026-11-10T12:00:00Z",
    },
  ]),
  getAdminRecordedHealth: vi.fn(async () => []),
  getAdminOverviewRecords: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ PharmacyService: service }));
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: ({ data }: { data: unknown }) => (
    <output data-testid="trend-data">{JSON.stringify(data)}</output>
  ),
  Area: () => null,
  CartesianGrid: () => null,
  Cell: () => null,
  Pie: () => null,
  PieChart: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("renders the reference panels and routes subscription ledger and navigation actions without a sidebar", async () => {
  const props = overviewFixture();
  props.onNavigate = vi.fn();
  props.onToggleFeature = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdminOverview {...props} />
    </QueryClientProvider>,
  );
  for (const name of [
    "Platform Sales Trend",
    "Businesses by Plan",
    "System Health",
    "Recent Registrations",
    "Recent System Activity",
    "Top Businesses by Sales",
    "Top Products",
    "Plan Distribution",
    "AI Recommendations",
    "AI Assistant",
  ])
    expect(screen.getByRole("heading", { name })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Confirmed subscription ledger/ }));
  expect(props.onNavigate).toHaveBeenCalledWith("subscriptions");
  fireEvent.click(screen.getByRole("switch", { name: "Sales Insights" }));
  expect(props.onToggleFeature).toHaveBeenCalledWith("feature-3", true);
  expect(await screen.findByText("Demo medicine")).toBeTruthy();
  expect(screen.queryByRole("navigation")).toBeNull();
});
it("switches the chart to actual subscription ledger dates rather than assuming a sales commission", () => {
  const props = overviewFixture();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdminOverview {...props} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Revenue" }));
  expect(JSON.parse(screen.getByTestId("trend-data").textContent ?? "[]")).toEqual([
    { date: "14 Nov", revenue: 990000 },
  ]);
  expect(screen.getByText("Confirmed subscription ledger · confirmation date")).toBeTruthy();
});

it("loads platform totals from the guarded summary even when raw record lists are empty", async () => {
  const props = overviewFixture();
  props.userId = "admin-1";
  props.sales = [];
  props.stockAlerts = 0;
  props.pharmacies = [];props.users = [];
  props.dateRange = { preset: "all", from: null, to: null };
  service.getAdminOverviewRecords.mockResolvedValue({
    pharmacyCount:3,pharmaciesInPeriod:3,userCount:16,usersInPeriod:16,planBusinesses:[{plan:"Starter",status:"active",trial_ends_at:null,subscription_ends_at:null}],
    salesAll: 2480140,
    salesPeriod: 2480140,
    ordersAll: 873,
    stockAlerts: 1834,
    ocr: 27,
    daily: [{ day: "2026-12-05", sales: 10000, orders: 5 }],
    businesses: [{ id: "b", name: "Recorded business", amount: 10000 }],
    products: [{ id: "p", name: "Recorded product", amount: 10000 }],
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AdminOverview {...props} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("2,480,140")).toBeTruthy();
  expect(screen.getByText("873")).toBeTruthy();
  expect(within(screen.getByRole("heading",{name:"Total Pharmacies"}).closest("section")!).getByText("3")).toBeTruthy();
  expect(within(screen.getByRole("heading",{name:"Total Users"}).closest("section")!).getByText("16")).toBeTruthy();
  expect(screen.getByText("Documents analysed")).toBeTruthy();
  expect(screen.getByText("27")).toBeTruthy();
  expect(screen.getByText("1,834")).toBeTruthy();
  expect(await screen.findByText("Recorded product")).toBeTruthy();
  expect(service.getAdminProductSales).not.toHaveBeenCalled();
  expect(service.getAdminOverviewRecords).toHaveBeenCalledWith({
    preset: "all",
    from: null,
    to: null,
  });
});
it("shows unavailable instead of a false zero when the summary query fails", async () => {
  const props = overviewFixture();
  props.userId = "admin-1";
  props.sales = [];
  props.stockAlerts = 0;
  service.getAdminOverviewRecords.mockRejectedValue(new Error("Reporting unavailable"));
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}
    >
      <AdminOverview {...props} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Sales reporting unavailable.")).toBeTruthy();
  expect(screen.getAllByText("Unavailable").length).toBeGreaterThanOrEqual(3);
});

it("shows loading rather than zero before population counts arrive",()=>{
 const props=overviewFixture();props.userId='waiting-admin';props.pharmacies=[];props.users=[];
 service.getAdminOverviewRecords.mockImplementationOnce(()=>new Promise(()=>{}));
 render(<QueryClientProvider client={new QueryClient()}><AdminOverview {...props}/></QueryClientProvider>);
 for(const name of ['Total Pharmacies','Total Users']){
  const card=within(screen.getByRole('heading',{name}).closest('section')!);
  expect(card.getByText('Loading…')).toBeTruthy();expect(card.queryByText('0')).toBeNull();expect(card.queryByText('+0 in period')).toBeNull();
 }
});
