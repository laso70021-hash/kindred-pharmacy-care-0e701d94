import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
const state = vi.hoisted(() => ({
  capture: vi.fn(),
  sound: vi.fn(async () => true),
  prepare: vi.fn(),
  toggleSound: vi.fn(),
  testSound: vi.fn(async () => true),
  active: true,
  shiftBranch: "branch",
  shiftStatus: "active",
}));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({ capture: state.capture }),
}));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/hooks/usePosSound", () => ({
  usePosSound: () => ({
    enabled: true,
    play: state.sound,
    prepare: state.prepare,
    toggle: state.toggleSound,
    test: state.testSound,
  }),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "actor", email: "actor@example.invalid" } }),
}));
vi.mock("@/hooks/useShiftState", () => ({
  useShiftState: () => ({
    mine: state.active
      ? { id: "shift", branch_id: state.shiftBranch, status: state.shiftStatus }
      : null,
    stale: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    products: [
      {
        id: "rx",
        name: "Demo RX",
        image_src: "/signed-catalogue-photo",
        category: "MEDICINES",
        generic_name: "Medicine",
        selling_price: 1000,
        is_active: true,
        is_prescription_required: true,
        stock: 5,
        stock_by_branch: { branch: 5 },
      },
    ],
    branches: [{ id: "branch", name: "Main", is_active: true }],
    branch: "branch",
    setBranch: vi.fn(),
    key: (kind: string) => ["ws", "business", kind],
  }),
}));
vi.mock("@/hooks/useHeldSales", () => ({
  useHeldSales: () => ({ rows: [], ready: true, update: vi.fn() }),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  BrandingService: { getLogoUrls: async () => ({ branches: {}, main: null }) },
  PosService: { saleNumber: async () => "INV-SAVED" },
}));
vi.mock("@/lib/cloudhike-browser-client", () => ({ cloudhike: { rpc: vi.fn() } }));
vi.mock("@/components/workspace/ShiftsTab", () => ({
  ShiftsTab: () => <p>Inline shift controls</p>,
}));
vi.mock("@/components/workspace/ReceiptModal", () => ({
  ReceiptModal: () => <p>Receipt saved</p>,
}));
vi.mock("@/components/workspace/ProductNewBadge", () => ({ ProductNewBadge: () => null }));
vi.mock("@/components/workspace/PosCashDrawer", () => ({ PosCashDrawer: () => null }));
vi.mock("@/components/workspace/BlindShiftCloseModal", () => ({
  BlindShiftCloseModal: () => null,
}));
vi.mock("@/components/workspace/CovloDocumentReview", () => ({
  CovloDocumentReview: () => <p>Prescription photo review</p>,
}));
import { PosTab } from "@/components/workspace/PosTab";
const ws = {
  id: "business",
  name: "Test pharmacy",
  role: "owner",
  status: "active",
  business_type: "pharmacy",
  active_branch_id: "branch",
} as Workspace;
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.clearAllMocks();
  state.active = true;
  state.shiftBranch = "branch";
  state.shiftStatus = "active";
  state.capture.mockResolvedValue({ id: "operation", serverId: "saved-sale", status: "synced" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function open(type: "pharmacy" | "supplier" = "pharmacy") {
  const queue = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PosTab ws={{ ...ws, business_type: type }} onPrescription={queue} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  return queue;
}
it.each(["supplier", "pharmacy"] as const)("accepts typed quantities at the %s till", async (type) => {
  open(type);
  const quantity = screen.getByRole("spinbutton", { name: "Quantity Demo RX" });
  fireEvent.change(quantity, { target: { value: "" } });
  expect(quantity).toHaveValue(null);
  fireEvent.change(quantity, { target: { value: "99" } });
  expect(quantity).toHaveValue(5);
  fireEvent.change(quantity, { target: { value: "3" } });
  fireEvent.click(screen.getByRole("button", { name: "Less" }));
  expect(quantity).toHaveValue(2);
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  expect(quantity).toHaveValue(3);
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  fireEvent.click(screen.getByRole("button", { name: /Charge TZS/ }));
  await waitFor(() => expect(state.capture).toHaveBeenCalled());
  expect(state.capture.mock.calls[0]?.[0].payload.items[0]).toMatchObject({
    product_id: "rx",
    quantity: 3,
  });
});
it("charges an Rx-flagged product without a prescription queue when the option is off", async () => {
  const queue = open();
  expect(
    screen.getByRole("checkbox", { name: "Use prescription queue for this sale" }),
  ).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  const charge = screen.getByRole("button", { name: /Charge TZS/ });
  expect(charge).toBeEnabled();
  fireEvent.click(charge);
  await waitFor(() =>
    expect(state.capture).toHaveBeenCalledWith(
      expect.objectContaining({
        pharmacyId: "business",
        branchId: "branch",
        payload: expect.objectContaining({
          method: "cash",
          items: [expect.objectContaining({ product_id: "rx", quantity: 1 })],
        }),
      }),
    ),
  );
  expect(await screen.findByText("Receipt saved")).toBeInTheDocument();
  expect(queue).not.toHaveBeenCalled();
  expect(state.sound).toHaveBeenCalledWith("add");
  expect(state.sound).toHaveBeenCalledWith("success");
  expect(state.prepare.mock.invocationCallOrder[0]).toBeLessThan(
    state.capture.mock.invocationCallOrder[0]!,
  );
});
it("keeps the queue available as an explicit alternative without creating a direct sale", () => {
  const queue = open();
  fireEvent.click(screen.getByRole("checkbox", { name: "Use prescription queue for this sale" }));
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  expect(
    screen.getByRole("button", { name: "Review prescription in dispensing queue" }),
  ).toBeDisabled();
  expect(screen.getByRole("button", { name: "Attach Rx photo" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open prescription queue →" }));
  expect(queue).toHaveBeenCalledWith([expect.objectContaining({ product_id: "rx", quantity: 1 })]);
  expect(state.capture).not.toHaveBeenCalled();
});
it("lets staff deselect the queue and resets the choice for a new sale", () => {
  open();
  const option = () =>
    screen.getByRole("checkbox", { name: "Use prescription queue for this sale" });
  fireEvent.click(option());
  fireEvent.click(option());
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  expect(screen.getByRole("button", { name: /Charge TZS/ })).toBeEnabled();
  fireEvent.click(option());
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  expect(option()).not.toBeChecked();
});
it("keeps an active shift and sufficient payment required for normal checkout", async () => {
  state.active = false;
  open();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  const entry = screen.getByRole("button", { name: "Open shift to charge" });
  expect(entry).toBeEnabled();
  fireEvent.click(entry);
  expect(await screen.findByText("Inline shift controls")).toBeInTheDocument();
  expect(state.capture).not.toHaveBeenCalled();
});
it("keeps supplier checkout outside the clinical prescription queue", () => {
  open("supplier");
  const card = screen.getByRole("button", { name: "Add Demo RX" });
  expect(card).toHaveTextContent("TZS 1,000");
  expect(card).toHaveTextContent("Stock: 5");
  expect(card.querySelector("img")).toHaveAttribute("src", "/signed-catalogue-photo");
  expect(
    screen.getByRole("region", { name: "Current sale and checkout" }).querySelector("img"),
  ).toHaveAttribute("src", "/signed-catalogue-photo");
  expect(
    screen.queryByRole("checkbox", { name: "Use prescription queue for this sale" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  expect(screen.getByRole("button", { name: /Charge TZS/ })).toBeEnabled();
});

it("uses a pending tone rather than a confirmed-payment tone for queued checkout", async () => {
  state.capture.mockResolvedValueOnce({ id: "operation", status: "pending" });
  open();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  fireEvent.click(screen.getByRole("button", { name: /Charge TZS/ }));
  await screen.findByText("Receipt saved");
  expect(state.sound).toHaveBeenCalledWith("pending");
  expect(state.sound).not.toHaveBeenCalledWith("success");
});
it("plays error feedback for a rejected checkout without a success sound", async () => {
  state.capture.mockRejectedValueOnce(new Error("Saving unavailable"));
  open();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  fireEvent.click(screen.getByRole("button", { name: /Charge TZS/ }));
  await waitFor(() => expect(state.sound).toHaveBeenCalledWith("error"));
  expect(state.sound).not.toHaveBeenCalledWith("success");
  expect(screen.queryByText("Receipt saved")).not.toBeInTheDocument();
});
it("plays a stock-limit error and removal feedback for cart actions", () => {
  open();
  for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  expect(state.sound).toHaveBeenLastCalledWith("error");
  fireEvent.click(screen.getByRole("button", { name: "Less" }));
  expect(state.sound).toHaveBeenLastCalledWith("remove");
});
it("connects the sound toggle and test sound controls in the POS header", async () => {
  open();
  expect(screen.getByRole("button", { name: "POS sounds" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "POS sounds" }));
  expect(state.toggleSound).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Test sound" }));
  await waitFor(() => expect(state.testSound).toHaveBeenCalledOnce());
});

it("plays an error when the server rejects a queued sale for review", async () => {
  state.capture.mockResolvedValueOnce({
    id: "operation",
    status: "review",
    rejectionCode: "PST01",
  });
  open();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  fireEvent.click(screen.getByRole("button", { name: /Charge TZS/ }));
  await screen.findByText("Receipt saved");
  expect(state.sound).toHaveBeenCalledWith("error");
  expect(state.sound).not.toHaveBeenCalledWith("success");
  expect(state.sound).not.toHaveBeenCalledWith("pending");
});

it("retains the current cart while a shift opens and enables charging after its own shift refreshes", async () => {
  state.active = false;
  const client = new QueryClient();
  const content = () => (
    <QueryClientProvider client={client}>
      <PosTab ws={ws} />
    </QueryClientProvider>
  );
  const view = render(content());
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  fireEvent.click(screen.getByRole("button", { name: "Open shift to charge" }));
  expect(await screen.findByText("Inline shift controls")).toBeInTheDocument();
  expect(state.capture).not.toHaveBeenCalled();
  state.active = true;
  view.rerender(content());
  expect(screen.queryByText("Inline shift controls")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Charge TZS 1,000/ })).toBeEnabled();
  expect(state.capture).not.toHaveBeenCalled();
});

it.each([
  ["on_break", "branch", "Resume shift to charge"],
  ["active", "other-branch", "Manage your current shift"],
])("opens shift controls for a %s shift in %s without charging", async (status, branch, label) => {
  state.shiftStatus = status;
  state.shiftBranch = branch;
  open();
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  const action = screen.getByRole("button", { name: label });
  expect(action).toBeEnabled();
  fireEvent.click(action);
  expect(await screen.findByText("Inline shift controls")).toBeInTheDocument();
  expect(state.capture).not.toHaveBeenCalled();
});
it("places supplier mode controls with retail search and sale actions", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PosTab
        ws={{ ...ws, business_type: "supplier" }}
        modeControls={<button>Retail till</button>}
      />
    </QueryClientProvider>,
  );
  const toolbar = screen.getByRole("group", { name: "POS toolbar" });
  expect(toolbar).toContainElement(screen.getByRole("button", { name: "Retail till" }));
  expect(toolbar).toContainElement(screen.getByRole("textbox", { name: "Search products" }));
  expect(toolbar).toContainElement(screen.getByRole("button", { name: "Hold sale" }));
});
it("preserves the supplier retail cart while an incoming sales order occupies checkout", async () => {
  const client = new QueryClient();
  const supplier = { ...ws, business_type: "supplier" as const };
  const view = render(
    <QueryClientProvider client={client}>
      <PosTab ws={supplier} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  fireEvent.click(screen.getByRole("button", { name: "Exact" }));
  view.rerender(
    <QueryClientProvider client={client}>
      <PosTab
        ws={supplier}
        checkoutOverride={
          <section aria-label="Incoming order checkout">Incoming order: 3 units</section>
        }
      />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("region", { name: "Incoming order checkout" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Add Demo RX" })).toBeVisible();
  fireEvent.keyDown(window, { key: "F9" });
  expect(state.capture).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Add Demo RX" }));
  view.rerender(
    <QueryClientProvider client={client}>
      <PosTab ws={supplier} />
    </QueryClientProvider>,
  );
  const charge = screen.getByRole("button", { name: /Charge TZS 1,000/ });
  expect(charge).toBeEnabled();
  fireEvent.click(charge);
  await waitFor(() => expect(state.capture).toHaveBeenCalledTimes(1));
  expect(state.capture).toHaveBeenCalledWith(
    expect.objectContaining({
      payload: expect.objectContaining({
        items: [expect.objectContaining({ product_id: "rx", quantity: 1 })],
      }),
    }),
  );
  client.clear();
});

it("filters the till without removing the sale, then switches payment controls", async () => {
  open();
  fireEvent.click(screen.getByRole("button", { name: "Cosmetics & Personal Care" }));
  expect(screen.queryByRole("button", { name: "Add Demo RX" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pharmaceuticals" }));
  expect(screen.getByRole("button", { name: "Add Demo RX" })).toBeVisible();
  const search = screen.getByRole("textbox", { name: "Search products" });
  fireEvent.change(search, { target: { value: "missing" } });
  fireEvent.click(await screen.findByRole("button", { name: "Clear filters" }));
  expect(search).toHaveValue("");
  const filter = screen.getByRole("button", { name: "In stock only" });
  fireEvent.click(filter);
  expect(filter).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "Add Demo RX" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Scan barcode" }));
  expect(search).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: /Current sale \(1\)/ }));
  const card = screen.getByRole("button", { name: "Card" });
  fireEvent.click(card);
  expect(card).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByLabelText("Transaction reference")).toBeVisible();
  expect(screen.getByRole("button", { name: /Charge TZS 1,000/ })).toBeVisible();
  expect(state.capture).not.toHaveBeenCalled();
});
