import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PurchaseEntryForm } from "@/components/workspace/PurchaseEntryForm";
import { SupplierPurchasingTab } from "@/components/workspace/SupplierPurchasingTab";
import {
  localPurchaseDay,
  purchaseTotals,
  purchaseBatchExpiry,
  type PurchasingSnapshot,
  type VendorOrder,
} from "@/lib/supplier-purchasing";
import type { Workspace } from "@/lib/pharmacy-types";
const service = vi.hoisted(() => ({
  snapshot: vi.fn(),
  action: vi.fn(),
  guard: vi.fn(),
  info: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  SupplierPurchasingService: service,
  WorkspaceService: { getBatches: vi.fn(async () => []) },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "warehouse",
    ready: true,
    key: (s: string) => [s, "user", "supplier", "warehouse"],
    registerBranchGuard: service.guard,
  }),
}));
vi.mock("@/lib/offline-sync", () => ({
  isNetworkFailure: (e: Error) => /network/i.test(e.message),
}));
vi.mock("@/components/workspace/ProcurementTab", () => ({
  ProcurementTab: () => <div>Shared procurement workflow</div>,
}));
vi.mock("@/components/workspace/OrdersTab", () => ({
  OrdersTab: ({ initialSide, lockSide }: { initialSide: string; lockSide: boolean }) => (
    <div>
      Linked {initialSide} orders {String(lockSide)}
    </div>
  ),
}));
vi.mock("@/components/workspace/SalesReturnsTab", () => ({
  SalesReturnsTab: ({ purchaseOnly }: { purchaseOnly: boolean }) => (
    <div>Linked purchase returns {String(purchaseOnly)}</div>
  ),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: service.info } }));
const data: PurchasingSnapshot = {
  suppliers: [{ id: "vendor", name: "Own upstream supplier", active: true }],
  products: [
    { id: "product", name: "Medicine A", sku: "MED", cost: 100, retail: 150, wholesale: 140 },
  ],
  orders: [],
  receipts: [],
  returns: [],
};
const order: VendorOrder = {
  id: "order",
  number: "PO-REAL",
  supplier_id: "vendor",
  supplier: "Own upstream supplier",
  status: "approved",
  category: "wholesale",
  tax_rate: 18,
  note: "",
  revision: 2,
  created_by: "owner",
  created_by_name: "Owner",
  created_at: "2026-12-09T10:00:00Z",
  items: [
    {
      id: "line",
      product_id: "product",
      name: "Medicine A",
      quantity: 10,
      unit_cost: 100,
      received: 4,
    },
  ],
};
const ws = {
  id: "supplier",
  business_type: "supplier",
  role: "owner",
  status: "active",
  active_branch_id: "warehouse",
} as Workspace;
const clients: QueryClient[] = [];
function show(
  page: "purchasing" | "goods-receiving" | "purchase-returns" | "purchase-approvals" = "purchasing",
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <SupplierPurchasingTab ws={ws} userId="owner" page={page} onNavigate={vi.fn()} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  service.snapshot.mockResolvedValue(structuredClone(data));
  service.action.mockResolvedValue("saved");
  service.guard.mockReturnValue(() => {});
});
afterEach(() => {
  cleanup();
  clients.forEach((c) => c.clear());
  clients.length = 0;
  vi.clearAllMocks();
});

it("adds the same catalogue product to one row and increments its quantity", () => {
  const save = vi.fn();
  render(
    <PurchaseEntryForm
      data={data}
      onSave={save}
      onCancel={vi.fn()}
      onDirty={vi.fn()}
      busy={false}
    />,
  );
  fireEvent.change(screen.getByLabelText("Supplier name"), { target: { value: "vendor" } });
  for (let i = 0; i < 2; i++) {
    fireEvent.change(screen.getByPlaceholderText("Search your product catalogue…"), {
      target: { value: "Medicine" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Medicine A/ }));
  }
  expect(screen.getAllByLabelText("Quantity product")).toHaveLength(1);
  expect(screen.getByLabelText("Quantity product")).toHaveValue(2);
  fireEvent.change(screen.getByLabelText("Quantity product"), { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  expect(save.mock.calls[0]?.[0]).toMatchObject({
    supplier_id: "vendor",
    items: [{ product_id: "product", quantity: 3, unit_cost: 100 }],
  });
});
it("receives only remaining order quantities and requires invoice/batch/expiry", () => {
  const save = vi.fn();
  render(
    <PurchaseEntryForm
      receiving
      order={order}
      data={data}
      onSave={save}
      onCancel={vi.fn()}
      onDirty={vi.fn()}
      busy={false}
    />,
  );
  expect(screen.getByRole("region", { name: "Receiving product canvas" })).toHaveTextContent(
    "Medicine A",
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit Medicine A" }));
  expect(screen.getByLabelText("Quantity product")).toHaveValue(6);
  expect(screen.getByLabelText("Quantity product")).toHaveAttribute("max", "6");
  expect(screen.getByLabelText("Buy price product")).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Supplier invoice #"), { target: { value: "INV-A" } });
  fireEvent.change(screen.getByLabelText("Batch product"), { target: { value: "B-01" } });
  fireEvent.change(screen.getByLabelText("Expiry product"), { target: { value: "2028-01-01" } });
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save.mock.calls[0]?.[0]).toMatchObject({
    order_id: "order",
    invoice: "INV-A",
    items: [{ line_id: "line", quantity: 6, batch_number: "B-01" }],
  });
});
it("opens approved orders for receiving directly from the list", async () => {
  service.snapshot.mockResolvedValue({ ...data, orders: [order] });
  show("goods-receiving");
  await screen.findByLabelText("Supplier invoice #");
  fireEvent.click(screen.getByRole("button", { name: "Order Receiving" }));
  fireEvent.click(await screen.findByRole("button", { name: "Receive" }));
  expect(await screen.findByText("Receive PO-REAL · Own upstream supplier")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit Medicine A" }));
  expect(screen.getByLabelText("Quantity product")).toHaveValue(6);
});
it("reuses the exact request after a network failure instead of creating a second order", async () => {
  service.action.mockRejectedValueOnce(new Error("Network failed")).mockResolvedValueOnce("saved");
  show();
  fireEvent.change(await screen.findByLabelText("Supplier name"), { target: { value: "vendor" } });
  fireEvent.change(screen.getByPlaceholderText("Search your product catalogue…"), {
    target: { value: "Medicine" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Medicine A/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry same action" }));
  await waitFor(() => expect(service.action).toHaveBeenCalledTimes(2));
  expect(service.action.mock.calls[1]).toEqual(service.action.mock.calls[0]);
});
it.each([
  ["goods-receiving", "Material Received", "Linked buyer orders true"],
  ["purchase-returns", "Approvals", "Linked purchase returns true"],
  ["purchasing", "Order List", "Shared procurement workflow"],
  ["purchase-approvals", "Purchase Approvals", "Shared procurement workflow"],
] as const)("uses a single supplier toolbar on %s", async (page, label, workflow) => {
  show(page);
  expect(screen.queryByRole("button", { name: "Your suppliers" })).toBeNull();
  const local = screen.getByRole("button", { name: label });
  const linked = screen.getByRole("button", { name: "Afyadawa supplier orders" });
  expect(local.nextElementSibling).toBe(linked);
  fireEvent.click(linked);
  expect(await screen.findByText(workflow)).toBeVisible();
  expect(linked).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(local);
  expect(local).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByText(workflow)).toBeNull();
  expect(screen.queryByRole("button", { name: "Manage suppliers" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
});
it("shows only purchase-side linked returns while retaining the shared order workflow", async () => {
  show("purchase-returns");
  fireEvent.click(screen.getByRole("button", { name: "Afyadawa supplier orders" }));
  expect(await screen.findByText("Linked purchase returns true")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Orders & receiving" }));
  expect(await screen.findByText("Linked buyer orders true")).toBeVisible();
});
it("does not invent suppliers or products when the business is empty", async () => {
  service.snapshot.mockResolvedValue({ ...data, suppliers: [], products: [] });
  show();
  expect(await screen.findByText(/No sample records are created/)).toBeVisible();
  expect(screen.queryByRole("option", { name: "Own upstream supplier" })).toBeNull();
  expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
});
it("calculates invoice VAT and expected margin from actual quantities", () => {
  expect(purchaseTotals([{ quantity: 3, unit_cost: 100, selling_price: 150 }], 18)).toEqual({
    subtotal: 300,
    tax: 54,
    total: 354,
    selling: 450,
    profit: 150,
  });
});
it("fills expiry from the exact selected product and batch, including references loaded later", () => {
  const save = vi.fn();
  const props = {
    receiving: true,
    data,
    onSave: save,
    onCancel: vi.fn(),
    onDirty: vi.fn(),
    busy: false,
  };
  const view = render(<PurchaseEntryForm {...props} />);
  expect(screen.queryByText("More options")).toBeNull();
  expect(screen.getAllByRole("columnheader")).toHaveLength(5);
  expect(screen.getByLabelText("Price Category")).toHaveValue("wholesale");
  fireEvent.change(screen.getByLabelText("Supplier name"), { target: { value: "vendor" } });
  fireEvent.change(screen.getByLabelText("Supplier invoice #"), {
    target: { value: "ACTUAL-INVOICE" },
  });
  fireEvent.change(screen.getByLabelText("Batch #"), { target: { value: "B-01" } });
  fireEvent.change(screen.getByPlaceholderText("Select product…"), {
    target: { value: "Medicine" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Medicine A/ }));
  view.rerender(
    <PurchaseEntryForm
      {...props}
      batches={[{ product_id: "product", batch_number: "B-01", expiry_date: "2028-01-01" }]}
    />,
  );
  expect(screen.getByRole("region", { name: "Receiving product canvas" })).toHaveTextContent(
    "2028",
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      invoice: "ACTUAL-INVOICE",
      received_date: localPurchaseDay(),
      tax_rate: 0,
      note: "",
      items: [
        expect.objectContaining({
          product_id: "product",
          quantity: 1,
          batch_number: "B-01",
          expiry_date: "2028-01-01",
          unit_cost: 100,
          selling_price: 140,
        }),
      ],
    }),
  );
});
it("does not reuse another product's expiry or guess between conflicting dates", () => {
  const batches = [
    { product_id: "one", batch_number: "B", expiry_date: "2028-01-01" },
    { product_id: "one", batch_number: "B", expiry_date: "2029-01-01" },
    { product_id: "two", batch_number: "B", expiry_date: "2030-01-01" },
  ];
  expect(purchaseBatchExpiry(batches, "one", "B")).toBe("");
  expect(purchaseBatchExpiry(batches, "two", "B")).toBe("2030-01-01");
  expect(purchaseBatchExpiry(batches, "missing", "B")).toBe("");
  expect(purchaseBatchExpiry(batches, "two", "new-batch")).toBe("");
});
it("opens the line editor for missing expiry instead of silently saving incomplete stock", () => {
  const save = vi.fn();
  render(
    <PurchaseEntryForm
      receiving
      data={data}
      onSave={save}
      onCancel={vi.fn()}
      onDirty={vi.fn()}
      busy={false}
    />,
  );
  fireEvent.change(screen.getByLabelText("Supplier name"), { target: { value: "vendor" } });
  fireEvent.change(screen.getByLabelText("Supplier invoice #"), {
    target: { value: "ACTUAL-INVOICE" },
  });
  fireEvent.change(screen.getByPlaceholderText("Select product…"), {
    target: { value: "Medicine" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Medicine A/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("dialog", { name: "Edit Medicine A" })).toBeVisible();
  expect(screen.getByLabelText("Expiry product")).toBeRequired();
  expect(save).not.toHaveBeenCalled();
});

const returnRequest = {
  id: "return",
  number: "PR-1",
  item_id: "item",
  product_name: "Medicine A",
  bought_quantity: 4,
  quantity: 1,
  credit: 100,
  refund_paid: 0,
  status: "pending",
  reason: "Wrong product",
  requested_by: "staff",
  requested_by_name: "Asha Musa",
  supplier: "Own upstream supplier",
  receipt_number: "GRN-1",
  invoice: "INV-1",
  received_date: "2026-12-09",
  created_at: "2026-12-09T10:00:00Z",
  refunds: [],
};

it.each(["approved", "rejected", "cancelled"])(
  "identifies the reviewer of a %s return without reopening it",
  async (status) => {
    service.snapshot.mockResolvedValue({
      ...data,
      returns: [{ ...returnRequest, status, reviewed_by: "owner", reviewed_by_name: "Ali Said" }],
    });
    show("purchase-returns");
    fireEvent.click(await screen.findByRole("button", { name: "Approvals" }));
    expect(await screen.findByText("Asha Musa")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Update status" })).toBeNull();
    if (status === "approved") expect(screen.getByText("Ali Said")).toBeVisible();
    else expect(screen.queryByText("Ali Said")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Ali Said");
  },
);

it("keeps an uncertain return review retry accessible inside its dialog", async () => {
  service.snapshot.mockResolvedValue({ ...data, returns: [returnRequest] });
  service.action.mockRejectedValueOnce(new Error("Network failed")).mockResolvedValueOnce("return");
  show("purchase-returns");
  fireEvent.click(await screen.findByRole("button", { name: "Approvals" }));
  fireEvent.click(await screen.findByRole("button", { name: "Update status" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Requested by Asha Musa");
  expect(service.action).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Supplier agreement / dispatch reference"), {
    target: { value: "Vendor accepted dispatch REF-1" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
  const retry = await within(dialog).findByRole("button", { name: "Retry same action" });
  fireEvent.click(retry);
  await waitFor(() => expect(service.action).toHaveBeenCalledTimes(2));
  expect(service.action.mock.calls[1]).toEqual(service.action.mock.calls[0]);
});
