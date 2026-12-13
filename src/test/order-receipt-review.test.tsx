import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OrderReceiptReview } from "@/components/workspace/OrderReceiptReview";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
const api = vi.hoisted(() => ({ confirmReceipt: vi.fn(), reportReceiptIssues: vi.fn(), receivingProducts: vi.fn(), suggestPrices: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ WholesaleService: api }));
vi.mock("@/lib/order-receiving-price.functions", () => ({ suggestOrderReceivingPrices: api.suggestPrices }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'actor' } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const order = {
  id: "order",
  order_number: "PO-actual",
  branch_name: "Receiving branch",
  status: "delivered",
  items: [
    { id: "item-a", product_name: "First medicine", quantity: 2 },
    { id: "item-b", product_name: "Second medicine", quantity: 5 },
  ],
} as WholesaleOrder;
beforeEach(() => { vi.clearAllMocks(); api.receivingProducts.mockResolvedValue(['item-a','item-b'].map(item_id => ({ item_id, product_id: item_id, name: item_id, generic_name: 'Generic', strength: '500mg', dosage_form: 'Tablets', unit: 'tablet', packaging: '', selling_price: 200, is_new: false, can_set_price: true }))); });
function renderReview(value: React.ReactNode) { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{value}</QueryClientProvider>); }
afterEach(cleanup);
it("requires explicit review of every original item before receiving stock", async () => {
  const done = vi.fn();
  renderReview(<OrderReceiptReview order={order} onClose={vi.fn()} onDone={done} />);
  expect(screen.getByRole("button", { name: "Confirm all products & add stock" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Condition of First medicine"), {
    target: { value: "good" },
  });
  expect(screen.getByRole("button", { name: "Confirm all products & add stock" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Condition of Second medicine"), {
    target: { value: "good" },
  });
  await screen.findAllByText("Matched existing inventory product — details loaded");
  fireEvent.click(screen.getByRole("button", { name: "Confirm all products & add stock" }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(api.confirmReceipt).toHaveBeenCalledWith("order", [{ item_id: "item-a", condition: "good" }, { item_id: "item-b", condition: "good" }], "");
  expect(api.reportReceiptIssues).not.toHaveBeenCalled();
});
it("reports missing goods with a required note and never receives stock", async () => {
  renderReview(
    <OrderReceiptReview
      order={{ ...order, status: "in_transit" }}
      onClose={vi.fn()}
      onDone={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText("Condition of First medicine"), {
    target: { value: "good" },
  });
  fireEvent.change(screen.getByLabelText("Condition of Second medicine"), {
    target: { value: "missing" },
  });
  const submit = screen.getByRole("button", { name: "Report problems & hold receipt" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Describe the delivery problem (required)"), {
    target: { value: "Second package not delivered" },
  });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.reportReceiptIssues).toHaveBeenCalledWith(
      "order",
      [{ item_id: "item-b", condition: "missing", note: "" }],
      "Second package not delivered",
    ),
  );
  expect(api.confirmReceipt).not.toHaveBeenCalled();
});
it("does not mark an undelivered order received", () => {
  renderReview(
    <OrderReceiptReview
      order={{ ...order, status: "dispatched" }}
      onClose={vi.fn()}
      onDone={vi.fn()}
    />,
  );
  for (const name of ["First medicine", "Second medicine"])
    fireEvent.change(screen.getByLabelText(`Condition of ${name}`), { target: { value: "good" } });
  expect(screen.getByRole("button", { name: "Confirm all products & add stock" })).toBeDisabled();
});
it('loads exact existing details and requires a selling price for a new inventory product', async () => {
  api.receivingProducts.mockResolvedValue([
    { item_id: 'item-a', product_id: null, name: 'First medicine', generic_name: 'Amoxicillin', strength: '250mg', dosage_form: 'Tablet', unit: 'tablet', packaging: 'Box', selling_price: null, is_new: true, can_set_price: true },
    { item_id: 'item-b', product_id: 'existing', name: 'Second medicine', generic_name: 'Existing generic', strength: '500mg', dosage_form: 'Tablet', unit: 'tablet', packaging: 'Strip', selling_price: 200, is_new: false, can_set_price: true },
  ]);
  renderReview(<OrderReceiptReview order={order} onClose={vi.fn()} onDone={vi.fn()} />);
  expect(await screen.findByLabelText('Selling price for Second medicine')).toHaveValue(200);
  fireEvent.change(screen.getByLabelText('Condition of First medicine'), { target: { value: 'good' } });
  fireEvent.change(screen.getByLabelText('Condition of Second medicine'), { target: { value: 'good' } });
  const submit = screen.getByRole('button', { name: 'Confirm all products & add stock' });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Selling price for First medicine'), { target: { value: '480' } });
  fireEvent.click(submit);
  await waitFor(() => expect(api.confirmReceipt).toHaveBeenCalledWith('order', [{ item_id: 'item-a', condition: 'good', selling_price: 480 }, { item_id: 'item-b', condition: 'good' }], ''));
});

it('requires the pharmacy to review an AI price suggestion before receiving new stock', async () => {
  api.receivingProducts.mockResolvedValue([
    { item_id: 'item-a', product_id: null, name: 'First medicine', generic_name: 'Amoxicillin', strength: '250mg', dosage_form: 'Tablet', unit: 'tablet', packaging: 'Box', selling_price: null, is_new: true, can_set_price: true },
    { item_id: 'item-b', product_id: 'existing', name: 'Second medicine', generic_name: 'Existing generic', strength: '500mg', dosage_form: 'Tablet', unit: 'tablet', packaging: 'Strip', selling_price: 200, is_new: false, can_set_price: true },
  ]);
  api.suggestPrices.mockResolvedValue({ suggestions: [{ item_id: 'item-a', selling_price: 375, markup_percent: 25, reason: 'Based on comparable pharmacy margins.' }], error: null });
  renderReview(<OrderReceiptReview order={order} onClose={vi.fn()} onDone={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Suggest selling prices with AI' }));
  expect(await screen.findByText(/AI suggestion · TZS 375/)).toBeInTheDocument();
  expect(screen.getByLabelText('Selling price for First medicine')).toHaveValue(null);
  fireEvent.click(screen.getByRole('button', { name: 'Use suggested price' }));
  expect(screen.getByLabelText('Selling price for First medicine')).toHaveValue(375);
  fireEvent.change(screen.getByLabelText('Condition of First medicine'), { target: { value: 'good' } });
  fireEvent.change(screen.getByLabelText('Condition of Second medicine'), { target: { value: 'good' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm all products & add stock' }));
  await waitFor(() => expect(api.confirmReceipt).toHaveBeenCalledWith('order', [{ item_id: 'item-a', condition: 'good', selling_price: 375 }, { item_id: 'item-b', condition: 'good' }], ''));
});
