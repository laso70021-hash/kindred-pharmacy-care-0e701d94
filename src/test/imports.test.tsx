vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: (ws: { active_branch_id?: string | null }) => ({
    branch: ws.active_branch_id ?? "",
    setBranch: vi.fn(),
  }),
}));
vi.mock("@/lib/public-product-images.functions", () => ({ detectPublicProductImages: vi.fn() }));
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
}));
vi.mock("@/lib/pharmacy-service", () => ({
  EntryService: service,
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
