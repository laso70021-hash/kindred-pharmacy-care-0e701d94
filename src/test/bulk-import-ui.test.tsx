vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({ branch: "branch", setBranch: vi.fn() }),
}));
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BulkImportTab } from "../components/workspace/BulkImportTab";
import { emptyBulkValues, type BulkJob } from "../lib/bulk-import";
import type { Workspace } from "../lib/pharmacy-types";
const call = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => call }));
vi.mock("../lib/bulk-import.functions", () => ({ bulkImportCommand: () => {} }));
vi.mock("../lib/pharmacy-service", () => ({
  WorkspaceService: {
    getBranches: async () => [{ id: "branch", is_active: true, code: "A", name: "Warehouse" }],
  },
}));
vi.mock("../components/workspace/ImportsTab", () => ({ ImportsTab: () => null }));
vi.mock("ag-grid-react", () => ({ AgGridReact: () => null }));
afterEach(() => {
  cleanup();
  call.mockReset();
});
describe.each(["supplier", "pharmacy"])("bulk review for %s", (type) => {
  it("saves ready products only after explicit confirmation and keeps the pending row", async () => {
    let committed = false,
      started = false;
    const job = {
      id: "job",
      status: "review",
      file_name: "Pasted stock list",
      sheet_names: ["Products"],
      selected_sheet: "Products",
      summary_json: {},
      warnings_json: [],
      committed_at: null,
      undone_at: null,
    } as unknown as BulkJob;
    const values = {
      ...emptyBulkValues("A"),
      name: "Test stock",
      quantity: "4",
      category_name: "General",
      cost_price: "3",
      selling_price: "5",
    };
    const rows = () =>
      ["ready", "missing"].map((id, i) => ({
        id,
        status: committed && i === 0 ? "committed" : "review",
        mode: "new",
        row_index: i,
        revision: 1,
        values_json: { ...values, selling_price: i ? "" : "5" },
        meta_json: {},
        errors_json: {},
      }));
    call.mockImplementation(async ({ data }) => {
      switch (data.action) {
        case "history":
          return JSON.stringify(started ? [job] : []);
        case "start":
          expect(data.pharmacyId).toBe(type);
          started = true;
          return JSON.stringify(job);
        case "enrich":
          return "false";
        case "review":
          return JSON.stringify({
            job,
            rows: rows(),
            headers: [],
            mapping: [],
            sample: [],
            total: 2,
            nextOffset: 2,
            receipts: [],
            categories: ["General"],
            branchCode: "A",
          });
        case "commit":
          committed = true;
          job.status = "partial";
          job.committed_at = new Date().toISOString();
          job.summary_json = { saved: 1 };
          return '{"saved":1}';
        default:
          throw Error("Unexpected action " + data.action);
      }
    });
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <BulkImportTab ws={{ id: type, business_type: type } as Workspace} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(call.mock.calls.some(([args]) => args.data.action === "history")).toBe(true));
    expect(screen.getByText("Drop your stock list here")).toBeInTheDocument();
    expect(screen.queryByText("Try an example")).toBeNull();
    expect(screen.queryByText("supplier_stock_list.jpg")).toBeNull();
    expect(call.mock.calls.every(([arg]) => arg.data.action === "history")).toBe(true);
    fireEvent.click(screen.getByText("Paste text"));
    fireEvent.change(screen.getByLabelText("Stock list"), {
      target: { value: "name,quantity\nTest stock,4" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Read with Covlo" }));
    const button = await screen.findByRole("button", { name: "Import 1 ready rows" });
    expect(committed).toBe(false);
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await screen.findByRole("button", { name: "Undo" });
    expect(screen.getByRole("button", { name: "Import 0 ready rows" })).toBeDisabled();
  });
  it("reopens the linked sheet once in the authorized branch after Google consent", async () => {
    const url = "https://docs.google.com/spreadsheets/d/abc123";
    window.history.replaceState(null, "", "/pharmacy#imports/connected/state123");
    sessionStorage.setItem(
      "bulk-sheet:" + type,
      JSON.stringify({ state: "state123", branch: "branch", url }),
    );
    call.mockImplementation(async ({ data }) => {
      if (data.action === "history") return "[]";
      if (data.action === "google") {
        expect(data).toEqual({ action: "google", pharmacyId: type, branchId: "branch", url });
        return JSON.stringify({ id: "sheet-job" });
      }
      if (data.action === "enrich") return "false";
      if (data.action === "review")
        return JSON.stringify({
          job: {
            id: "sheet-job",
            file_name: "Google Sheet",
            status: "review",
            sheet_names: ["Products"],
            selected_sheet: "Products",
            warnings_json: [],
            summary_json: {},
          },
          rows: [],
          mapping: [],
          sample: [],
          headers: [],
          categories: [],
          receipts: [],
          total: 0,
          nextOffset: 0,
          branchCode: "A",
        });
      throw Error("Unexpected command");
    });
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <BulkImportTab ws={{ id: type, business_type: type } as Workspace} />
      </QueryClientProvider>,
    );
    await screen.findByRole("button", { name: "Replace file" });
    expect(call.mock.calls.filter(([arg]) => arg.data.action === "google")).toHaveLength(1);
    expect(sessionStorage.getItem("bulk-sheet:" + type)).toBeNull();
    expect(location.hash).toBe("#imports");
    window.history.replaceState(null, "", "/");
  });
});
