import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrdersTab } from "@/components/workspace/OrdersTab";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({
  orders: vi.fn(),
  timeline: vi.fn(),
  amendments: vi.fn(),
  sendQuote: vi.fn(),
  confirmPacking: vi.fn(),
  advance: vi.fn(),
  acknowledgeOrders: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/components/workspace/DeliveriesTab", () => ({
  DeliveriesTab: ({ orderId }: any) => <div>Shipments for order: {orderId}</div>,
}));
vi.mock("@/lib/supplier-operations-service", () => ({
  SupplierOperationsService: { confirmPacking: api.confirmPacking },
}));
vi.mock("@/lib/pharmacy-service", () => ({ WholesaleService: api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user" } }) }));
vi.mock("@/components/workspace/MarketplaceTab", () => ({ METHODS: [] }));
vi.mock("@/components/workspace/SupplierOperationsTab", () => ({
  SupplierOperationsTab: ({ initialDispatchOrder }: any) => (
    <div>Shipment assignment: {initialDispatchOrder}</div>
  ),
}));
vi.mock("@/components/workspace/WholesaleChat", () => ({ WholesaleChat: () => null }));
vi.mock("@/components/workspace/OrderDocument", () => ({ OrderDocument: () => null }));
vi.mock("@/components/workspace/OrderReceiptReview", () => ({ OrderReceiptReview: () => null }));
vi.mock("@/components/workspace/NewSupplierOrder", () => ({ NewSupplierOrder: () => null }));
vi.mock("@/components/workspace/PlanFeatureGate", () => ({
  PlanFeatureGate: ({ children }: any) => children,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const base = {
  id: "order",
  revision: 1,
  order_number: "QR-TRACK",
  order_origin: "buyer",
  buyer_pharmacy_id: "buyer",
  buyer_name: "Paman Pharmacy",
  supplier_id: "supplier",
  supplier_name: "Chosen supplier",
  branch_id: "branch",
  branch_name: "Main",
  status: "quote_requested",
  total_amount: 200,
  payment_method: "pending",
  payment_reference: null,
  receipt_path: null,
  supplier_note: null,
  created_at: "2026-12-08T08:00:00Z",
  reviewed_at: null,
  items: [
    {
      id: "line",
      supplier_product_id: "product",
      product_name: "Medicine",
      quantity: 2,
      unit_price: 100,
      total_price: 200,
    },
  ],
} as WholesaleOrder;
let current: WholesaleOrder;
beforeEach(() => {
  vi.clearAllMocks();
  current = { ...base };
  api.orders.mockImplementation(async () => [current]);
  api.amendments.mockResolvedValue([]);
  api.timeline.mockResolvedValue([]);
  api.sendQuote.mockImplementation(async () => {
    current = { ...current, status: "quoted", revision: 2 };
  });
});
afterEach(cleanup);
function mount(side: "supplier" | "buyer") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <OrdersTab
        ws={
          {
            id: side,
            name: side === "supplier" ? "Chosen supplier" : "Paman Pharmacy",
            role: "owner",
            business_type: side === "supplier" ? "supplier" : "pharmacy",
            status: "active",
          } as Workspace
        }
      />
    </QueryClientProvider>,
  );
  return client;
}
it("shows supplier order filters without a duplicate heading or introduction", async () => {
  mount("buyer");
  expect(await screen.findByRole("searchbox", { name: "Search supplier orders" })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Status" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "My supplier orders" })).toBeNull();
  expect(screen.queryByText(/Track each order to your door/)).toBeNull();
});
it("keeps pharmacy requests new until processed and separates completed from delivered orders", async () => {
  api.orders.mockImplementation(async () => [
    current,
    { ...base, id: "proof", order_number: "PAY", status: "payment_submitted" },
    { ...base, id: "sent", order_number: "SENT", status: "delivered" },
    { ...base, id: "done", order_number: "DONE", status: "completed" },
    { ...base, id: "cancelled", order_number: "STOP", status: "cancelled" },
    { ...base, id: "outbound", order_number: "OUT", order_origin: "supplier" },
  ]);
  const client = mount("supplier");
  fireEvent.click(await screen.findByRole("button", { name: "New orders 2" }));
  expect(screen.getByText(/Chosen supplier · New orders/)).toBeVisible();
  expect(screen.getByText("PAY")).toBeVisible();
  expect(screen.queryByText("OUT")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "View order QR-TRACK" }));
  fireEvent.click(screen.getByRole("button", { name: "‹ Back to customer orders" }));
  expect(screen.getByRole("button", { name: "New orders 2" })).toBeVisible();
  current = { ...current, status: "quoted" };
  await client.invalidateQueries({ queryKey: ["wholesale"] });
  expect(await screen.findByRole("button", { name: "New orders 1" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Fulfilled 1" }));
  expect(screen.getByText("DONE")).toBeVisible();
  expect(screen.queryByText("SENT")).toBeNull();
});
it("does not show an empty inbox when loading failed", async () => {
  api.orders.mockRejectedValue(new Error("Failed to read orders"));
  mount("supplier");
  expect(await screen.findByRole("alert")).toHaveTextContent("Failed to read orders");
  expect(screen.queryByText("No customer orders yet.")).toBeNull();
});
it("opens the incoming supplier inbox and sends the chosen pharmacy a quote with prices and a note", async () => {
  mount("supplier");
  fireEvent.click(await screen.findByRole("button", { name: "View order QR-TRACK" }));
  expect(await screen.findByText("QR-TRACK · Paman Pharmacy")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Send quote" })).toBeEnabled());
  fireEvent.change(screen.getByPlaceholderText("Note e.g. delivery time, validity"), {
    target: { value: "Delivery tomorrow" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send quote" }));
  await waitFor(() =>
    expect(api.sendQuote).toHaveBeenCalledWith(
      "order",
      [{ item_id: "line", unit_price: 100 }],
      "Delivery tomorrow",
      false,
    ),
  );
  expect(
    await screen.findByText("Quote sent — you can update prices until the pharmacy pays"),
  ).toBeInTheDocument();
  expect(screen.getByText("Quote sent · awaiting customer")).toBeInTheDocument();
});
it("records an explicit completed-check confirmation before opening shipment assignment", async () => {
  current = { ...base, status: "preparing" };
  api.confirmPacking.mockResolvedValue(undefined);
  mount("supplier");
  fireEvent.click(await screen.findByRole("button", { name: "View order QR-TRACK" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Confirm checked & packed, then dispatch" }),
  );
  await waitFor(() => expect(api.confirmPacking).toHaveBeenCalledWith("order"));
  expect(await screen.findByText("Shipment assignment: order")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Mark dispatched" })).not.toBeInTheDocument();
});
it("allows the supplier to decline an incoming request with a pharmacy-facing reason", async () => {
  mount("supplier");
  fireEvent.click(await screen.findByRole("button", { name: "View order QR-TRACK" }));
  await screen.findByText("QR-TRACK · Paman Pharmacy");
  await waitFor(() => expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled());
  fireEvent.change(screen.getByPlaceholderText("Note e.g. delivery time, validity"), {
    target: { value: "Item unavailable" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  await waitFor(() =>
    expect(api.sendQuote).toHaveBeenCalledWith(
      "order",
      [{ item_id: "line", unit_price: 100 }],
      "Item unavailable",
      true,
    ),
  );
});
it.each(["dispatched", "in_transit"] as const)(
  "opens shipments for a %s order instead of bypassing delivery progress",
  async (status) => {
    current = { ...base, status };
    mount("supplier");
    fireEvent.click(await screen.findByRole("button", { name: "View order QR-TRACK" }));
    expect(await screen.findByText("Shipments for order: order")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View transportation" })).toHaveAttribute(
      "href",
      "#transportation-order",
    );
    expect(api.advance).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /Mark (in transit|delivered)/i }),
    ).not.toBeInTheDocument();
  },
);
it("lists business location and contact, opens only the selected order and refreshes its completed journey", async () => {
  current = {
    ...base,
    contact_phone: "0712345678",
    buyer_location: "Mwanza",
    contact_name: "Order contact",
  };
  const other = { ...base, id: "second", order_number: "QR-OTHER", buyer_name: "Other pharmacy" };
  api.orders.mockImplementation(async () => [current, other]);
  const client = mount("supplier");
  expect(await screen.findByRole("table")).toHaveTextContent("Mwanza");
  expect(screen.getByRole("table")).toHaveTextContent("0712345678");
  expect(screen.queryByText("Shipments for order: order")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Send quote" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View order QR-TRACK" }));
  expect(await screen.findByRole("heading", { name: "Order QR-TRACK" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "View order QR-OTHER" })).not.toBeInTheDocument();
  expect(screen.queryByText("Shipments for order: second")).not.toBeInTheDocument();
  await waitFor(() => expect(api.timeline).toHaveBeenCalledWith(["order"]));
  current = { ...current, status: "completed", revision: 9 };
  await client.invalidateQueries({ queryKey: ["wholesale"] });
  expect(await screen.findByText("Received · stocked")).toBeInTheDocument();
  expect(screen.getByText("Shipments for order: order")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "‹ Back to customer orders" }));
  expect(await screen.findByRole("button", { name: "View order QR-OTHER" })).toBeInTheDocument();
  expect(screen.queryByText("Shipments for order: order")).not.toBeInTheDocument();
});
it("searches and paginates customer orders while keeping list position when returning from an order", async () => {
  api.orders.mockResolvedValue(
    Array.from({ length: 12 }, (_, i) => ({
      ...base,
      id: `order-${i}`,
      order_number: `QR-${String(i).padStart(2, "0")}`,
      buyer_name: `Business ${i}`,
      buyer_location: i === 11 ? "Arusha" : "Mwanza",
    })),
  );
  mount("supplier");
  await screen.findByRole("button", { name: "View order QR-00" });
  expect(screen.queryByRole("button", { name: "View order QR-11" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(await screen.findByRole("button", { name: "View order QR-11" }));
  expect(await screen.findByText("Shipments for order: order-11")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "‹ Back to customer orders" }));
  expect(screen.getByText("12 orders · Page 2 of 2")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Search customer orders" }), {
    target: { value: "Arusha" },
  });
  expect(screen.getByText("1 orders · Page 1 of 1")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "View order QR-11" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "View order QR-10" })).not.toBeInTheDocument();
});
it("refreshes pharmacy status and preserves every historical update including updates without notes", async () => {
  const client = mount("buyer");
  expect(await screen.findByRole("table")).toHaveTextContent("Chosen supplier");
  expect(api.timeline).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "View order QR-TRACK" }));
  expect(await screen.findByText("Waiting for the supplier's prices.")).toBeInTheDocument();
  const states = [
    "quote_requested",
    "quoted",
    "payment_submitted",
    "confirmed",
    "preparing",
    "dispatched",
    "in_transit",
    "delivered",
    "completed",
  ];
  api.timeline.mockResolvedValue(
    states.map((status, i) => ({
      order_id: "order",
      status,
      note: i === 4 ? "Packed and checked" : null,
      created_at: `2026-12-08T${String(8 + i).padStart(2, "0")}:00:00Z`,
    })),
  );
  current = { ...current, status: "completed", revision: 9 };
  await client.invalidateQueries({ queryKey: ["wholesale"] });
  expect(await screen.findByText("Received · stocked")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Order status history"));
  const history = await screen.findByRole("list", { name: "Status history for QR-TRACK" });
  await waitFor(() => expect(history.querySelectorAll("li")).toHaveLength(states.length));
  expect(history).toHaveTextContent("Packed and checked");
  expect(history).toHaveTextContent("Quote requested");
  expect(history).toHaveTextContent("Delivered");
});
