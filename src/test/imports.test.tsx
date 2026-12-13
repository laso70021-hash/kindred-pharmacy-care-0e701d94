vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: (ws: { active_branch_id?: string | null }) => ({
    branch: ws.active_branch_id ?? "",
    setBranch: vi.fn(),
  }),
}));
vi.mock("@/lib/public-product-images.functions", () => ({ detectPublicProductImages: vi.fn() }));
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { emptyEnterprise, ENTERPRISE_IMPORT_COLUMNS } from "@/lib/enterprise-elite";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportsTab } from "@/components/workspace/ImportsTab";
import type { Workspace } from "@/lib/pharmacy-types";
const suggest = vi.hoisted(() =>
  vi.fn(async () => ({
    category: { id: "category-1", name: "Analgesics" },
    reason: "Matches pain relief products.",
    error: null,
  })),
);
const documents = vi.hoisted(() => ({ read: vi.fn(), start: vi.fn(), analyze: vi.fn() }));
vi.mock("@/lib/covlo-document-reader", () => ({ readCovloDocument: documents.read }));
vi.mock("@/lib/covlo-document.functions", () => ({
  readCovloLegacyDoc: vi.fn(),
  startCovloDocument: documents.start,
  analyzeCovloDocumentSection: documents.analyze,
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/import-suggestions.functions", () => ({
  suggestImportCategory: suggest,
  resolveImportReferences: vi.fn(),
  aiMapImportColumns: vi.fn(),
}));
vi.mock("@/lib/import-photos.functions", () => ({ aiMatchProductPhoto: vi.fn() }));

const service = vi.hoisted(() => ({
  references: vi.fn(async () => ({
    category_name: [{ value: "Analgesics", label: "Analgesics" }],
    supplier_name: [],
  })),
  list: vi.fn(async () => []),
  history: vi.fn(async () => []),
  import: vi.fn(async () => ({ status: "completed", successful_count: 2, failed_count: 0 })),
  save: vi.fn(async () => undefined),
}));
const enterprise = vi.hoisted(() => ({
  products: vi.fn(async () => []),
  preview: vi.fn(),
  commit: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  EntryService: service,
  EnterpriseService: enterprise,
  WorkspaceService: {
    getPlanFeatures: vi.fn(async () => ({ status: "active", plan: {} })),
    getBranches: vi.fn(async () => [
      { id: "branch-1", name: "Main branch", code: "001", is_active: true },
      { id: "branch-2", name: "Second branch", code: "002", is_active: true },
      { id: "branch-3", name: "Inactive branch", code: "003", is_active: false },
    ]),
  },
}));
const ws: Workspace = {
  active_branch_id: "branch-1",
  id: "test-pharmacy",
  name: "Test pharmacy",
  business_type: "pharmacy",
  city: null,
  role: "admin",
  status: "active",
  plan_name: "Essential",
  plan_slug: "essential",
  limits: { max_branches: 1, max_employees: 3 },
  trial_ends_at: null,
  subscription_ends_at: null,
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function openTemplate(assigned = true, role: Workspace["role"] = "owner") {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ImportsTab
        ws={{
          ...ws,
          role,
          enterprise: assigned
            ? { ...emptyEnterprise(ws.id), active: true, features: ["custom_imports"], revision: 1 }
            : null,
        }}
      />
    </QueryClientProvider>,
  );
}
function templateCsv(text: string) {
  const file = new File([""], "template.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", { value: async () => text });
  return file;
}
const headersOf = (label: string) =>
  within(screen.getByRole("table", { name: label }))
    .getAllByRole("columnheader")
    .map((h) => h.textContent);
describe("exact enterprise templates inside Bulk Import", () => {
  function enterSharedStockDetails() {
    fireEvent.change(screen.getByLabelText("Batch No"), { target: { value: "B1" } });
    fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2029-12-31" } });
  }
  it("previews catalogue creation from stock without changing the five source columns", async () => {
    enterprise.preview.mockResolvedValue({
      valid: true,
      revision: 1,
      rows: [
        {
          row: 2,
          product_id: null,
          create_product: true,
          sku: "EL-NEW",
          name: "New medicine",
          code: "C1",
          quantity: 3,
          cost: 100,
          retail: 150,
          total_cost: 300,
          errors: [],
        },
      ],
    });
    openTemplate();
    fireEvent.change(screen.getByRole("combobox", { name: "Import template" }), {
      target: { value: "stock" },
    });
    fireEvent.change(screen.getByLabelText("Enterprise import file"), {
      target: {
        files: [
          templateCsv("Code,Product Name,Buy Price,Sell Price,Quantity\nC1,New medicine,100,150,3"),
        ],
      },
    });
    await screen.findByDisplayValue("New medicine");
    enterSharedStockDetails();
    fireEvent.click(screen.getByRole("checkbox", {name:"Products with matching names are different products identified by their Codes."}));
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    expect(await screen.findByText(/1 new catalogue product will be created/)).toBeInTheDocument();
    expect(screen.getByText("New product")).toBeInTheDocument();
    expect(headersOf("Validated template preview")).toEqual([...ENTERPRISE_IMPORT_COLUMNS.stock]);
    expect(enterprise.preview.mock.calls[0]?.[4]).toMatchObject({keep_distinct_codes:"true"});
    expect(enterprise.commit).not.toHaveBeenCalled();
  });

  it("shows a visible failure, retains the preview and retries with the same key before confirming success", async () => {
    enterprise.preview.mockResolvedValue({ valid: true, revision: 1, rows: [{ row: 2, name: "Sample Product",
      sku: "EL-SAMPLE", code: "", errors: [], cost: null, retail: null, wholesale: null, quantity: null,
      product_id: null, total_cost: null, batch_number: "", expiry_date: "", min_stock: 1, category: "", barcode: "" }] });
    enterprise.commit.mockRejectedValueOnce(new Error("Connection interrupted"))
      .mockResolvedValueOnce({ id: "import-receipt-1", saved: 1 });
    openTemplate();
    fireEvent.change(screen.getByLabelText("Enterprise import file"), { target: { files: [templateCsv(
      "Product Name,Barcode,Category,Min Stock,Type\nSample Product,,,1,Stockable",
    )] } });
    await screen.findByDisplayValue("Sample Product");
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    await screen.findByText(/Nothing has been imported yet/);
    fireEvent.click(screen.getByLabelText(/I reviewed the new and matched products/));
    fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
    const failure = await screen.findByRole("alert");
    expect(failure).toHaveTextContent("Connection interrupted");
    expect(failure).toHaveFocus();
    expect(screen.getByRole("table", { name: "Validated template preview" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
    const success = await screen.findByText("Import successful");
    expect(success.parentElement).toHaveTextContent("1 row(s) saved successfully");
    expect(success.parentElement).toHaveTextContent("import-receipt-1");
    expect(success.parentElement).toHaveFocus();
    expect(screen.queryByRole("table", { name: "Validated template preview" })).not.toBeInTheDocument();
    expect(enterprise.commit.mock.calls[0]).toEqual(enterprise.commit.mock.calls[1]);
  });
  it("reviews a file without a branch and creates a branch through the existing tenant service", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const config = { ...emptyEnterprise(ws.id), active: true, features: ["custom_imports" as const] };
    const view = (branch: string | null) => <QueryClientProvider client={client}>
      <ImportsTab ws={{ ...ws, active_branch_id: branch, enterprise: config }} />
    </QueryClientProvider>;
    const rendered = render(view(null));
    expect(screen.getByRole("button", { name: "Validate & preview" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Enterprise import file"), { target: { files: [templateCsv(
      "Product Name,Barcode,Category,Min Stock,Type\nMy product,1234567890123,,10,Stockable",
    )] } });
    await screen.findByDisplayValue("My product");
    expect(enterprise.preview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add branch" }));
    const code = await screen.findByLabelText("Branch code");
    fireEvent.change(code, { target: { value: "001" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(service.save).toHaveBeenCalledWith(ws.id, "branches", expect.objectContaining({
      name: ws.name, code: "001", is_main: "true", is_active: "true",
    })));
    rendered.rerender(view("branch-1"));
    expect(screen.getByDisplayValue("My product")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Validate & preview" })).toBeEnabled();
    expect(enterprise.commit).not.toHaveBeenCalled();
  });
  it("does not let branch-scoped staff create an organization branch", () => {
    render(<QueryClientProvider client={new QueryClient()}><ImportsTab ws={{ ...ws,
      role: "cashier", active_branch_id: null,
      enterprise: { ...emptyEnterprise(ws.id), active: true, features: ["custom_imports"] },
    }} /></QueryClientProvider>);
    expect(screen.queryByRole("button", { name: "Add branch" })).not.toBeInTheDocument();
    expect(screen.getByText(/Ask your business owner/)).toBeInTheDocument();
    expect(screen.getByLabelText("Enterprise import file")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Validate & preview" })).toBeDisabled();
  });
  it("discards a validation response from a previous branch while keeping the uploaded rows", async () => {
    let finish!: (value: unknown) => void;
    enterprise.preview.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const client = new QueryClient();
    const config = { ...emptyEnterprise(ws.id), active: true, features: ["custom_imports" as const] };
    const view = (branch: string) => <QueryClientProvider client={client}>
      <ImportsTab ws={{ ...ws, active_branch_id: branch, enterprise: config }} />
    </QueryClientProvider>;
    const rendered = render(view("branch-1"));
    fireEvent.change(screen.getByLabelText("Enterprise import file"), { target: { files: [templateCsv(
      "Product Name,Barcode,Category,Min Stock,Type\nMy product,1234567890123,,10,Stockable",
    )] } });
    await screen.findByDisplayValue("My product");
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    await waitFor(() => expect(enterprise.preview).toHaveBeenCalled());
    rendered.rerender(view("branch-2"));
    finish({ valid: true, revision: 1, rows: [] });
    await waitFor(() => expect(screen.getByRole("button", { name: "Validate & preview" })).toBeEnabled());
    expect(screen.queryByRole("table", { name: "Validated template preview" })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("My product")).toBeInTheDocument();
    expect(enterprise.commit).not.toHaveBeenCalled();
  });
  it("keeps non-product standard modules available for assigned businesses", () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ImportsTab
          ws={{
            ...ws,
            enterprise: { ...emptyEnterprise(ws.id), active: true, features: ["custom_imports"] },
          }}
          initialModule="categories"
        />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText("Import template")).toHaveValue("standard");
    expect(screen.getByLabelText(/^Module/)).toHaveValue("categories");
  });
  it("defaults an assigned business to the exact product template for editing and preview", async () => {
    enterprise.preview.mockResolvedValue({
      revision: 1,
      valid: true,
      rows: [
        {
          row: 2,
          product_id: null,
          sku: "internal-generated",
          name: "Sample Product",
          barcode: "1234567890123",
          category: "General",
          min_stock: 10,
          code: "",
          cost: null,
          retail: null,
          wholesale: null,
          quantity: null,
          total_cost: null,
          batch_number: "",
          expiry_date: "",
          errors: [],
        },
      ],
    });
    openTemplate();
    expect(screen.getByLabelText("Import template")).toHaveValue("products");
    expect(headersOf("Template source rows")).toEqual(ENTERPRISE_IMPORT_COLUMNS.products);
    fireEvent.change(screen.getByLabelText("Enterprise import file"), {
      target: {
        files: [
          templateCsv(
            "Product Name,Barcode,Category,Min Stock,Type\nSample Product,1234567890123,General,10,Stockable",
          ),
        ],
      },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Row 2 Product Name")).toHaveValue("Sample Product"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    await screen.findByText("Resolved preview · 1 row");
    expect(headersOf("Validated template preview")).toEqual(ENTERPRISE_IMPORT_COLUMNS.products);
    expect(screen.queryByText("unit_of_measurement")).not.toBeInTheDocument();
    expect(screen.queryByText("selling_price")).not.toBeInTheDocument();
    expect(enterprise.preview).toHaveBeenCalledWith(
      ws.id,
      "branch-1",
      "products",
      [
        {
          "Product Name": "Sample Product",
          Barcode: "1234567890123",
          Category: "General",
          "Min Stock": "10",
          Type: "Stockable",
        },
      ],
      { batch_number: "", expiry_date: "" },
      "custom_imports",
    );
  });
  it("uses only the five stock columns in source and preview", async () => {
    enterprise.preview.mockResolvedValue({
      revision: 1,
      valid: true,
      rows: [
        {
          row: 2,
          product_id: "product",
          sku: "hidden-sku",
          name: "Item",
          barcode: null,
          category: null,
          min_stock: null,
          code: "7",
          cost: 10,
          retail: 20,
          wholesale: 15,
          quantity: 3,
          total_cost: 30,
          batch_number: "B1",
          expiry_date: "2029-12-31",
          errors: [],
        },
      ],
    });
    openTemplate();
    fireEvent.change(screen.getByLabelText("Import template"), { target: { value: "stock" } });
    expect(headersOf("Template source rows")).toEqual(ENTERPRISE_IMPORT_COLUMNS.stock);
    fireEvent.change(screen.getByLabelText("Enterprise import file"), {
      target: {
        files: [templateCsv("Code,Product Name,Buy Price,Sell Price,Quantity\n7,Item,10,20,3")],
      },
    });
    await screen.findByLabelText("Row 2 Code");
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    expect(await screen.findByText(/Enter Batch No and Expiry Date/)).toBeVisible();
    expect(enterprise.preview).not.toHaveBeenCalled();
    enterSharedStockDetails();
    fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
    await screen.findByText("Resolved preview · 1 row");
    expect(enterprise.preview.mock.calls[0]?.[4]).toMatchObject({
      batch_number: "B1",
      expiry_date: "2029-12-31",
    });
    expect(headersOf("Validated template preview")).toEqual(ENTERPRISE_IMPORT_COLUMNS.stock);
    expect(screen.getByRole("button", { name: "Save reviewed records" })).toBeDisabled();
    expect(enterprise.commit).not.toHaveBeenCalled();
  });
  it("allows local review without granting an unassigned business the paid service", async () => {
    openTemplate(false);
    fireEvent.change(screen.getByLabelText("Import template"), { target: { value: "products" } });
    expect(headersOf("Template source rows")).toEqual(ENTERPRISE_IMPORT_COLUMNS.products);
    expect(screen.getByRole("button", { name: "Validate & preview" })).toBeDisabled();
    expect(enterprise.preview).not.toHaveBeenCalled();
  });
  it("routes an administrator upload of the supplied format away from generic field mapping", async () => {
    openTemplate(false, "admin");
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Upload import file"), {
      target: {
        files: [
          templateCsv(
            "Product Name,Barcode,Category,Min Stock,Type\nSample Product,123,General,10,Stockable",
          ),
        ],
      },
    });
    await waitFor(() => expect(screen.getByLabelText("Import template")).toHaveValue("products"));
    await screen.findByLabelText("Row 2 Product Name");
    expect(headersOf("Template source rows")).toEqual(ENTERPRISE_IMPORT_COLUMNS.products);
    expect(screen.queryByText("unit_of_measurement")).not.toBeInTheDocument();
  });
  it("rejects additional columns instead of expanding the selected template", async () => {
    openTemplate();
    fireEvent.change(screen.getByLabelText("Enterprise import file"), {
      target: {
        files: [
          templateCsv(
            "Product Name,Barcode,Category,Min Stock,Type,sku\nSample,123,General,10,Stockable,EXTRA",
          ),
        ],
      },
    });
    await screen.findByText(/Use exactly these columns in this order/);
    expect(headersOf("Template source rows")).toEqual(ENTERPRISE_IMPORT_COLUMNS.products);
  });
});
describe("import category resolution", () => {
  it("removes unit errors immediately after table and assistant corrections without mixing up row drafts", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={ws} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    const file = new File([""], "units.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", {
      value: async () =>
        "name,sku,unit_of_measurement,selling_price\nNifedipine 30 mg,NIF,bad,100\nZinc sulfate 20 mg,ZINC,bad,100",
    });
    fireEvent.change(screen.getByLabelText("Upload import file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview and validate" }));
    expect(await screen.findByLabelText("Fix row 2 unit_of_measurement")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Fix row 3 unit_of_measurement"), {
      target: { value: "Tablet" },
    });
    fireEvent.change(screen.getByLabelText("Row 2 unit_of_measurement"), {
      target: { value: "release tablet" },
    });
    expect(screen.queryByLabelText("Fix row 2 unit_of_measurement")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Fix row 3 unit_of_measurement")).toHaveValue("Tablet");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.queryByText("Afyadawa AI – Import Assistant")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Row 3 unit_of_measurement")).toHaveValue("tablet");
    expect(screen.getByLabelText("Row 2 generic_name")).toHaveValue("Nifedipine 30 mg");
    expect(screen.getByLabelText("Row 2 brand_name")).toHaveValue("Nifedipine 30 mg");
    expect((screen.getByLabelText("Row 2 expiry_date") as HTMLInputElement).value).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(screen.getByRole("button", { name: "Import 2 records" })).toBeEnabled();
    expect(service.import).not.toHaveBeenCalled();
  });
  it("offers AI Fix & Autofill on the datasheet without changing protected values or importing", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={ws} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    const file = new File([""], "products.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", {
      value: async () =>
        "name,sku,unit_of_measurement,cost_price,selling_price,expiry_date,quantity,category_name\nProduct,FIX1,tablet,0,,2030-01-01,7,",
    });
    fireEvent.change(screen.getByLabelText("Upload import file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview and validate" }));
    fireEvent.click(await screen.findByRole("button", { name: "AI Fix & Autofill" }));
    await screen.findByText(/AI Fix & Autofill finished/);
    expect(screen.getByLabelText("Row 2 category_name")).toHaveValue("Analgesics");
    expect(screen.getByLabelText("Row 2 cost_price")).toHaveValue("0");
    expect(screen.getByLabelText("Row 2 selling_price")).toHaveValue("");
    expect(screen.getByLabelText("Row 2 expiry_date")).toHaveValue("2030-01-01");
    expect(screen.getByLabelText("Row 2 quantity")).toHaveValue("7");
    expect(service.import).not.toHaveBeenCalled();
  });
  it.each([
    ["Upload inventory PDF or image", "inventory.pdf", "application/pdf"],
    ["Upload import file", "inventory.jpg", "image/jpeg"],
  ])("extracts a document from %s for verified review", async (picker, name, mime) => {
    documents.read.mockResolvedValue({
      name: "inventory.pdf",
      fingerprint: "a".repeat(64),
      chunks: [{ sources: [{ ref: "p1", text: "Product" }], context: "" }],
      sourceCount: 1,
    });
    documents.start.mockResolvedValue({ id: "review1", revision: 1, chunks: [] });
    documents.analyze.mockResolvedValue({
      id: "review1",
      revision: 2,
      chunks: [
        {
          index: 0,
          analysis: {
            rows: [
              {
                existing_product_id: null,
                source_name: "Product",
                name: "Product",
                sku: "DOC-1",
                generic_name: null,
                brand_name: null,
                dosage_form: null,
                strength: null,
                unit_of_measurement: "BOT",
                packaging: null,
                category_name: null,
                quantity: 0,
                cost_price: null,
                selling_price: null,
                batch_number: null,
                expiry_date: null,
                source_refs: ["p1"],
                suggested_fields: [],
                issues: [],
              },
            ],
          },
        },
      ],
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={ws} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    await waitFor(() =>
      expect(screen.getByLabelText("Upload inventory PDF or image")).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText(picker), {
      target: { files: [new File(["example"], name, { type: mime })] },
    });
    expect(await screen.findByLabelText("Row 2 category_name")).toHaveValue("Analgesics");
    expect(screen.getByLabelText("Row 2 unit_of_measurement")).toHaveValue("bottle");
    expect(screen.getByLabelText("Row 2 selling_price")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Import 1 records" })).toBeDisabled();
    expect(service.import).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Row 2 cost_price"), { target: { value: "200" } });
    fireEvent.change(screen.getByLabelText("Row 2 selling_price"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Row 2 is_prescription_required"), {
      target: { value: "false" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /I checked the extracted/ }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import 1 records" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Import 1 records" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
    await waitFor(() =>
      expect(service.import).toHaveBeenCalledWith(
        "test-pharmacy",
        "products",
        [
          expect.objectContaining({
            sku: "DOC-1",
            cost_price: "200",
            selling_price: "500",
            quantity: "0",
            barcode: "",
            branch_code: "001",
          }),
        ],
        name,
      ),
    );
  });
  it("only applies AI category matches after explicit approval", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={ws} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    const file = new File([""], "products.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", {
      value: async () =>
        "name,sku,unit_of_measurement,selling_price,category_name\nParacetamol,PCM500,tablet,100,Pain Relief",
    });
    fireEvent.change(screen.getByLabelText("Upload import file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview and validate" }));
    fireEvent.click(await screen.findByRole("button", { name: "Suggest category" }));
    fireEvent.change(screen.getByLabelText("Unmatched row details"), {
      target: { value: "Paracetamol tablets for pain relief" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find matching category" }));
    await screen.findByText("Matches pain relief products.");
    expect(suggest).toHaveBeenCalledWith({
      data: {
        pharmacyId: ws.id,
        unmatchedCategory: "Pain Relief",
        details: "Paracetamol tablets for pain relief",
      },
    });
    expect(screen.getByLabelText("Row 2 category_name")).toHaveValue("Pain Relief");
    expect(screen.getByRole("button", { name: "Import 1 records" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Apply to 1 matching rows" }));
    expect(screen.getByLabelText("Row 2 category_name")).toHaveValue("Analgesics");
    expect(screen.getByRole("button", { name: "Import 1 records" })).toBeEnabled();
    expect(service.import).not.toHaveBeenCalled();
  });
  it("unblocks validation and submits all corrected rows through the import service", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={ws} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    const file = new File([""], "products.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", {
      value: async () =>
        "name,sku,unit_of_measurement,selling_price,category_name\nParacetamol,PCM500,tablet,100,Pain Relief\nIbuprofen,IBU200,tablet,200,Pain Relief",
    });
    fireEvent.change(screen.getByLabelText("Upload import file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview and validate" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import 2 records" })).toBeDisabled(),
    );
    fireEvent.change(await screen.findByLabelText("Resolve category_name Pain Relief"), {
      target: { value: "Analgesics" },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import 2 records" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Import 2 records" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
    await screen.findByText("2 records imported. No failed records.");
    expect(service.import).toHaveBeenCalledWith(
      "test-pharmacy",
      "products",
      [
        expect.objectContaining({ sku: "PCM500", category_name: "Analgesics" }),
        expect.objectContaining({ sku: "IBU200", category_name: "Analgesics" }),
      ],
      "products.csv",
    );
  });
  it("blocks product upload until an active branch is selected and uses it in the transactional import", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = render(
      <QueryClientProvider client={client}>
        <ImportsTab ws={{ ...ws, active_branch_id: null }} />
      </QueryClientProvider>,
    );
    await screen.findByText(/Select an active branch/);
    expect(screen.getByLabelText("Upload import file")).toBeDisabled();
    expect(screen.queryByRole("option", { name: "Inactive branch (003)" })).not.toBeInTheDocument();
    page.rerender(
      <QueryClientProvider client={client}>
        <ImportsTab ws={{ ...ws, active_branch_id: "branch-2" }} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
    expect(screen.getByLabelText("Upload import file")).toBeEnabled();
    const file = new File([""], "products.csv", { type: "text/csv" });
    Object.defineProperty(file, "text", {
      value: async () =>
        "name,sku,unit_of_measurement,selling_price,quantity,branch_code,batch_number,expiry_date\nParacetamol,PCM500,tablet,100,5,001,BATCH1,2030-11-30",
    });
    fireEvent.change(screen.getByLabelText("Upload import file"), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole("button", { name: "Preview and validate" }));
    expect(screen.getByLabelText("Row 2 branch_code")).toHaveValue("002");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import 1 records" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Import 1 records" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
    await waitFor(() =>
      expect(service.import).toHaveBeenCalledWith(
        "test-pharmacy",
        "products",
        [expect.objectContaining({ branch_code: "002", quantity: "5", batch_number: "BATCH1" })],
        "products.csv",
      ),
    );
  });
});

const readSheets = vi.hoisted(() => vi.fn());
vi.mock("@/lib/bulk-import.functions", () => ({ bulkImportCommand: readSheets }));
describe.each(["pharmacy", "supplier"] as const)("original %s import picker", (business_type) => {
  it.each(["csv", "tsv", "txt", "xls", "xlsx", "gsheet"])(
    "opens a %s file for mapping",
    async (ext) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <ImportsTab ws={{ ...ws, business_type }} />
        </QueryClientProvider>,
      );
      await waitFor(() => expect(screen.getByLabelText("Upload import file")).toBeEnabled());
      const picker = screen.getByLabelText("Upload import file");
      await waitFor(() => expect(picker).toBeEnabled());
      let file: File;
      if (ext === "xls" || ext === "xlsx") {
        const X = await import("xlsx");
        const book = X.utils.book_new();
        X.utils.book_append_sheet(
          book,
          X.utils.aoa_to_sheet([
            ["name", "quantity"],
            ["Item", "2"],
          ]),
          "Store",
        );
        const bytes = X.write(book, { bookType: ext, type: "array" });
        file = new File([bytes], "stock." + ext);
        Object.defineProperty(file, "arrayBuffer", { value: async () => bytes });
      } else {
        const text =
          ext === "csv"
            ? "name,quantity\nItem,2"
            : ext === "tsv"
              ? "name\tquantity\nItem\t2"
              : ext === "txt"
                ? "name  quantity\nItem  2"
                : JSON.stringify({ doc_id: "abc123" });
        file = new File([text], "stock." + ext);
        Object.defineProperty(file, "text", { value: async () => text });
        readSheets.mockResolvedValue(
          JSON.stringify([{ name: "Store", headers: ["name", "quantity"], rows: [["Item", "2"]] }]),
        );
      }
      fireEvent.change(picker, { target: { files: [file] } });
      await screen.findByText(/Column mapping · 1 rows/);
      if (ext === "gsheet")
        expect(readSheets).toHaveBeenCalledWith({
          data: {
            action: "read-sheets",
            pharmacyId: ws.id,
            branchId: "branch-1",
            url: "https://docs.google.com/spreadsheets/d/abc123",
          },
        });
      expect(service.import).not.toHaveBeenCalled();
    },
  );
});
