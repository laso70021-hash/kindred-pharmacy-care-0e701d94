import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SupplierOperationsTab } from "@/components/workspace/SupplierOperationsTab";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({
  riders: vi.fn(),
  orders: vi.fn(),
  qualityBatches: vi.fn(),
  metrics: vi.fn(),
  dispatchExternal: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock("@/lib/supplier-operations-service", () => ({ SupplierOperationsService: api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    ready: true,
    isLoading: false,
    branch: "warehouse",
    branches: [{ id: "warehouse", code: "HQ", name: "Main warehouse" }],
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  vi.clearAllMocks();
  api.riders.mockResolvedValue([]);
  api.orders.mockResolvedValue([]);
  api.qualityBatches.mockResolvedValue([]);
  api.metrics.mockResolvedValue([]);
  api.dispatchExternal.mockResolvedValue("shipment");
});
afterEach(cleanup);
function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SupplierOperationsTab
        ws={
          {
            id: "supplier",
            role: "owner",
            business_type: "supplier",
            status: "active",
          } as Workspace
        }
        initialDispatchOrder="order"
      />
    </QueryClientProvider>,
  );
}
it.each([
  ["external_driver", "Driver name"],
  ["transport_company", "Transport company name"],
])("saves %s without requiring a staff account", async (kind, label) => {
  mount();
  fireEvent.change(screen.getByLabelText("Pickup warehouse"), { target: { value: "warehouse" } });
  fireEvent.change(screen.getByLabelText("Assigned driver"), { target: { value: kind } });
  const submit = screen.getByRole("button", { name: "Confirm shipment assignment" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText(label!), { target: { value: "Test Carrier" } });
  fireEvent.change(screen.getByLabelText("Contact phone (optional)"), {
    target: { value: "0000000000" },
  });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.dispatchExternal).toHaveBeenCalledWith(
      "order",
      "warehouse",
      kind,
      "Test Carrier",
      "0000000000",
      "",
      1,
      "",
    ),
  );
  expect(api.dispatch).not.toHaveBeenCalled();
});
it("keeps the existing staff-driver selection and requires an assigned staff member", () => {
  mount();
  expect(screen.getByLabelText("Assigned driver")).toHaveValue("staff");
  expect(screen.getByLabelText("Staff driver")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirm shipment assignment" })).toBeDisabled();
  expect(api.dispatchExternal).not.toHaveBeenCalled();
});
