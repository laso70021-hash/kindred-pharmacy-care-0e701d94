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
    await screen.findByRole("option", { name: "Warehouse (A)" });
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
});
