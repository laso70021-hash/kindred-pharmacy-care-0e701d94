import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { FinancialReports } from "@/components/workspace/FinancialReports";
import { InventoryBranchSelect } from "@/components/workspace/InventoryBranchSelect";
import { comparativeReport } from "@/lib/report-comparison";
import { financialDashboard } from "@/lib/financial-dashboard";
import { salesSource, salesRecord, salesItem } from "./fixtures/product-sales";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({
  ProductSalesService: { load: (...args: unknown[]) => mocks.load(...args) },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    ready: true,
    branch: "b",
    branches: [{ id: "b", name: "Main" }],
    allowAll: false,
    setBranch: vi.fn(),
    key: (...args: unknown[]) => ["finance", ...args],
  }),
}));
vi.mock("recharts", () => {
  const Chart = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Chart,
    LineChart: Chart,
    PieChart: Chart,
    BarChart: Chart,
    Line: () => null,
    Pie: () => null,
    Bar: () => null,
    Cell: () => null,
    CartesianGrid: () => null,
    ReferenceLine: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
  };
});
const ws = { id: "tenant", name: "Business" } as Workspace;
beforeEach(() => {
  mocks.load.mockReset();
  window.location.hash = "#sales-reports/profit-loss";
  mocks.load.mockResolvedValue({ ...financialDashboard(salesSource(), "daily"), canExport: true });
});
afterEach(() => {
  cleanup();
  window.location.hash = "";
});
function show() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <FinancialReports ws={ws} />
    </QueryClientProvider>,
  );
}
it("lists every report on Reports Overview with actual tenant navigation paths", () => {
  window.location.hash = "#sales-reports";
  show();
  expect(screen.getByRole("link", { name: /Main Report Dashboard/ }).getAttribute("href")).toBe(
    "/pharmacy?id=tenant#sales-reports/overview",
  );
  expect(screen.getByRole("link", { name: /Sales Trend/ })).toBeTruthy();
  expect(screen.getByRole("link", { name: /Profit per Product/ })).toBeTruthy();
});
it("loads annual dates and sends product searches to the server", async () => {
  show();
  await screen.findByText("TZS 180");
  fireEvent.click(screen.getByRole("button", { name: "Annual" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Report product search" }), {
    target: { value: "Alpha" },
  });
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "annual", search: "Alpha" }),
    ),
  );
});
it("offers Top 5, 10, 20 and All and includes the chosen limit in the server request", async () => {
  show();
  const select = screen.getByRole("combobox", { name: "Top products" });
  expect([...select.querySelectorAll("option")].map((option) => option.value)).toEqual([
    "5",
    "10",
    "20",
    "all",
  ]);
  fireEvent.change(select, { target: { value: "5" } });
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(expect.objectContaining({ top: 5 })),
  );
  fireEvent.change(select, { target: { value: "all" } });
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(expect.objectContaining({ top: null })),
  );
});
it("shows unavailable historical costs and expenses explicitly", async () => {
  mocks.load.mockResolvedValue({
    ...financialDashboard(
      salesSource([salesRecord({ items: [salesItem({ unit_cost: null })] })]),
      "daily",
    ),
    canExport: false,
  });
  show();
  expect(await screen.findByText(/Gross profit is incomplete/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
});
it("hides branch controls for one branch and allows switching with multiple branches", () => {
  const changed = vi.fn();
  const view = render(
    <InventoryBranchSelect
      branches={[{ id: "one", name: "Main" }]}
      value="one"
      onChange={changed}
      allowAll={false}
    />,
  );
  expect(screen.queryByRole("combobox")).toBeNull();
  view.rerender(
    <InventoryBranchSelect
      branches={[
        { id: "one", name: "Main" },
        { id: "two", name: "Second" },
      ]}
      value="one"
      onChange={changed}
      allowAll
    />,
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Branch" }), { target: { value: "two" } });
  expect(changed).toHaveBeenCalledWith("two");
});

it("groups employee shifts and applies product, branch and time selections to server queries", async () => {
  const current = salesSource();
  const report = comparativeReport(current, salesSource([]), {
    date: "2026-12-02",
    period: "daily",
  });
  mocks.load.mockResolvedValue({ ...report.current, insights: report.insights, canExport: true });
  show();
  const employees = await screen.findByRole("combobox", { name: "Report employee" });
  await waitFor(() => expect(employees.querySelectorAll("option")).toHaveLength(2));
  fireEvent.click(await screen.findByRole("button", { name: "Test medicine" }));
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedProductIds: ["product"], compare: true }),
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: /Test branch: TZS/ }));
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedBranchId: current.scope.branch_id,
        selectedProductIds: ["product"],
      }),
    ),
  );
  fireEvent.change(await screen.findByRole("combobox", { name: "Chart time selection" }), {
    target: { value: "12:00" },
  });
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedBucket: "12:00" }),
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Clear selections" }));
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedProductIds: [],
        selectedBranchId: null,
        selectedBucket: null,
      }),
    ),
  );
});
