import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { validateSmartRows } from "@/lib/smart-import";
import { documentStartInput, productProposalSchema } from "@/lib/covlo-documents";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({
  parse: vi.fn(),
  autofill: vi.fn(),
  validate: vi.fn(),
  commit: vi.fn(),
  read: vi.fn(),
  start: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/smart-import.functions", () => ({
  parseSmartImport: mocks.parse,
  autofillSmartImport: mocks.autofill,
  validateSmartImport: mocks.validate,
  commitSmartImport: mocks.commit,
}));
vi.mock("@/lib/smart-import-task.functions", () => ({
  getSmartImportMemory: vi.fn().mockResolvedValue([]),
  rememberSmartImportTask: vi.fn(),
  forgetSmartImportTask: vi.fn(),
  planSmartImportTask: vi.fn().mockResolvedValue({ operations: [], unresolved: [] }),
}));
vi.mock("@/lib/covlo-document-reader", () => ({
  DOCUMENT_ACCEPT: ".pdf,.png",
  readCovloDocument: mocks.read,
}));
vi.mock("@/lib/covlo-document.functions", () => ({
  startCovloDocument: mocks.start,
  readCovloLegacyDoc: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: {
    getBranches: async () => [
      { id: "00000000-0000-4000-8000-000000000002", name: "Main", code: "MAIN", is_active: true },
    ],
  },
}));
vi.mock("@/components/workspace/DataMapBusinessCanvas", () => ({
  DataMapBusinessCanvas: () => null,
}));
import SmartImport from "@/components/workspace/SmartImport";
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("Smart Import review flow", () => {
  it.each(["pdf", "png"])(
    "automatically extracts %s through the strict document API into the review sheet without importing",
    async (extension) => {
      const row = productProposalSchema.parse({
        existing_product_id: null,
        source_name: "Product tabs (100)",
        name: "Product tabs (100)",
        sku: "PRODUCT",
        generic_name: null,
        brand_name: null,
        dosage_form: null,
        strength: null,
        unit_of_measurement: "tablet",
        packaging: null,
        category_name: null,
        quantity: 5,
        cost_price: 0,
        selling_price: 5,
        batch_number: null,
        expiry_date: null,
        source_refs: ["p1"],
        suggested_fields: [],
        issues: [],
      });
      mocks.read.mockResolvedValue({
        name: `source.${extension}`,
        fingerprint: "a".repeat(64),
        chunks: [{ sources: [{ ref: "p1", text: "Product" }], context: "" }],
        sourceCount: 1,
      });
      mocks.start.mockImplementation(async ({ data }) => {
        documentStartInput.parse(data);
        return { id: "review1", revision: 1, chunks: [] };
      });
      mocks.parse.mockResolvedValue({
        id: "review1",
        revision: 2,
        chunks: [{ index: 0, analysis: { document_type: "inventory", rows: [row] } }],
      });
      mocks.autofill.mockImplementation(async ({ data }) => ({
        rows: data.rows.map((row: Record<string, string>) => ({
          ...row,
          description: "Original product wording",
        })),
        evidence: [
          {
            row: 2,
            field: "description",
            original: "",
            value: "Original product wording",
            source: "source",
          },
        ],
        warnings: ["Row 2: several TMDA records match; supplied values were preserved."],
        issues: [],
      }));
      mocks.validate.mockImplementation(async ({ data }) => ({
        ...validateSmartRows(data.rows, [], {}, "MAIN", data.mode),
        cellHints: [
          {
            generic_name: {
              kind: "suggested",
              reason: "Multiple catalogue variants",
              candidates: ["Candidate ingredient"],
              source: "TMDA reference",
            },
          },
        ],
      }));
      mocks.commit.mockResolvedValue({ status: "completed", successful_count: 1 });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <SmartImport
            autoPrepare
            ws={
              {
                id: "00000000-0000-4000-8000-000000000001",
                active_branch_id: "00000000-0000-4000-8000-000000000002",
              } as Workspace
            }
          />
        </QueryClientProvider>,
      );
      await waitFor(() => expect(screen.getByLabelText("Smart Import files")).toBeEnabled());
      fireEvent.change(screen.getByLabelText("Smart Import files"), {
        target: {
          files: [
            new File(["x"], `source.${extension}`, {
              type: extension === "pdf" ? "application/pdf" : "image/png",
            }),
          ],
        },
      });
      await screen.findByLabelText("Smart row 1 description");
      expect(mocks.start.mock.calls[0]?.[0].data).not.toHaveProperty("mode");
      await waitFor(() => expect(screen.queryByText(/AI Fix: /)).not.toBeInTheDocument());
      expect(screen.getAllByRole("columnheader")).toHaveLength(22);
      expect(screen.getByLabelText("Smart row 1 generic_name")).toHaveValue("");
      expect(screen.getByLabelText("Smart row 1 generic_name")).toHaveAttribute(
        "placeholder",
        "Suggested: Candidate ingredient",
      );
      expect(screen.getByLabelText("Smart row 1 cost_price")).toHaveValue("0");
      expect(screen.getByLabelText("Smart row 1 selling_price")).toHaveValue("5");
      expect(screen.getByLabelText("Smart row 1 expiry_date")).toHaveValue("");
      expect(screen.getByRole("button", { name: "Import 1 selected products" })).toBeDisabled();
      fireEvent.change(screen.getByLabelText("Smart Import operation"), {
        target: { value: "catalogue" },
      });
      await waitFor(() => expect(screen.getByText("1 validation issues")).toBeInTheDocument());
      expect(screen.getByLabelText("Smart row 1 quantity")).toHaveValue("5");
      expect(screen.getByLabelText("Smart row 1 expiry_date")).toHaveValue("");
      fireEvent.click(
        screen.getByRole("button", { name: "Restrict unknown items pending pharmacist review" }),
      );
      await waitFor(() => expect(screen.getByText("0 validation issues")).toBeInTheDocument());
      expect(screen.getByLabelText("Smart row 1 is_prescription_required")).toHaveValue("true");
      expect(
        (screen.getByLabelText("Smart row 1 description") as HTMLInputElement).value,
      ).toContain("Temporary store prescription restriction");
      // Editing alone must refresh readiness without a blur or manual Validate click.
      fireEvent.change(screen.getByLabelText("Smart row 1 selling_price"), {
        target: { value: "" },
      });
      await waitFor(() => expect(screen.getByText("1 validation issues")).toBeInTheDocument());
      expect(screen.getByRole("region", { name: "Import readiness" })).toHaveTextContent(
        "Selling price",
      );
      expect(screen.getByRole("button", { name: "Import 1 selected products" })).toBeDisabled();
      fireEvent.change(screen.getByLabelText("Smart row 1 selling_price"), {
        target: { value: "5" },
      });
      await waitFor(() => expect(screen.getByText("0 validation issues")).toBeInTheDocument());
      expect(screen.getByRole("region", { name: "Import readiness" })).toHaveTextContent(
        "confirm your review",
      );
      fireEvent.click(screen.getByRole("checkbox", { name: /I verified the selected rows/ }));
      expect(screen.getByText(/several TMDA records match/)).toBeInTheDocument();
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByRole("button", { name: "Import 1 selected products" })).toBeEnabled();
      mocks.validate.mockRejectedValueOnce(new Error("Validation connection interrupted"));
      fireEvent.click(screen.getByRole("button", { name: "Validate" }));
      await waitFor(() =>
        expect(screen.getByRole("region", { name: "Import readiness" })).toHaveTextContent(
          "Validation connection interrupted",
        ),
      );
      expect(screen.getByRole("button", { name: "Import 1 selected products" })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Validate" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Import 1 selected products" })).toBeEnabled(),
      );
      fireEvent.click(screen.getByRole("button", { name: "Import 1 selected products" }));
      expect(mocks.commit).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Confirm import" }));
      await waitFor(() =>
        expect(mocks.commit).toHaveBeenCalledWith({
          data: expect.objectContaining({
            confirmed: true,
            mode: "catalogue",
            rows: [
              expect.objectContaining({
                cost_price: "0",
                selling_price: "5",
                quantity: "5",
                branch_code: "MAIN",
              }),
            ],
          }),
        }),
      );
      await screen.findByText("1 records imported. 0 rows were excluded.");
      expect(screen.queryByText(/several TMDA records match/)).toBeNull();
      expect(screen.queryByText("File errors")).toBeNull();
    },
  );
  it("shows the actual filename and API failure instead of blaming an unreadable image", async () => {
    mocks.read.mockResolvedValue({
      name: "upload.pdf",
      fingerprint: "b".repeat(64),
      chunks: [{ sources: [{ ref: "p1", text: "Products" }], context: "" }],
      sourceCount: 1,
    });
    mocks.start.mockRejectedValue(new Error("AI access denied for the selected branch"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SmartImport
          ws={
            {
              id: "00000000-0000-4000-8000-000000000001",
              active_branch_id: "00000000-0000-4000-8000-000000000002",
            } as Workspace
          }
        />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Smart Import files")).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Smart Import files"), {
      target: { files: [new File(["x"], "upload.pdf")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Read and prepare data" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "upload.pdf: AI access denied for the selected branch",
    );
    expect(
      screen.queryByText("No inventory rows found. Check the file or capture a clearer image."),
    ).not.toBeInTheDocument();
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Read and prepare data" })).toBeEnabled();
  });
});
