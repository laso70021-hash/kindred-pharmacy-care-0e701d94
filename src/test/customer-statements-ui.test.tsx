import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CustomerStatementsTab } from "@/components/workspace/CustomerStatementsTab";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({ statement: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/lib/pharmacy-service", () => ({
  SupplierSalesService: {
    customers: async () => [
      { id: "customer", full_name: "Customer Pharmacy", phone: "123", connected_pharmacy_id: null },
    ],
    statement: api.statement,
  },
  BusinessHoursService: {
    load: async () => ({ configuration: { timezone: "Africa/Dar_es_Salaam" } }),
  },
}));
const ws = {
  id: "supplier",
  name: "Supplier business",
  role: "owner",
  business_type: "supplier",
  status: "active",
} as Workspace;
const data = {
  customer: {
    id: "customer",
    name: "Customer Pharmacy",
    phone: "123",
    email: null,
    address: "Tanga",
  },
  issuer: { name: "Supplier business", address: null, city: "Tanga", phone: "456" },
  opening: 100,
  debits: 200,
  credits: 50,
  closing: 250,
  generated_at: "2026-12-09T10:00:00Z",
  entries: [
    {
      id: "invoice",
      order_id: "original-order",
      at: "2026-12-09T10:00:00Z",
      kind: "Invoice",
      reference: "INV-1",
      order_number: "SO-1",
      debit: 200,
      credit: 0,
      balance: 300,
    },
    {
      id: "payment",
      order_id: "original-order",
      at: "2026-12-09T10:01:00Z",
      kind: "Payment",
      reference: "REF-1",
      order_number: "SO-1",
      debit: 0,
      credit: 50,
      balance: 250,
    },
  ],
};
beforeEach(() => {
  api.statement.mockResolvedValue(data);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount() {
  const open = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <CustomerStatementsTab ws={ws} initialCustomerId="customer" onViewOrder={open} />
    </QueryClientProvider>,
  );
  return open;
}
it("loads the saved customer statement, follows its original order and filters inclusive dates", async () => {
  const open = mount();
  expect(await screen.findByText("INV-1")).toBeVisible();
  expect(screen.getByText("Closing balance")).toBeVisible();
  fireEvent.click(screen.getAllByRole("button", { name: "SO-1" })[0]!);
  expect(open).toHaveBeenCalledWith("original-order");
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-09" } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-09" } });
  await waitFor(() =>
    expect(api.statement).toHaveBeenLastCalledWith(
      "supplier",
      "customer",
      "2026-12-08T21:00:00Z",
      "2026-12-09T21:00:00Z",
    ),
  );
});
it("shows denied statements as an error instead of fabricating financial balances", async () => {
  api.statement.mockRejectedValue(new Error("Financial reconciliation access required"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Financial reconciliation access required",
  );
  expect(screen.queryByText("Closing balance")).toBeNull();
});
it("prints every transaction across pages and removes temporary print styles", async () => {
  api.statement.mockResolvedValue({
    ...data,
    entries: Array.from({ length: 30 }, (_, index) => ({
      ...data.entries[0],
      id: `invoice-${index}`,
      reference: `PRINT-${index}`,
    })),
  });
  mount();
  await screen.findByText("PRINT-0");
  const lastRow = screen.getByText("PRINT-29").closest("tr")!;
  expect(lastRow).toHaveClass("hidden", "print:table-row");
  const print = vi.spyOn(window, "print").mockImplementation(() => {
    expect(document.head.querySelector("style")?.textContent).toContain("@media print");
    expect(screen.getByText("PRINT-29")).toBeInTheDocument();
  });
  const before = document.head.querySelectorAll("style").length;
  fireEvent.click(screen.getByRole("button", { name: "Print statement" }));
  expect(print).toHaveBeenCalledOnce();
  expect(document.head.querySelectorAll("style")).toHaveLength(before);
  print.mockRestore();
});
