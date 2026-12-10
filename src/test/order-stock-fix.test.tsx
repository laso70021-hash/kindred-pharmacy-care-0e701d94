import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderStockFix } from "@/components/workspace/OrderStockFix";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
const api = vi.hoisted(() => ({ stockCheck: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: { stockCheck: api.stockCheck },
  EntryService: { save: api.save },
}));
const order = {
  id: "order",
  revision: 1,
  order_number: "QR-TEST",
  supplier_id: "supplier",
} as WholesaleOrder;
const stock = {
  order_id: "order",
  revision: 1,
  lines: [
    {
      product_id: "product",
      name: "Muscle Plus",
      sku: "MUSCLE",
      unit: "box",
      requested: 8,
      available: 1,
      reserved: 0,
      shortfall: 7,
    },
  ],
  branches: [{ id: "warehouse", code: "HQ", name: "Authorized warehouse" }],
};
beforeEach(() => {
  vi.clearAllMocks();
  api.stockCheck.mockResolvedValue(structuredClone(stock));
  api.save.mockResolvedValue("receipt");
});
afterEach(cleanup);
function mount() {
  const done = vi.fn(),
    discuss = vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OrderStockFix order={order} onClose={vi.fn()} onChanged={done} onDiscuss={discuss} />
    </QueryClientProvider>,
  );
  return { done, discuss };
}
it("shows the real shortage and records only an explicit actual receipt in an authorized warehouse", async () => {
  const { done } = mount();
  expect(await screen.findByText("Short by 7")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Receive stock for Muscle Plus" }));
  expect(screen.getByLabelText("Actual quantity received")).toHaveValue(null);
  expect(api.save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Receiving warehouse"), {
    target: { value: "warehouse" },
  });
  fireEvent.change(screen.getByLabelText("Actual quantity received"), { target: { value: "7" } });
  fireEvent.change(screen.getByLabelText("Purchase cost per box (TZS)"), {
    target: { value: "500" },
  });
  fireEvent.change(screen.getByLabelText("Actual batch number"), {
    target: { value: "ACTUAL-LOT" },
  });
  fireEvent.change(screen.getByLabelText("Package expiry date"), {
    target: { value: "2029-01-31" },
  });
  api.stockCheck.mockResolvedValue({
    ...stock,
    lines: [{ ...stock.lines[0], available: 8, shortfall: 0 }],
  });
  fireEvent.click(screen.getByRole("button", { name: "Save actual stock receipt" }));
  await waitFor(() =>
    expect(api.save).toHaveBeenCalledWith("supplier", "batches", {
      product_sku: "MUSCLE",
      branch_code: "HQ",
      quantity: "7",
      cost_per_unit: "500",
      batch_number: "ACTUAL-LOT",
      expiry_date: "2029-01-31",
    }),
  );
  expect(await screen.findByText("Enough stock available")).toBeInTheDocument();
  expect(done).toHaveBeenCalledOnce();
});
it("offers pharmacy discussion without changing order quantities or stock", async () => {
  const { discuss } = mount();
  await screen.findByText("Short by 7");
  fireEvent.click(screen.getByRole("button", { name: "Discuss revised quantities with pharmacy" }));
  expect(discuss).toHaveBeenCalledOnce();
  expect(api.save).not.toHaveBeenCalled();
});
it("does not offer receiving into an unauthorized warehouse", async () => {
  api.stockCheck.mockResolvedValue({ ...stock, branches: [] });
  mount();
  expect(
    await screen.findByRole("button", { name: "Receive stock for Muscle Plus" }),
  ).toBeDisabled();
  expect(screen.getByText(/Ask an authorized stock manager/)).toBeInTheDocument();
});
it("keeps failed receipts visible and never reports them as saved", async () => {
  const { done } = mount();
  await screen.findByText("Short by 7");
  fireEvent.click(screen.getByRole("button", { name: "Receive stock for Muscle Plus" }));
  fireEvent.submit(screen.getByRole("form", { name: "Receive Muscle Plus" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Enter the receiving warehouse");
  expect(api.save).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
});
