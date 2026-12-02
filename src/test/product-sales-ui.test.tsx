import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import type { ProductSalesData } from "@/lib/product-sales";
const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ ProductSalesService: { load: mocks.load } }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: (ws: Workspace) => ({
    ready: true,
    branch: "branch",
    branches: [{ id: "branch", name: "Assigned branch" }],
    allowAll: false,
    setBranch: vi.fn(),
    key: (kind: string, branch: string) => [ws.id, kind, "actor", "permission-revision", branch],
  }),
}));
import { SalesTab } from "@/components/workspace/SalesTab";
const ws = { id: "business", role: "owner", business_type: "pharmacy" } as Workspace;
const data = (): ProductSalesData => ({
  rows: Array.from({ length: 30 }, (_, index) => ({
    id: String(index + 1),
    name: "Test product " + String(index + 1).padStart(2, "0"),
    units: index + 1,
    sales: (index + 1) * 100,
    cost: (index + 1) * 60,
    profit: (index + 1) * 40,
  })),
  canViewProfit: true,
  canExport: true,
  timezone: "Africa/Dar_es_Salaam",
  asOf: "2026-12-02T12:00:00Z",
  partialRefundsRecorded: false,
  shifts: [],
});
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <SalesTab ws={ws} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  mocks.load.mockReset();
  mocks.load.mockResolvedValue(data());
});
afterEach(cleanup);

it("shows totals for every matching product before Load more reveals the remaining rows", async () => {
  mount();
  await screen.findByText("Test product 01");
  expect(screen.queryByText("Test product 30")).toBeNull();
  const totals = within(screen.getByRole("row", { name: /Totals 465 46,500/ }));
  expect(totals.getByText("27,900")).toBeTruthy();
  expect(totals.getByText("18,600")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  expect(screen.getByText("Test product 16")).toBeTruthy();
  expect(screen.getByRole("row", { name: /Totals 465 46,500/ })).toBeTruthy();
  while (screen.queryByRole("button", { name: "Load more" })) {
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
  }
  expect(screen.getByText("Test product 30")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
});

it("uses the same product search for visible rows and complete totals", async () => {
  mount();
  await screen.findByText("Test product 01");
  fireEvent.change(screen.getByRole("textbox", { name: "Search products" }), {
    target: { value: "product 30" },
  });
  expect(screen.queryByText("Test product 01")).toBeNull();
  expect(screen.getByText("Test product 30")).toBeTruthy();
  expect(screen.getByRole("row", { name: /Totals 30 3,000 1,800 1,200/ })).toBeTruthy();
});

it("passes date and period choices to the scoped service", async () => {
  mount();
  await screen.findByText("Test product 01");
  fireEvent.change(screen.getByLabelText("Sales date"), { target: { value: "2026-12-02" } });
  fireEvent.click(screen.getByRole("button", { name: "Weekly" }));
  await waitFor(() =>
    expect(mocks.load).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pharmacyId: ws.id,
        branchId: "branch",
        date: "2026-12-02",
        period: "weekly",
        shiftId: null,
      }),
    ),
  );
});

it("keeps missing costs explicit and never presents an incomplete margin as zero", async () => {
  const value = data();
  value.rows = [{ ...value.rows[0]!, cost: null, profit: null }];
  mocks.load.mockResolvedValue(value);
  mount();
  await screen.findByText("Test product 01");
  expect(screen.getByText(/Historical cost unavailable for 1 product/)).toBeTruthy();
  expect(screen.getByRole("row", { name: /Totals 1 100 Incomplete Incomplete/ })).toBeTruthy();
});

it("hides cost columns and financial totals when the server denies profit access", async () => {
  const value = data();
  value.canViewProfit = false;
  mocks.load.mockResolvedValue(value);
  mount();
  await screen.findByText("Test product 01");
  expect(screen.getByRole("row", { name: /Totals 465 46,500 Restricted Restricted/ })).toBeTruthy();
  expect(screen.queryByText("27,900")).toBeNull();
  expect(screen.queryByText("18,600")).toBeNull();
});

it("shows request errors without misleading zero totals or permitting CSV export", async () => {
  mocks.load.mockRejectedValue(new Error("Sales access denied"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Sales access denied");
  expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  expect(screen.queryByText("TZS 0")).toBeNull();
});

it("leaves the recorded table available when CSV export is not permitted", async () => {
  const value = data();
  value.canExport = false;
  mocks.load.mockResolvedValue(value);
  mount();
  await screen.findByText("Test product 01");
  expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
});
