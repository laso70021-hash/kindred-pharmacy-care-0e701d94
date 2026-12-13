import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SupplierProductForm } from "@/components/workspace/SupplierProductForm";
import { EntryForm } from "@/components/workspace/EntryForm";
import type { EntryRow } from "@/lib/entry-model";
import type { Workspace } from "@/lib/pharmacy-types";
import { emptyEnterprise } from "@/lib/enterprise-elite";
import { EnterpriseWorkspace } from "@/components/workspace/EnterpriseWorkspace";
const services = vi.hoisted(() => ({
  save: vi.fn(),
  categories: vi.fn(),
  products: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  EntryService: { save: services.save, categoryChoices: services.categories },
  EnterpriseService: { products: services.products, preview: services.preview },
  WorkspaceService: {},
}));

beforeEach(() => {
  vi.clearAllMocks();
  services.categories.mockResolvedValue([]);
  services.products.mockResolvedValue([]);
  services.save.mockResolvedValue("saved-product");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
});
it("uses the same Close and Save form for a supplier in the Enterprise workspace", async () => {
  const ws = {
    id: "supplier-business",
    business_type: "supplier",
    active_branch_id: "main",
    enterprise: {
      ...emptyEnterprise("supplier-business"),
      active: true,
      features: ["custom_pricing"],
    },
  } as Workspace;
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EnterpriseWorkspace ws={ws} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add product / receive stock" }));
  const dialog = screen.getByRole("dialog", { name: "Add Product" });
  expect(
    within(dialog).queryByRole("button", { name: "Validate & preview" }),
  ).not.toBeInTheDocument();
  fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: "Custom service" } });
  await chooseCategory();
  fireEvent.change(within(dialog).getByRole("combobox", { name: "Type" }), {
    target: { value: "Service" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(services.save).toHaveBeenCalledWith(
      "supplier-business",
      "products",
      expect.objectContaining({
        name: "Custom service",
        category_name: "MEDICINES",
        product_type: "Service",
      }),
    ),
  );
  expect(services.preview).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Add Product" })).not.toBeInTheDocument(),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function chooseCategory(name = "Pharmaceuticals") {
  fireEvent.click(screen.getByRole("combobox", { name: /Category/ }));
  fireEvent.change(screen.getByPlaceholderText("Search categories…"), { target: { value: name } });
  fireEvent.click(await screen.findByRole("option", { name }));
}
it("routes supplier product entry to the five-field form while pharmacy entry keeps its fields", () => {
  const view = render(
    <EntryForm
      module="products"
      businessType="supplier"
      references={{}}
      onClose={() => {}}
      onSave={async () => {}}
    />,
  );
  expect(screen.getByRole("dialog", { name: "Add Product" })).toBeInTheDocument();
  expect(screen.getByLabelText(/Name/)).toBeInTheDocument();
  expect(screen.getByLabelText("Barcode")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: /Type/ })).toHaveValue("Stockable");
  expect(screen.queryByLabelText("SKU")).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Selling price/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "More options" }));
  expect(screen.getByLabelText("SKU")).toBeInTheDocument();
  view.unmount();
  render(
    <EntryForm
      module="products"
      businessType="pharmacy"
      references={{}}
      onClose={() => {}}
      onSave={async () => {}}
    />,
  );
  expect(screen.getByLabelText("SKU")).toBeInTheDocument();
  expect(screen.getByRole("option", { name: "Cosmetics & Personal Care" })).toHaveValue(
    "COSMETICS",
  );
  expect(screen.getByRole("option", { name: "Pharmaceuticals" })).toHaveValue("MEDICINES");
  expect(screen.getByRole("option", { name: "Non-Pharmaceutical Products" })).toHaveValue(
    "NON PHARMACEUTICALS",
  );
  expect(screen.queryByRole("button", { name: "More options" })).not.toBeInTheDocument();
});
it("saves Stockable and Service choices with the selected category and automatic product code", async () => {
  for (const type of ["Stockable", "Service"]) {
    const save = vi.fn(async (_row: EntryRow) => {}),
      close = vi.fn();
    const view = render(<SupplierProductForm references={{}} onClose={close} onSave={save} />);
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Sample " + type } });
    await chooseCategory();
    fireEvent.change(screen.getByRole("combobox", { name: /Type/ }), { target: { value: type } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Sample " + type,
        category_name: "MEDICINES",
        product_type: type,
        min_stock_level: "0",
        unit_of_measurement: "piece",
        selling_price: "0",
        barcode: "",
      }),
    );
    expect(save.mock.calls[0]![0]["sku"]).toMatch(/^AF-[a-f0-9-]{36}$/);
    view.unmount();
  }
});
it("retains every existing price, barcode, product ID, description and stock field on edit", async () => {
  const original = {
    id: "existing-id",
    name: "Existing product",
    sku: "KEEP-001",
    barcode: "123456789",
    category_name: "Local category",
    product_type: "Stockable",
    unit_of_measurement: "box",
    selling_price: "5000",
    cost_price: "3100",
    min_stock_level: "3",
    description: "Keep this description",
    quantity: "8",
    batch_number: "KEEP-BATCH",
    branch_code: "001",
    expiry_date: "2029-12-31",
  };
  const save = vi.fn(async (_row: EntryRow) => {});
  render(
    <SupplierProductForm
      initial={original}
      references={{ branch_code: [{ value: "001", label: "Main" }] }}
      onClose={() => {}}
      onSave={save}
    />,
  );
  fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Updated name" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ ...original, name: "Updated name" }),
    ),
  );
});
it("keeps the form open on failed saves and prevents duplicate submissions", async () => {
  const save = vi.fn(),
    close = vi.fn();
  let reject!: (e: Error) => void;
  save.mockImplementation(
    () =>
      new Promise((_resolve, no) => {
        reject = no;
      }),
  );
  render(
    <SupplierProductForm
      initial={{ name: "Test", category_name: "COSMETICS" }}
      references={{}}
      onClose={close}
      onSave={save}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.submit(screen.getByRole("button", { name: "Saving…" }).closest("form")!);
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Close", { selector: "button" })).toBeDisabled();
  reject(new Error("Not saved"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Not saved");
  expect(close).not.toHaveBeenCalled();
});
it("requires a category and keeps custom categories searchable", async () => {
  const save = vi.fn();
  render(
    <SupplierProductForm
      references={{ category_name: [{ value: "Dental care", label: "Dental care" }] }}
      onClose={() => {}}
      onSave={save}
    />,
  );
  fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Test" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Select a category");
  expect(save).not.toHaveBeenCalled();
  await chooseCategory("Dental care");
  expect(screen.getByRole("combobox", { name: /Category/ })).toHaveTextContent("Dental care");
});
