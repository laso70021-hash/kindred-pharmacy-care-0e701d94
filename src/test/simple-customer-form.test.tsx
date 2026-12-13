import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import type { SupplierCustomer } from "@/lib/supplier-sales";

const mock = vi.hoisted(() => ({
  save: vi.fn(async () => "customer-id"),
  directory: vi.fn(async () => []),
  finance: true,
}));
vi.mock("@/lib/pharmacy-service", () => ({
  SupplierSalesService: { saveCustomer: mock.save },
  WholesaleService: { customers: mock.directory },
}));
vi.mock("@/lib/access", () => ({ hasPermission: () => mock.finance }));
vi.mock("@/components/workspace/SupplierSalesTracking", () => ({
  SupplierSalesTracking: () => null,
}));
import { SupplierCustomerForm } from "@/components/workspace/SupplierCustomersTab";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mock.finance = true;
});
function setup(customer: SupplierCustomer | null = null) {
  const saved = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SupplierCustomerForm
        ws={{ id: "supplier" } as Workspace}
        customer={customer}
        onClose={() => {}}
        onSaved={saved}
      />
    </QueryClientProvider>,
  );
  return saved;
}
it("saves a basic external customer without waiting for the business directory", async () => {
  mock.directory.mockRejectedValueOnce(new Error("Directory unavailable"));
  const saved = setup();
  expect(mock.directory).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Business connection")).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: /^Name/ }), {
    target: { value: "Sample customer" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: /^Phone/ }), {
    target: { value: "0712345678" },
  });
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  await screen.findByText("Directory unavailable");
  expect(screen.getByRole("button", { name: "Save customer" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Save customer" }));
  await waitFor(() => expect(saved).toHaveBeenCalledWith("customer-id"));
  expect(mock.save).toHaveBeenCalledWith(
    "supplier",
    null,
    expect.objectContaining({
      name: "Sample customer",
      phone: "0712345678",
      connected_id: "",
      receiving_branch_id: "",
      credit_limit: 0,
      grace_days: 21,
      active: true,
    }),
  );
});
it("preserves hidden connection and trading terms when editing only basic details", async () => {
  mock.finance = false;
  const customer = {
    id: "existing",
    full_name: "Existing customer",
    phone: "0712345678",
    email: "",
    address: "",
    tin: "",
    business_kind: "clinic",
    connected_pharmacy_id: "buyer",
    receiving_branch_id: "branch",
    price_category: "retail",
    credit_limit: 95000,
    grace_days: 45,
    is_active: false,
  } as SupplierCustomer;
  setup(customer);
  expect(screen.getByRole("spinbutton", { name: "Credit limit (TZS)" })).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Address" }), {
    target: { value: "New address" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save customer" }));
  await waitFor(() =>
    expect(mock.save).toHaveBeenCalledWith(
      "supplier",
      "existing",
      expect.objectContaining({
        address: "New address",
        kind: "clinic",
        connected_id: "buyer",
        receiving_branch_id: "branch",
        price_category: "retail",
        credit_limit: 95000,
        grace_days: 45,
        active: false,
      }),
    ),
  );
  expect(mock.directory).not.toHaveBeenCalled();
});
