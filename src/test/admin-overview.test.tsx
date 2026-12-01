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
  expect(
    within(screen.getByText("OCR Documents").parentElement!).getByText("13"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Not tracked")).not.toBeInTheDocument();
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
