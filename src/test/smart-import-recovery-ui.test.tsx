import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
vi.mock("@/components/workspace/DataMapBusinessCanvas", () => ({
  DataMapBusinessCanvas: () => null,
}));
import { validateSmartRows } from "@/lib/smart-import";
import { readSmartDraft, smartDraftKey, writeSmartDraft } from "@/lib/smart-import-draft";
const uid = "00000000-0000-4000-8000-000000000001",
  pid = "00000000-0000-4000-8000-000000000002",
  bid = "00000000-0000-4000-8000-000000000003";
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: {
    getBranches: async () => [
      { id: "00000000-0000-4000-8000-000000000003", name: "Main", code: "MAIN", is_active: true },
    ],
  },
}));
vi.mock("@/lib/smart-import-task.functions", () => ({
  getSmartImportMemory: vi.fn().mockResolvedValue([]),
  rememberSmartImportTask: vi.fn(),
  forgetSmartImportTask: vi.fn(),
  planSmartImportTask: vi.fn(),
}));
vi.mock("@/lib/smart-import.functions", () => ({
  parseSmartImport: vi.fn(),
  autofillSmartImport: vi.fn(),
  commitSmartImport: vi.fn(),
  validateSmartImport: async ({ data }: { data: { rows: Record<string, string>[] } }) => {
    const { autofillInventoryRows, createInventorySkuAllocator } =
      await import("@/lib/inventory-import");
    const { planCellCompletion } = await import("@/lib/smart-cell-completion");
    const completion = planCellCompletion(
      data.rows,
      autofillInventoryRows(data.rows, [], {}, createInventorySkuAllocator([])),
      [],
      {},
      {
        version: 1,
        medicines: [],
        publications: [],
        registryTotal: 0,
        retrievedAt: "",
        coverageNote: "",
      },
      "MAIN",
    );
    return {
      ...validateSmartRows(completion.rows, [], {}, "MAIN"),
      cellHints: completion.hints,
      completionEvidence: completion.evidence,
    };
  },
}));
vi.mock("@/lib/covlo-document.functions", () => ({
  startCovloDocument: vi.fn(),
  readCovloLegacyDoc: vi.fn(),
}));
import SmartImport from "@/components/workspace/SmartImport";
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
it("shows reasons in empty cells and rechecks a changed identity without losing source zeroes", async () => {
  const key = smartDraftKey(uid, pid, bid);
  writeSmartDraft(sessionStorage, key, {
    rows: [
      {
        name: "Old 500 mg capsules",
        strength: "500 mg",
        dosage_form: "Capsule",
        cost_price: "0",
        quantity: "0",
        selling_price: "0",
      },
    ],
    ownedCells: { "0:strength": "500 mg", "0:dosage_form": "Capsule" },
    changes: [],
    sources: ["scan.pdf"],
    excluded: [],
    mode: "receive",
    task: "",
    operations: [],
    updatedAt: new Date().toISOString(),
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SmartImport ws={{ id: pid, active_branch_id: bid } as Workspace} />
    </QueryClientProvider>,
  );
  expect(await screen.findByLabelText("Smart row 1 packaging")).toHaveAttribute(
    "placeholder",
    "Pack size unavailable",
  );
  expect(screen.getByText("Batch expiry unavailable")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Smart row 1 name"), {
    target: { value: "New 250 mg tablets" },
  });
  expect(screen.getByLabelText("Smart row 1 strength")).toHaveValue("");
  await waitFor(() => expect(screen.getByLabelText("Smart row 1 strength")).toHaveValue("250 mg"));
  expect(screen.getByLabelText("Smart row 1 dosage_form")).toHaveValue("Tablet");
  expect(screen.getByLabelText("Smart row 1 cost_price")).toHaveValue("0");
  expect(screen.getByLabelText("Smart row 1 quantity")).toHaveValue("0");
  expect(screen.getByLabelText("Smart row 1 selling_price")).toHaveValue("0");
  expect(readSmartDraft(sessionStorage, key)?.ownedCells?.["0:strength"]).toBe("250 mg");
});
it("recovers user edits after remount and requires fresh review, while Start over removes the draft", async () => {
  const key = smartDraftKey(uid, pid, bid);
  writeSmartDraft(sessionStorage, key, {
    rows: [
      {
        name: "User entry",
        sku: "USER",
        cost_price: "1",
        selling_price: "25",
        unit_of_measurement: "box",
        min_stock_level: "0",
        is_active: "true",
        is_prescription_required: "false",
        quantity: "0",
      },
    ],
    changes: [],
    sources: ["source.pdf"],
    excluded: [],
    mode: "receive",
    task: "",
    operations: [],
    updatedAt: new Date().toISOString(),
  });
  const mount = () =>
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <SmartImport ws={{ id: pid, active_branch_id: bid } as Workspace} />
      </QueryClientProvider>,
    );
  const first = mount();
  expect(await screen.findByLabelText("Smart row 1 selling_price")).toHaveValue("25");
  fireEvent.change(screen.getByLabelText("Smart row 1 selling_price"), { target: { value: "30" } });
  await waitFor(() =>
    expect(readSmartDraft(sessionStorage, key)?.rows[0]?.["selling_price"]).toBe("30"),
  );
  first.unmount();
  mount();
  expect(await screen.findByLabelText("Smart row 1 selling_price")).toHaveValue("30");
  expect(screen.getByRole("checkbox", { name: /I verified the selected rows/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  expect(sessionStorage.getItem(key)).toBeNull();
  expect(screen.getByLabelText("Smart Import files")).toBeInTheDocument();
});
