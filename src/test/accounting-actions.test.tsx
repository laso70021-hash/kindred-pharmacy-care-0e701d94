import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ExpensesTab } from "@/components/workspace/ExpensesTab";
import { VendorPayablesTab } from "@/components/workspace/VendorPayablesTab";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({
  capture: vi.fn(),
  updateExpense: vi.fn(),
  getExpenses: vi.fn(),
  vendorPayables: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ WorkspaceService: api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({ operations: [], capture: api.capture }),
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    ready: true,
    branch: "branch",
    branches: [{ id: "branch", name: "Main" }],
    key: (...args: string[]) => args,
    setBranch: vi.fn(),
  }),
}));
const ws = { id: "org", role: "owner", business_type: "supplier", status: "active" } as Workspace;
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
afterEach(() => {
  cleanup();
  client.clear();
  vi.clearAllMocks();
});
it("groups vendor actions with branch and search and opens registration", async () => {
  api.vendorPayables.mockResolvedValue({ invoices: [], platform: [], sources: [], vendors: [] });
  render(
    <QueryClientProvider client={client}>
      <VendorPayablesTab ws={ws} onOpenOrder={vi.fn()} />
    </QueryClientProvider>,
  );
  const row = within(screen.getByRole("searchbox").parentElement!);
  expect(row.getByLabelText("Branch")).toHaveValue("branch");
  expect(row.getByRole("button", { name: "Export" })).toBeDisabled();
  const register = row.getByRole("button", { name: "Register vendor bill" });
  await waitFor(() => expect(register).toBeEnabled());
  fireEvent.click(register);
  expect(screen.getByRole("dialog", { name: "Register vendor bill" })).toBeVisible();
});
it("requires a payment method, captures it offline and loads it on edit", async () => {
  api.getExpenses.mockResolvedValue([
    {
      id: "existing",
      category: "Rent",
      payment_method: "mobile",
      amount: 100,
      expense_date: "2026-12-12",
      description: "Rent",
      created_at: "2026-12-12",
    },
  ]);
  render(
    <QueryClientProvider client={client}>
      <ExpensesTab ws={ws} userId="actor" range={null} />
    </QueryClientProvider>,
  );
  await screen.findByText("MOBILE");
  fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
  const dialog = within(screen.getByRole("dialog"));
  const method = dialog.getByRole("combobox", { name: "Pay Method" });
  expect(method).toBeRequired();
  expect(
    within(method)
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual(["Select method", "CASH", "MOBILE", "BANK", "CHEQUE", "OTHERS"]);
  fireEvent.change(dialog.getByRole("spinbutton"), { target: { value: "200" } });
  fireEvent.change(dialog.getByRole("combobox", { name: "Category" }), {
    target: { value: "Transport" },
  });
  fireEvent.click(dialog.getByText("Save"));
  expect(api.capture).not.toHaveBeenCalled();
  fireEvent.change(method, { target: { value: "cheque" } });
  fireEvent.click(dialog.getByText("Save"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.capture).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "expense",
      payload: expect.objectContaining({
        payment_method: "cheque",
        amount: 200,
        category: "Transport",
      }),
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  const edit = screen.getByRole("combobox", { name: "Pay Method" });
  expect(edit).toHaveValue("mobile");
  fireEvent.change(edit, { target: { value: "bank" } });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() =>
    expect(api.updateExpense).toHaveBeenCalledWith(
      "org",
      "existing",
      expect.objectContaining({ payment_method: "bank" }),
    ),
  );
});
