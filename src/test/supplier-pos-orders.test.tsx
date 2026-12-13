import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SupplierPosTab } from "@/components/workspace/SupplierPosTab";
import { NewWholesalePos } from "@/components/workspace/NewWholesalePos";
import { SupplierOrderArrival } from "@/components/workspace/SupplierOrderArrival";
import { StaffAccessManagement } from "@/components/workspace/StaffAccessManagement";
import type { Workspace } from "@/lib/pharmacy-types";
const state = vi.hoisted(() => ({
  orders: [] as (typeof order)[],
  inbox: [] as {
    id: string;
    revision: number;
    status: string;
    eligible: boolean;
    opened: boolean;
  }[],
  shift: {
    mine: { status: "active", branch_id: "warehouse", ended_at: null as string | null },
    stale: false,
    isLoading: false,
  },
  ack: vi.fn(),
  checkout: vi.fn(),
  create: vi.fn(),
  catalog: vi.fn(),
  customers: vi.fn(),
  play: vi.fn(),
  info: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: { posCheckout: state.checkout, acknowledgeOrders: state.ack },
  SupplierSalesService: {
    catalog: state.catalog,
    posCustomers: state.customers,
    create: state.create,
  },
}));
vi.mock("@/hooks/useSupplierPosOrders", () => ({
  isIncomingPosOrder: (o: { supplier_customer_id?: string; status: string }) =>
    !o.supplier_customer_id &&
    ["quote_requested", "quoted", "payment_submitted"].includes(o.status),
  useSupplierPosInbox: () => ({ data: state.inbox }),
  supplierPosOrderAccess: () => true,
  useSupplierPosOrders: () => ({
    data: state.orders,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/usePosSound", () => ({
  usePosSound: () => ({ enabled: true, prepare: vi.fn(), play: state.play, toggle: vi.fn() }),
}));
vi.mock("@/hooks/useShiftState", () => ({ useShiftState: () => state.shift }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "warehouse",
    ready: true,
    registerBranchGuard: () => () => {},
  }),
}));
vi.mock("@/components/workspace/PosTab", () => ({
  PosTab: ({
    checkoutOverride,
    modeControls,
  }: {
    checkoutOverride?: React.ReactNode;
    modeControls?: React.ReactNode;
  }) => (
    <div>
      {modeControls}
      <div>Existing product browser</div>
      <div hidden={!!checkoutOverride}>Existing retail cart</div>
      {checkoutOverride}
    </div>
  ),
}));
vi.mock("@/lib/access-service", () => ({
  AccessService: {
    profiles: async () => [],
    permissionCodes: async () => [
      "sales.pos",
      "sales.create",
      "sales.payments",
      "prescriptions.dispense",
    ],
    history: async () => [],
  },
}));
vi.mock("sonner", () => ({ toast: { info: state.info, success: vi.fn(), error: vi.fn() } }));
const order = {
  id: "original",
  revision: 2,
  order_number: "QR-1",
  buyer_name: "Customer Pharmacy",
  buyer_location: "Tanga · Main Road",
  buyer_phone: "123",
  contact_name: "Recipient",
  delivery_address: "Main Road, Tanga",
  items: [
    { id: "item", product_name: "Medicine A", quantity: 3, unit_price: 100, total_price: 300 },
  ],
  status: "payment_submitted",
  total_amount: 300,
  payment_method: "bank",
  payment_reference: "REF-1",
  order_origin: "buyer",
};
const ws = {
  id: "supplier",
  business_type: "supplier",
  role: "owner",
  status: "active",
  active_branch_id: "warehouse",
} as Workspace;
const clients: QueryClient[] = [];
beforeEach(() =>
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  ),
);
afterEach(() => vi.unstubAllGlobals());
function wrapper(children: React.ReactNode) {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(c);
  return <QueryClientProvider client={c}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  state.orders = [structuredClone(order)];
  state.inbox = [];
  state.ack.mockResolvedValue(undefined);
  state.shift = {
    mine: { status: "active", branch_id: "warehouse", ended_at: null },
    stale: false,
    isLoading: false,
  };
  state.checkout.mockResolvedValue("original");
  state.create.mockResolvedValue("new-order");
  state.play.mockResolvedValue(true);
  state.customers.mockResolvedValue([
    { id: "customer", name: "Customer Pharmacy", phone: "123", address: "Tanga", connected: false },
  ]);
  state.catalog.mockResolvedValue([
    {
      id: "product",
      name: "Medicine A",
      category: "MEDICINES",
      retail_price: 150,
      wholesale_price: 100,
      tax_rate: 0,
      tax_inclusive: true,
      available: 10,
      batches: [],
    },
  ]);
});
afterEach(() => {
  cleanup();
  clients.forEach((c) => c.clear());
  clients.length = 0;
  vi.clearAllMocks();
});
it("loads the complete original customer order into wholesale checkout without a second sale", async () => {
  render(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        onReview={vi.fn()}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  const checkout = screen.getByRole("region", { name: "Wholesale order checkout" });
  expect(within(checkout).getByText("Customer Pharmacy")).toBeVisible();
  expect(within(checkout).getByText("Main Road, Tanga")).toBeVisible();
  expect(within(checkout).getByText("Medicine A")).toBeVisible();
  expect(within(checkout).getByText("3 × TZS 100")).toBeVisible();
  fireEvent.click(
    within(checkout).getByRole("button", { name: "Confirm submitted payment & allocate products" }),
  );
  await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
  expect(state.checkout.mock.calls[0]?.slice(0, 3)).toEqual(["supplier", "warehouse", order]);
  expect(state.create).not.toHaveBeenCalled();
});
it("keeps the retail cart mounted while working with an incoming wholesale order", () => {
  render(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        onReview={vi.fn()}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  expect(screen.getByText("Existing retail cart")).toBeInTheDocument();
  expect(screen.getByText("Existing retail cart")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retail till" }));
  expect(screen.getByText("Existing retail cart")).toBeVisible();
});
it("alerts once for a new incoming order and sends the original ID to POS", () => {
  const open = vi.fn();
  const view = render(wrapper(<SupplierOrderArrival ws={ws} onCheckout={open} />));
  expect(state.info).not.toHaveBeenCalled();
  state.orders = [order, { ...order, id: "new", order_number: "QR-2" }];
  state.inbox = [
    { id: "new", revision: 2, status: "payment_submitted", eligible: true, opened: false },
  ];
  view.rerender(wrapper(<SupplierOrderArrival ws={ws} onCheckout={open} />));
  expect(screen.getByRole("dialog", { name: "New sales orders" })).toBeVisible();
  expect(state.play).toHaveBeenCalledWith("pending");
  fireEvent.click(screen.getByRole("button", { name: "Open order in checkout" }));
  expect(open).toHaveBeenCalledWith("new");
  expect(screen.queryByRole("dialog", { name: "New sales orders" })).toBeNull();
  expect(state.ack).toHaveBeenCalledWith("supplier", [state.orders[1]]);
});
it("saves a new wholesale cart with one product line and preserves its request on uncertain retry", async () => {
  state.create
    .mockRejectedValueOnce(new Error("Network failed"))
    .mockResolvedValueOnce("new-order");
  render(wrapper(<NewWholesalePos ws={ws} onOrder={vi.fn()} />));
  expect(screen.queryByRole("searchbox")).toBeNull();
  await screen.findByRole("button", { name: /Medicine A/ });
  fireEvent.click(screen.getByRole("button", { name: "Non-Pharmaceutical Products" }));
  expect(screen.queryByRole("button", { name: /Medicine A/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pharmaceuticals" }));
  const add = screen.getByRole("button", { name: /Medicine A/ });
  expect(add.querySelector("img")).toHaveAttribute("src", "/images/default-medicine.jpg");
  expect(add).toHaveTextContent("TZS 100");
  expect(add).toHaveTextContent("Stock: 10");
  fireEvent.click(add);
  fireEvent.click(add);
  fireEvent.change(screen.getByRole("combobox", { name: "Customer" }), {
    target: { value: "customer" },
  });
  expect(screen.getByLabelText("Quantity Medicine A")).toHaveValue(2);
  fireEvent.change(screen.getByLabelText("Quantity Medicine A"), { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm payment & save wholesale order" }));
  fireEvent.click(await screen.findByRole("button", { name: "Retry same wholesale checkout" }));
  await waitFor(() => expect(state.create).toHaveBeenCalledTimes(2));
  expect(state.create.mock.calls[0]).toEqual(state.create.mock.calls[1]);
  expect(state.create.mock.calls[0]?.[2]).toMatchObject({
    customer_id: "customer",
    category: "wholesale",
    paid: 700,
    items: [{ product_id: "product", quantity: 7 }],
  });
});
it("lets owners assign supplier POS sales permissions while keeping prescription permissions hidden", async () => {
  render(
    wrapper(
      <StaffAccessManagement ws={ws} staff={[]} branches={[]} details={[]} onChanged={vi.fn()} />,
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Create custom role" }));
  expect(await screen.findByLabelText("Access point of sale")).toBeVisible();
  expect(screen.getByLabelText("Create sales / wholesale orders")).toBeVisible();
  expect(screen.getByLabelText("Record or confirm customer payments")).toBeVisible();
  expect(screen.queryByLabelText(/Dispense Prescriptions/)).toBeNull();
});
it("keeps confirmed orders out of the incoming queue and restores the existing retail checkout", async () => {
  const review = vi.fn();
  render(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        onReview={review}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm submitted payment & allocate products" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Wholesale order checkout" })).toBeNull(),
  );
  expect(screen.queryByRole("button", { name: /Incoming wholesale orders/ })).toBeNull();
  expect(screen.getByText("Existing retail cart")).toBeVisible();
  expect(state.checkout).toHaveBeenCalledTimes(1);
});
it.each([
  ["quoted", "active", "Waiting for customer acceptance and payment submission."],
  ["quote_requested", "active", "Send a quotation from Sales Orders first."],
  ["payment_submitted", "ended", "Start your shift in this warehouse before confirming payment."],
  ["payment_submitted", "on_break", "Resume your shift before confirming payment."],
])("explains disabled checkout for %s and shift %s", (status, shiftStatus, reason) => {
  state.orders = [{ ...order, status }];
  state.shift.mine = {
    status: shiftStatus,
    branch_id: "warehouse",
    ended_at: shiftStatus === "ended" ? "now" : null,
  };
  render(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        onReview={vi.fn()}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  expect(
    screen.getByRole("button", { name: "Confirm submitted payment & allocate products" }),
  ).toBeDisabled();
  expect(screen.getByText(reason)).toBeVisible();
  expect(state.checkout).not.toHaveBeenCalled();
});
it("does not show or sound a popup for an ineligible or already-opened order", () => {
  state.inbox = [
    { id: "original", revision: 2, status: "payment_submitted", eligible: false, opened: false },
  ];
  const view = render(wrapper(<SupplierOrderArrival ws={ws} onCheckout={vi.fn()} />));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(state.play).not.toHaveBeenCalled();
  state.inbox = [{ ...state.inbox[0]!, eligible: true, opened: true }];
  view.rerender(wrapper(<SupplierOrderArrival ws={ws} onCheckout={vi.fn()} />));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(state.play).not.toHaveBeenCalled();
});
it("dismisses a popup without confirming or removing the pending order", () => {
  state.inbox = [
    { id: "original", revision: 2, status: "payment_submitted", eligible: true, opened: false },
  ];
  const open = vi.fn();
  render(wrapper(<SupplierOrderArrival ws={ws} onCheckout={open} />));
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(open).not.toHaveBeenCalled();
  expect(state.checkout).not.toHaveBeenCalled();
  expect(state.orders[0]!.status).toBe("payment_submitted");
  expect(state.ack).toHaveBeenCalledWith("supplier", [order]);
});
it("reopens the same order after an actionable update without resetting the retail cart", () => {
  const view = render(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        openVersion={1}
        onReview={vi.fn()}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Back to current sale" }));
  expect(screen.getByText("Existing retail cart")).toBeVisible();
  view.rerender(
    wrapper(
      <SupplierPosTab
        ws={ws}
        initialOrder="original"
        openVersion={2}
        onReview={vi.fn()}
        onNavigate={vi.fn()}
        canCreateWholesale
      />,
    ),
  );
  expect(screen.getByRole("region", { name: "Wholesale order checkout" })).toBeVisible();
  expect(screen.getByText("Existing product browser")).toBeVisible();
});
