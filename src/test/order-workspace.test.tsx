import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Workspace } from "@/lib/pharmacy-types";
import { OrderWorkspace } from "@/components/workspace/OrderWorkspace";
const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  catalog: vi.fn(),
  orders: vi.fn(),
  download: vi.fn(),
  submitted: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: { requestCatalogue: mocks.catalog, orders: mocks.orders, submitCart: mocks.submit },
}));
vi.mock("@/lib/inventory-download", () => ({
  downloadExcel: mocks.download,
  orderSheet: () => [["Draft"]],
}));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    ready: true,
    branches: [{ id: "branch", name: "Receiving branch" }],
    branch: "branch",
    setBranch: vi.fn(),
    products: [
      {
        id: "own",
        name: "Medicine",
        stock: 0,
        min_stock_level: 5,
        is_active: true,
        strength: "500 mg",
        dosage_form: "Capsule",
      },
    ],
    key: (...parts: unknown[]) => ["tenant", "actor", ...parts],
    isLoading: false,
    error: null,
  }),
}));
vi.mock("@/components/workspace/PosWorkstation", () => ({
  PosWorkstation: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/common/ProductImage", () => ({ ProductImage: () => null }));
const ws = {
  id: "buyer",
  role: "owner",
  status: "active",
  business_type: "pharmacy",
  name: "Buyer",
} as Workspace;
const order = {
  id: "existing",
  supplier_id: "supplier",
  branch_id: "branch",
  status: "quote_requested",
  revision: 7,
  order_number: "QR-1",
  total_amount: 100,
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.catalog.mockResolvedValue([
    {
      product_id: "product",
      supplier_id: "supplier",
      supplier_name: "Supplier",
      name: "Medicine",
      generic_name: "Medicine",
      strength: "500 mg",
      dosage_form: "Capsule",
      unit_price: 10,
      stock: 0,
    },
  ]);
  mocks.orders.mockResolvedValue([order]);
  mocks.submit.mockResolvedValue("saved");
});
afterEach(cleanup);
function show() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OrderWorkspace
        ws={ws}
        initialOrder={null}
        onClose={() => {}}
        onSubmitted={mocks.submitted}
      />
    </QueryClientProvider>,
  );
}
it("builds an order from stock suggestions, downloads it and explicitly confirms submission to an existing order", async () => {
  show();
  await screen.findByRole("option", { name: "Supplier" });
  fireEvent.change(screen.getByRole("combobox", { name: "Order supplier" }), {
    target: { value: "supplier" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add 5" }));
  expect(screen.getByRole("spinbutton", { name: "Quantity for Medicine" })).toHaveValue(5);
  fireEvent.click(screen.getByRole("button", { name: /Download order/ }));
  await waitFor(() => expect(mocks.download).toHaveBeenCalled());
  expect(mocks.submit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("combobox", { name: "Order destination" }), {
    target: { value: "existing" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Review & submit" }));
  expect(mocks.submit).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Add to shared order" }));
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        target: "existing",
        revision: 7,
        buyer: "buyer",
        branch: "branch",
        items: [{ product_id: "product", quantity: 5, unit_price: 10 }],
      }),
    ),
  );
  await waitFor(() => expect(mocks.submitted).toHaveBeenCalledOnce());
});
it("keeps an uncertain failed submission retry on the same idempotency key", async () => {
  mocks.submit.mockRejectedValueOnce(new Error("Connection lost")).mockResolvedValueOnce("saved");
  show();
  await screen.findByRole("option", { name: "Supplier" });
  fireEvent.change(screen.getByRole("combobox", { name: "Order supplier" }), {
    target: { value: "supplier" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Add 5" }));
  fireEvent.click(screen.getByRole("button", { name: "Review & submit" }));
  fireEvent.click(await screen.findByRole("button", { name: "Submit order" }));
  await waitFor(() => expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Connection lost"));
  fireEvent.click(screen.getByRole("button", { name: "Submit order" }));
  await waitFor(() => expect(mocks.submitted).toHaveBeenCalledOnce());
  expect(mocks.submit.mock.calls[0]?.[0].key).toBe(mocks.submit.mock.calls[1]?.[0].key);
});
