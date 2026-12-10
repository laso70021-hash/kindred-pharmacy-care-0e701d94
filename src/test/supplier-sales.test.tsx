import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SupplierManualSalesTab } from "@/components/workspace/SupplierManualSalesTab";
import { supplierSaleTotals, type SupplierSaleProduct } from "@/lib/supplier-sales";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  catalog: vi.fn(),
  customers: vi.fn(),
  summary: vi.fn(),
  hold: vi.fn(),
  drafts: vi.fn(),
  sales: vi.fn(),
  payment: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  SupplierSalesService: mocks,
  WholesaleService: { customers: vi.fn() },
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/public-product-images.functions", () => ({ detectPublicProductImages: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "warehouse",
    branches: [{ id: "warehouse", name: "Warehouse", is_active: true }],
    ready: true,
    setBranch: vi.fn(),
  }),
}));
vi.mock("@/lib/offline-sync", () => ({
  isNetworkFailure: (e: Error) => e.message === "Network unavailable",
}));
vi.mock("@/components/workspace/DocumentsTab", () => ({
  DocView: () => <div role="dialog">Saved invoice</div>,
}));
vi.mock("@/components/workspace/PosWorkstation", () => ({
  PosWorkstation: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
const product = {
  id: "product",
  name: "Fixture medicine",
  generic_name: null,
  barcode: null,
  sku: null,
  strength: null,
  retail_price: 118,
  wholesale_price: 100,
  tax_rate: 18,
  tax_inclusive: true,
  available: 3,
  batches: [],
  prescription_required: false,
} as SupplierSaleProduct;
const ws = {
  id: "supplier",
  role: "owner",
  business_type: "supplier",
  status: "active",
  active_branch_id: "warehouse",
} as Workspace;
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  mocks.drafts.mockResolvedValue([]);
  mocks.catalog.mockResolvedValue([
    product,
    { ...product, id: "empty", name: "Empty fixture", available: 0 },
  ]);
  mocks.customers.mockResolvedValue([
    {
      id: "customer",
      full_name: "Fixture pharmacy",
      is_active: true,
      price_category: "wholesale",
      grace_days: 21,
      credit_limit: 1000,
      committed: 0,
      outstanding: 0,
      overdue: 0,
      connected_pharmacy_id: null,
    },
  ]);
  mocks.create.mockResolvedValue("order");
  mocks.summary.mockResolvedValue(null);
  mocks.sales.mockResolvedValue([]);
});

it.each(["cash", "credit"] as const)(
  "shows all products before the first %s selection, then shows the selected cart",
  async (kind) => {
    mount(kind);
    const canvas = screen.getByLabelText("Product canvas");
    await within(canvas).findByText("Fixture medicine");
    expect(within(canvas).getByText("Empty fixture")).toBeVisible();
    fireEvent.click(within(canvas).getByRole("button", { name: "+ Add product" }));
    expect(screen.queryByLabelText("Product canvas")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Quantity Fixture medicine", { exact: true })).toHaveValue(1);
    fireEvent.click(screen.getByRole("button", { name: "Remove Fixture medicine" }));
    expect(screen.getByLabelText("Product canvas")).toBeVisible();
  },
);

it("uses the shared checkout layout with credit terms and submits the partial payment", async () => {
  mount("credit");
  expect(screen.getByLabelText("Product canvas")).toBeInTheDocument();
  const terms = screen.getByRole("complementary", { name: "Supplier checkout" });
  const grace = within(terms).getByLabelText("Grace period (days)");
  expect(within(grace).getByRole("option", { name: "60 days" })).toBeInTheDocument();
  expect(within(grace).getByRole("option", { name: "90 days" })).toBeInTheDocument();
  await selectProduct();
  fireEvent.change(within(terms).getByLabelText("Discount (TZS)"), { target: { value: "10" } });
  fireEvent.change(within(terms).getByLabelText("Paid today (TZS)"), { target: { value: "20" } });
  fireEvent.change(grace, { target: { value: "90" } });
  fireEvent.click(screen.getByRole("button", { name: "Create credit invoice" }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
  expect(mocks.create.mock.calls[0]?.[2]).toMatchObject({
    kind: "credit",
    discount: 10,
    paid: 20,
    grace_days: 90,
  });
});

it("keeps the cash checkout fields and product canvas", async () => {
  mount("cash");
  expect(screen.getByLabelText("Product canvas")).toBeInTheDocument();
  expect(screen.getByLabelText("Amount received (TZS)")).toBeInTheDocument();
  expect(screen.queryByLabelText("Grace period (days)")).not.toBeInTheDocument();
  expect(screen.queryByRole("group", { name: "Credit sale terms" })).not.toBeInTheDocument();
});

it("filters the dropdown live, shows product details and closes on Escape", async () => {
  mount();
  const search = screen.getByRole("combobox", { name: "Search supplier products" });
  expect(search).toHaveAttribute("aria-expanded", "false");
  fireEvent.focus(search);
  await screen.findByText("Fixture medicine");
  expect(
    screen.getByRole("img", { name: "Default product image for Fixture medicine" }),
  ).toBeVisible();
  fireEvent.change(search, { target: { value: "Empty" } });
  const results = screen.getByRole("dialog", { name: "Product search results" });
  expect(within(results).queryByText("Fixture medicine")).not.toBeInTheDocument();
  expect(within(results).queryByText(/Generic:.*SKU:.*Barcode:/)).not.toBeInTheDocument();
  expect(within(results).getByText(/FEFO:.*Available: 0/)).toBeVisible();
  expect(within(results).getByRole("button", { name: "Out of stock" })).toBeDisabled();
  fireEvent.change(search, { target: { value: "No match" } });
  expect(within(results).getByText("No matching products.")).toBeVisible();
  fireEvent.keyDown(search, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "Product search results" })).not.toBeInTheDocument();
});

it.each(["cash", "credit"] as const)(
  "keeps repeated additions on one %s cart line and caps quantity at stock",
  async (kind) => {
    mocks.catalog.mockResolvedValue([product]);
    mount(kind);
    const search = screen.getByRole("combobox", { name: "Search supplier products" });
    fireEvent.focus(search);
    await screen.findByText("Fixture medicine");
    fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
    fireEvent.focus(search);
    fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
    expect(screen.getAllByLabelText("Quantity Fixture medicine", { exact: true })).toHaveLength(1);
    expect(screen.getByLabelText("Quantity Fixture medicine", { exact: true })).toHaveValue(2);
    fireEvent.focus(search);
    fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
    fireEvent.focus(search);
    expect(screen.getByRole("button", { name: "+ Add product" })).toBeDisabled();
    expect(screen.getByLabelText("Quantity Fixture medicine", { exact: true })).toHaveValue(3);
  },
);

it("accepts a hardware barcode scan with Enter and adds the exact product", async () => {
  mocks.catalog.mockResolvedValue([{ ...product, barcode: "1234567890123" }]);
  mount();
  const search = await screen.findByRole("combobox", { name: "Search supplier products" });
  fireEvent.focus(search);
  await screen.findByText("Fixture medicine");
  fireEvent.change(search, { target: { value: "1234567890123" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(screen.getByLabelText("Quantity Fixture medicine", { exact: true })).toHaveValue(1);
  expect(search).toHaveValue("");
});

it.each(["cash", "credit"] as const)(
  "updates %s quantities with explicit controls and respects available stock",
  async (kind) => {
    mount(kind);
    await selectProduct();
    const quantity = screen.getByLabelText("Quantity Fixture medicine", { exact: true });
    const increase = screen.getByRole("button", {
      name: "Increase Quantity Fixture medicine",
    });
    const decrease = screen.getByRole("button", { name: "Decrease Quantity Fixture medicine" });
    expect(decrease).toBeDisabled();
    fireEvent.click(increase);
    expect(quantity).toHaveValue(2);
    expect(
      within(screen.getByRole("row", { name: /Fixture medicine/ })).getByText("200"),
    ).toBeVisible();
    fireEvent.click(decrease);
    expect(quantity).toHaveValue(1);
    fireEvent.change(quantity, { target: { value: "99" } });
    fireEvent.blur(quantity);
    expect(quantity).toHaveValue(3);
    expect(increase).toBeDisabled();
    expect(screen.getByRole("row", { name: /Fixture medicine/ })).toHaveTextContent(
      "Stock limit reached",
    );
  },
);

it("records a partial credit payment and safely retries after an uncertain response", async () => {
  mocks.sales.mockResolvedValue([
    {
      order_id: "credit-order",
      order_number: "SO-CREDIT",
      status: "confirmed",
      customer_id: "customer",
      customer_name: "Fixture pharmacy",
      kind: "credit",
      due_date: "2000-01-01",
      accepted: true,
      counter: false,
      created_at: new Date().toISOString(),
      invoice: { id: "invoice", doc_number: "SI-CREDIT", total: 500 },
      paid: 100,
      payments: [],
    },
  ]);
  mocks.payment
    .mockRejectedValueOnce(new Error("Network unavailable"))
    .mockResolvedValue("payment");
  mount("credit");
  fireEvent.click(screen.getByRole("button", { name: "Tracking" }));
  await screen.findByText("SI-CREDIT");
  expect(
    within(screen.getByRole("row", { name: /SI-CREDIT/ })).getByText(/Partial Paid/),
  ).toBeInTheDocument();
  expect(screen.getByText("Overdue", { exact: true })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
  const modal = screen.getByRole("dialog", { name: "Record invoice payment" });
  fireEvent.change(within(modal).getByLabelText("Amount paid (TZS)"), { target: { value: "150" } });
  fireEvent.click(within(modal).getByRole("button", { name: "Confirm payment" }));
  const retry = await within(modal).findByRole("button", {
    name: "Retry / confirm previous payment",
  });
  expect(within(modal).getByLabelText("Amount paid (TZS)")).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(mocks.payment).toHaveBeenCalledTimes(2));
  expect(mocks.payment.mock.calls[1]).toEqual(mocks.payment.mock.calls[0]);
  expect(mocks.payment.mock.calls[0]?.slice(0, 4)).toEqual(["credit-order", 150, "cash", ""]);
  expect(mocks.create).not.toHaveBeenCalled();
});
afterEach(cleanup);
function mount(kind: "cash" | "credit" = "cash") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SupplierManualSalesTab ws={ws} kind={kind} />
    </QueryClientProvider>,
  );
  return client;
}
async function selectProduct() {
  fireEvent.focus(screen.getByRole("combobox", { name: "Search supplier products" }));
  await screen.findByText("Fixture medicine");
  fireEvent.click(screen.getByRole("button", { name: "+ Add product" }));
  fireEvent.change(screen.getByLabelText("Customer", { exact: true }), {
    target: { value: "customer" },
  });
}
it("calculates inclusive, exclusive and proportionally discounted product tax", () => {
  expect(
    supplierSaleTotals([{ product_id: "product", quantity: 2 }], [product], "retail", 0),
  ).toEqual({ subtotal: 200, tax: 36, total: 236 });
  expect(
    supplierSaleTotals([{ product_id: "product", quantity: 2 }], [product], "retail", 20),
  ).toEqual({ subtotal: 200, tax: 32.4, total: 212.4 });
  expect(
    supplierSaleTotals(
      [{ product_id: "product", quantity: 1, unit_price: 100 }],
      [{ ...product, tax_inclusive: false }],
      "retail",
      10,
    ),
  ).toEqual({ subtotal: 100, tax: 16.2, total: 106.2 });
});
it("blocks unavailable stock and submits a business sale without patient prompts", async () => {
  mocks.catalog.mockResolvedValue([
    { ...product, prescription_required: true },
    { ...product, id: "empty", name: "Empty fixture", available: 0 },
  ]);
  mount();
  await selectProduct();
  fireEvent.focus(screen.getByRole("combobox", { name: "Search supplier products" }));
  expect(screen.getByRole("button", { name: "Out of stock" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Scan barcode" })).not.toBeInTheDocument();
  expect(screen.queryByText(/Prescription verification required/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("checkbox", { name: /Prescription requirements verified/ }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Amount received (TZS)"), { target: { value: "120" } });
  fireEvent.click(screen.getByRole("button", { name: "Complete sale & open invoice" }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
  expect(mocks.create.mock.calls[0]?.slice(0, 3)).toMatchObject([
    "supplier",
    "warehouse",
    {
      customer_id: "customer",
      kind: "cash",
      paid: 100,
      tendered: 120,
      items: [{ product_id: "product", quantity: 1 }],
    },
  ]);
});
it("retries uncertain submissions with the same request key and frozen payload", async () => {
  mocks.create.mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValue("order");
  mount();
  await selectProduct();
  fireEvent.change(screen.getByLabelText("Amount received (TZS)"), { target: { value: "100" } });
  fireEvent.click(screen.getByRole("button", { name: "Complete sale & open invoice" }));
  const retry = await screen.findByRole("button", { name: "Retry / confirm previous submission" });
  expect(screen.getByLabelText("Quantity Fixture medicine", { exact: true })).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2));
  expect(mocks.create.mock.calls[1]).toEqual(mocks.create.mock.calls[0]);
});
it.each(["cash", "credit"] as const)(
  "resumes %s from the canvas with the saved customer and quantities and retries the same order",
  async (kind) => {
    const saved = {
      customer_id: "customer",
      kind,
      category: "wholesale" as const,
      items: [
        { product_id: "product", quantity: 2 },
        { product_id: "second", quantity: 3 },
      ],
      discount: 0,
      paid: 100,
      tendered: 500,
      method: "cash",
      reference: "held-reference",
      grace_days: 21,
      counter: false,
      rx_checked: false,
      note: "Held note",
    };
    mocks.catalog.mockResolvedValue([
      product,
      { ...product, id: "second", name: "Second medicine" },
    ]);
    mocks.drafts.mockResolvedValue([
      { id: "held", revision: 4, updated_at: new Date().toISOString(), payload: saved },
    ]);
    mocks.create.mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValue("order");
    mount(kind);
    fireEvent.click(screen.getByRole("button", { name: "Draft Orders" }));
    const canvas = screen.getByRole("region", { name: "Draft Orders" });
    expect(screen.queryByRole("dialog", { name: "Draft Orders" })).not.toBeInTheDocument();
    fireEvent.click(await within(canvas).findByRole("button", { name: "Resume" }));
    expect(screen.queryByRole("region", { name: "Draft Orders" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Customer", { exact: true })).toHaveValue("customer");
    expect(await screen.findByLabelText("Quantity Fixture medicine", { exact: true })).toHaveValue(
      2,
    );
    expect(screen.getByLabelText("Quantity Second medicine", { exact: true })).toHaveValue(3);
    fireEvent.click(
      screen.getByRole("button", {
        name: kind === "cash" ? "Complete sale & open invoice" : "Create credit invoice",
      }),
    );
    const retry = await screen.findByRole("button", {
      name: "Retry / confirm previous submission",
    });
    expect(mocks.create.mock.calls[0]?.[2]).toMatchObject({
      customer_id: saved.customer_id,
      items: saved.items,
      draft_id: "held",
      draft_revision: 4,
    });
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2));
    expect(mocks.create.mock.calls[1]).toEqual(mocks.create.mock.calls[0]);
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: kind === "cash" ? "Complete sale & open invoice" : "Create credit invoice",
        }),
      ).toBeDisabled(),
    );
  },
);

it("holds a cart on the server without creating an order or moving inventory", async () => {
  mocks.hold.mockResolvedValue({ id: "draft", revision: 1 });
  mount("credit");
  await selectProduct();
  fireEvent.click(screen.getByRole("button", { name: "Save draft order" }));
  await waitFor(() => expect(mocks.hold).toHaveBeenCalledOnce());
  expect(mocks.create).not.toHaveBeenCalled();
});
