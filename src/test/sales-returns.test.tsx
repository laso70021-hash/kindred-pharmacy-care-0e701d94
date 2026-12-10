import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import type { ReturnSource, SalesReturn, SalesReturnWorkspace } from "@/lib/sales-returns";
import { remainingReturnQuantity } from "@/lib/sales-returns";
const api = vi.hoisted(() => ({
  snapshot: vi.fn(),
  request: vi.fn(),
  update: vi.fn(),
  refund: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ SalesReturnsService: api }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: (ws: Workspace) => ({
    ready: true,
    branch: ws.active_branch_id,
    key: (kind: string, branch: string) => ["ws", ws.id, kind, branch],
  }),
}));
import { SalesReturnsTab } from "@/components/workspace/SalesReturnsTab";
const ws = {
  id: "supplier",
  role: "owner",
  status: "active",
  business_type: "supplier",
  active_branch_id: "warehouse",
} as Workspace;
const source: ReturnSource = {
  id: "order",
  channel: "wholesale",
  number: "WO-1",
  seller_id: "supplier",
  buyer_id: null,
  branch_id: null,
  buyer_branch: null,
  customer: "Clinic customer",
  seller_name: "Supplier",
  at: "2026-12-04T10:00:00Z",
  created_by: "Recorded staff",
  subtotal: 300,
  tax: 0,
  discount: 30,
  total: 270,
  paid: 270,
  credited: 0,
  status: "completed",
  items: [
    {
      id: "item",
      product_id: "product",
      name: "Medicine",
      quantity: 3,
      unit_price: 100,
      amount: 300,
      credited_total: 270,
      batches: [
        { id: "batch", number: "B-1", expiry: "2029-01-01", quantity: 3, branch: "warehouse" },
      ],
    },
  ],
};
const entry: SalesReturn = {
  id: "return",
  number: "RET-1",
  channel: "wholesale",
  source_id: "order",
  item_id: "item",
  source_batch: "batch",
  seller_id: "supplier",
  buyer_id: null,
  requester_business: "supplier",
  quantity: 1,
  credit: 90,
  status: "pending",
  reason: "Wrong quantity",
  created_at: "2026-12-05T10:00:00Z",
  source_at: source.at,
  source_number: source.number,
  customer: source.customer,
  seller_name: "Supplier",
  product_name: "Medicine",
  bought_quantity: 3,
  credit_number: null,
  refund_due: 0,
  refund_paid: 0,
  can_review: true,
  events: [
    {
      id: "event",
      action: "requested",
      note: "Wrong quantity",
      created_at: "2026-12-05T10:00:00Z",
    },
  ],
};
const data = (): SalesReturnWorkspace => ({
  sources: [source],
  returns: [entry],
  delivery_notes: [
    {
      id: "note",
      number: "DN-WO-1",
      source_id: "order",
      channel: "wholesale",
      customer: source.customer,
      at: source.at,
      created_by: "Recorded staff",
    },
  ],
  limit: 1000,
});
const provider = (children: React.ReactNode) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
  >
    {children}
  </QueryClientProvider>
);
beforeEach(() => {
  vi.clearAllMocks();
  api.snapshot.mockResolvedValue(data());
  api.request.mockResolvedValue("return-new");
  api.update.mockResolvedValue(undefined);
  api.refund.mockResolvedValue("payment");
});
afterEach(cleanup);
it("opens a delivery note into the original sale canvas and links back to its order", async () => {
  const order = vi.fn();
  render(provider(<SalesReturnsTab ws={ws} mode="delivery-notes" onOpenOrder={order} />));
  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  expect(await screen.findByText("Bought qty")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View original order" }));
  expect(order).toHaveBeenCalledWith("order", "supplier");
  fireEvent.click(screen.getByRole("button", { name: "‹ Back to delivery notes" }));
  expect(await screen.findByText("DN-WO-1")).toBeInTheDocument();
});
it("reuses the same immutable return request after an uncertain response", async () => {
  api.request.mockRejectedValueOnce(new Error("Connection interrupted"));
  render(
    provider(<SalesReturnsTab ws={ws} initialSource={{ channel: "wholesale", id: "order" }} />),
  );
  fireEvent.click(await screen.findByRole("button", { name: "Return" }));
  fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Incorrect quantity" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit return" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Connection interrupted");
  expect(screen.getByLabelText("Quantity")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry same request" }));
  await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2));
  expect(api.request.mock.calls[1]).toEqual(api.request.mock.calls[0]);
  expect(api.request.mock.calls[0]!.slice(2, 6)).toEqual([
    "item",
    "batch",
    2,
    "Incorrect quantity",
  ]);
});
it("shows approval history and sends the selected return identity", async () => {
  render(provider(<SalesReturnsTab ws={ws} />));
  fireEvent.click(await screen.findByRole("button", { name: /Approvals/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Open return" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Status history")).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Approve" }));
  await waitFor(() => expect(api.update).toHaveBeenCalledWith("supplier", "return", "approve", ""));
});
it("uses the selected top-bar location and clears old results while the next location loads", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const view = render(
    <QueryClientProvider client={client}>
      <SalesReturnsTab ws={ws} />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Clinic customer")).toBeInTheDocument();
  api.snapshot.mockImplementation(() => new Promise(() => {}));
  view.rerender(
    <QueryClientProvider client={client}>
      <SalesReturnsTab ws={{ ...ws, active_branch_id: "other" }} />
    </QueryClientProvider>,
  );
  expect(screen.queryByText("Clinic customer")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Loading");
  await waitFor(() => expect(api.snapshot).toHaveBeenLastCalledWith("supplier", "other"));
  expect(screen.queryByRole("combobox", { name: /Branch|Warehouse/ })).not.toBeInTheDocument();
});
it("lets the connected pharmacy request a return and open the buyer side of its original order", async () => {
  api.snapshot.mockResolvedValue({ ...data(), sources: [{ ...source, buyer_id: "buyer" }] });
  const order = vi.fn();
  render(
    provider(
      <SalesReturnsTab
        ws={{ ...ws, id: "buyer", business_type: "pharmacy" }}
        initialSource={{ channel: "wholesale", id: "order" }}
        onOpenOrder={order}
      />,
    ),
  );
  fireEvent.click(await screen.findByRole("button", { name: "View original order" }));
  expect(order).toHaveBeenCalledWith("order", "buyer");
  expect(screen.getByRole("button", { name: "Return" })).toBeEnabled();
});
it.each([
  ["Walk-in customer", null, "pos"],
  ["External hospital", null, "wholesale"],
  ["Connected pharmacy", "buyer", "wholesale"],
] as const)("lets the seller start a return for %s", async (customer, buyer, channel) => {
  api.snapshot.mockResolvedValue({
    ...data(),
    sources: [{ ...source, customer, buyer_id: buyer, channel }],
  });
  render(provider(<SalesReturnsTab ws={ws} initialSource={{ channel, id: "order" }} />));
  fireEvent.click(await screen.findByRole("button", { name: "Return" }));
  if (buyer) expect(screen.getByText(/pharmacy must confirm this request/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Reason"), {
    target: { value: "Customer returned wrong quantity" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit return" }));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      "supplier",
      expect.objectContaining({ channel, id: "order" }),
      "item",
      "batch",
      1,
      "Customer returned wrong quantity",
      expect.any(String),
    ),
  );
});
it("shows the supplier proposal to the pharmacy and confirms the existing return identity", async () => {
  api.snapshot.mockResolvedValue({
    ...data(),
    sources: [{ ...source, buyer_id: "buyer" }],
    returns: [{ ...entry, status: "awaiting_customer", buyer_id: "buyer", can_review: false }],
  });
  render(provider(<SalesReturnsTab ws={{ ...ws, id: "buyer", business_type: "pharmacy" }} />));
  fireEvent.click(await screen.findByRole("button", { name: /^Approvals/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Open return" }));
  expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm return request" }));
  await waitFor(() => expect(api.update).toHaveBeenCalledWith("buyer", "return", "accept", ""));
});
it("keeps a seller proposal awaiting pharmacy confirmation rather than allowing seller approval", async () => {
  api.snapshot.mockResolvedValue({
    ...data(),
    sources: [{ ...source, buyer_id: "buyer" }],
    returns: [{ ...entry, status: "awaiting_customer", buyer_id: "buyer" }],
  });
  render(provider(<SalesReturnsTab ws={ws} />));
  fireEvent.click(await screen.findByRole("button", { name: /^Approvals/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Open return" }));
  expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Confirm return request" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Withdraw request" })).toBeDisabled();
});
it("keeps pending, shipped and received units within both source and batch limits", () => {
  const item = source.items[0]!;
  expect(remainingReturnQuantity(source, item, [entry], "batch")).toBe(2);
  expect(remainingReturnQuantity(source, item, [{ ...entry, status: "rejected" }], "batch")).toBe(
    3,
  );
  expect(
    remainingReturnQuantity(
      source,
      item,
      [entry, { ...entry, id: "other", quantity: 2, status: "shipped" }],
      "batch",
    ),
  ).toBe(0);
});
