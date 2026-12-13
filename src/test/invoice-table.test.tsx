import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import Table01 from "@/components/ui/table-01";
import type { BizDoc } from "@/lib/document-service";
import type { Workspace } from "@/lib/pharmacy-types";

const mock = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(),
  status: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/lib/document-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/document-service")>()),
  DocumentService: { list: mock.list, createDraft: mock.create, setStatus: mock.status },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    products: [],
    batches: [],
    key: (s: string) => [s],
    queryIds: [],
    branch: null,
    ready: true,
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: mock.error } }));
import { DocumentsTab } from "@/components/workspace/DocumentsTab";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("totals numeric amounts and excludes cancelled rows without dropping their records", () => {
  render(
    <Table01
      invoices={[
        { id: "a", number: "INV001", method: "Cash", status: "Paid", amount: 1200.5 },
        {
          id: "b",
          number: "INV002",
          method: "Bank",
          status: "Cancelled",
          amount: 640,
          includeInTotal: false,
        },
      ]}
    />,
  );
  expect(screen.getByText("INV002")).toBeVisible();
  const total = screen.getByText("Total").closest("tr")!;
  expect(total).toHaveTextContent("1,200.5");
  expect(total).not.toHaveTextContent("1,840");
});
it("never populates the live component with demo invoices", () => {
  render(<Table01 />);
  expect(screen.getByText("No invoices yet.")).toBeVisible();
  expect(screen.queryByText("INV001")).not.toBeInTheDocument();
});
function show(docs: BizDoc[] = []) {
  mock.list.mockResolvedValue(docs);
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DocumentsTab
        ws={
          {
            id: "business",
            business_type: "supplier",
            role: "owner",
            status: "active",
          } as Workspace
        }
        initialType="invoice"
      />
    </QueryClientProvider>,
  );
}
it("uses stored invoice IDs and retains preview and permitted editing actions", async () => {
  const doc = {
    id: "persisted-uuid",
    doc_number: "LEGACY-INVOICE-25",
    doc_type: "invoice",
    customer: { name: "Existing customer" },
    payment_info: "Bank transfer",
    status: "draft",
    total: 25000,
    created_at: "2026-12-01T12:00:00Z",
    updated_at: "2026-12-01T12:00:00Z",
  } as BizDoc;
  show([doc]);
  const row = (await screen.findByText("LEGACY-INVOICE-25")).closest("tr")!;
  expect(within(row).getByText("Existing customer")).toBeVisible();
  expect(within(row).getByRole("button", { name: "Preview" })).toBeVisible();
  expect(within(row).getByRole("button", { name: "Edit" })).toBeVisible();
  expect(mock.create).not.toHaveBeenCalled();
});
it("reuses the same server request after a save failure and shows automatic numbering", async () => {
  mock.create
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce("new-uuid");
  show();
  await screen.findByText("No invoices yet.");
  fireEvent.click(screen.getByRole("button", { name: "New Invoice" }));
  const dialog = screen.getByRole("dialog", { name: "New Invoice" });
  expect(within(dialog).getByText(/generated automatically when saved/)).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Create Invoice" }));
  await waitFor(() => expect(mock.error).toHaveBeenCalledWith("Connection interrupted"));
  fireEvent.click(within(dialog).getByRole("button", { name: "Create Invoice" }));
  await waitFor(() => expect(mock.create).toHaveBeenCalledTimes(2));
  expect(mock.create.mock.calls[1]).toEqual(mock.create.mock.calls[0]);
});
