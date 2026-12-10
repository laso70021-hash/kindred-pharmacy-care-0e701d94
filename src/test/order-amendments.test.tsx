import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderAmendments } from "@/components/workspace/OrderAmendments";
import { canAmendOrder, type OrderAmendment } from "@/lib/order-amendments";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
const service = vi.hoisted(() => ({
  catalog: vi.fn(),
  requestAmendment: vi.fn(),
  reviewAmendment: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ WholesaleService: service }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const order: WholesaleOrder = {
  id: id(1),
  revision: 7,
  order_number: "QR-TEST",
  order_origin: "buyer",
  buyer_pharmacy_id: id(2),
  buyer_name: "Buyer",
  supplier_id: id(3),
  supplier_name: "Chosen supplier",
  branch_id: id(4),
  branch_name: "Main",
  status: "quoted",
  total_amount: 200,
  payment_method: "pending",
  payment_reference: null,
  receipt_path: null,
  supplier_note: null,
  created_at: "2026-12-08T00:00:00Z",
  reviewed_at: null,
  contact_name: null,
  contact_phone: null,
  delivery_address: null,
  delivery_note: null,
  items: [
    {
      id: id(5),
      supplier_product_id: id(6),
      product_name: "Original medicine",
      quantity: 2,
      unit_price: 100,
      total_price: 200,
    },
  ],
};
const amendment: OrderAmendment = {
  id: id(9),
  order_id: order.id,
  buyer_pharmacy_id: order.buyer_pharmacy_id,
  supplier_id: order.supplier_id,
  branch_id: order.branch_id!,
  base_revision: 7,
  status: "pending",
  note: "Replace original product",
  review_note: null,
  created_at: "2026-12-08T00:00:00Z",
  reviewed_at: null,
  items: [
    {
      product_id: id(7),
      product_name: "Replacement medicine",
      quantity: 4,
      unit_price: 150,
      total_price: 600,
    },
  ],
};
beforeEach(() => {
  vi.clearAllMocks();
  service.requestAmendment.mockResolvedValue(amendment);
  service.reviewAmendment.mockResolvedValue(undefined);
  service.catalog.mockResolvedValue([
    { product_id: id(6), supplier_id: id(3), name: "Original medicine", strength: "" },
    { product_id: id(7), supplier_id: id(3), name: "Replacement medicine", strength: "" },
    { product_id: id(8), supplier_id: id(10), name: "Other supplier medicine", strength: "" },
  ]);
});
afterEach(cleanup);
function open(
  side: "buyer" | "supplier" = "buyer",
  amendments: OrderAmendment[] = [],
  disabled = false,
) {
  const done = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OrderAmendments
        order={order}
        side={side}
        amendments={amendments}
        disabled={disabled}
        onDone={done}
      />
    </QueryClientProvider>,
  );
  return done;
}
it("submits replacements only to the chosen supplier, keeps the order intact and reuses the request key after uncertainty", async () => {
  const original = structuredClone(order);
  const done = open();
  service.requestAmendment.mockRejectedValueOnce(new Error("Connection interrupted"));
  fireEvent.click(screen.getByRole("button", { name: "Request product or quantity changes" }));
  await screen.findByRole("option", { name: "Replacement medicine" });
  expect(screen.queryByRole("option", { name: "Other supplier medicine" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Change product 1"), { target: { value: id(7) } });
  fireEvent.change(screen.getByLabelText("Change quantity 1"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Reason for order changes"), {
    target: { value: "Replace original product" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit change request" }));
  await waitFor(() => expect(service.requestAmendment).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Submit change request" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Submit change request" }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(service.requestAmendment.mock.calls[0]).toEqual([
    order,
    [{ product_id: id(7), quantity: 4 }],
    "Replace original product",
    expect.any(String),
  ]);
  expect(service.requestAmendment.mock.calls[1]?.[3]).toBe(
    service.requestAmendment.mock.calls[0]?.[3],
  );
  expect(order).toEqual(original);
});
it("requires a supplier rejection reason and exposes proposed product quantities", async () => {
  const done = open("supplier", [amendment]);
  expect(screen.getByLabelText("Proposed order items")).toHaveTextContent(
    "4 × Replacement medicine",
  );
  expect(screen.getByRole("button", { name: "Reject changes" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Change review note QR-TEST"), {
    target: { value: "Replacement unavailable" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Reject changes" }));
  await waitFor(() => expect(done).toHaveBeenCalled());
  expect(service.reviewAmendment).toHaveBeenCalledWith(
    amendment.id,
    "reject",
    "Replacement unavailable",
    expect.any(String),
  );
});
it("keeps supplier review disabled for accounts without write permission", () => {
  open("supplier", [amendment], true);
  expect(screen.getByRole("button", { name: "Accept requested changes" })).toBeDisabled();
});
it("limits changes to the quotation stage", () => {
  expect(canAmendOrder("quote_requested")).toBe(true);
  expect(canAmendOrder("quoted")).toBe(true);
  for (const status of [
    "payment_submitted",
    "confirmed",
    "preparing",
    "dispatched",
    "completed",
    "cancelled",
  ])
    expect(canAmendOrder(status)).toBe(false);
});
