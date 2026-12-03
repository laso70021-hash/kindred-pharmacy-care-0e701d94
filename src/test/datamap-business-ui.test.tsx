import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({
  begin: vi.fn(),
  analyze: vi.fn(),
  correct: vi.fn(),
  archive: vi.fn(),
  inspect: vi.fn(),
  insights: vi.fn(),
  status: vi.fn(),
  read: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "user" } }) }));
vi.mock("@/lib/covlo-document.functions", () => ({
  readCovloLegacyDoc: vi.fn(),
  documentReviewAction: vi.fn(),
}));
vi.mock("@/lib/datamap-business.functions", () => ({
  beginBusinessDocument: mocks.begin,
  analyzeBusinessSection: mocks.analyze,
  correctBusinessDocument: mocks.correct,
  archiveBusinessDocument: mocks.archive,
  inspectBusinessDocument: mocks.inspect,
  analyzeBusinessInsights: mocks.insights,
  setBusinessDocumentStatus: mocks.status,
}));
vi.mock("@/lib/covlo-document-reader", () => ({
  DOCUMENT_ACCEPT: ".pdf",
  readCovloDocument: mocks.read,
}));
vi.mock("@/lib/pharmacy-service", () => ({
  DataMapBusinessService: {
    reviews: async () => [],
    archives: async () => [],
    versions: async () => [],
    uploadOriginal: mocks.upload,
  },
}));
import { DataMapBusinessCanvas } from "@/components/workspace/DataMapBusinessCanvas";
const analysis = {
  document_type: "sales_report",
  purpose: "Historical sales performance",
  summary: "Valid monthly sales report",
  reporting_period: { starts_on: "2026-11-01", ends_on: "2026-11-30" },
  branch_name: "Source branch",
  currency: "TZS",
  revenue: 100,
  order_count: 2,
  revenue_basis: "net_sales_excluding_tax",
  records: [
    {
      section: "Employee performance",
      fields: [
        { key: "Employee", value: "Source employee" },
        { key: "Revenue", value: "100" },
      ],
      source_refs: ["p1"],
    },
  ],
  mappings: [],
  warnings: [],
  accounted_sources: ["p1"],
};
const review = {
  id: "review",
  business_revision: 0,
  status: "draft",
  expected_chunks: 1,
  original_path: "private/original",
  file_name: "report.pdf",
  branch_id: "branch",
  business_payload: { sections: [], working: null },
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({
    name: "report.pdf",
    fingerprint: "a".repeat(64),
    chunks: [{ sources: [{ ref: "p1", text: "Monthly sales performance" }], context: "" }],
    sourceCount: 1,
  });
  mocks.begin.mockResolvedValue(review);
  mocks.upload.mockResolvedValue(undefined);
  mocks.status.mockResolvedValue({ saved: true });
  mocks.analyze.mockResolvedValue({
    ...review,
    business_revision: 1,
    business_payload: { sections: [{ index: 0, hash: "h", analysis }], working: analysis },
  });
  mocks.inspect.mockResolvedValue({
    duplicate: null,
    overlaps: [],
    overlapCount: 0,
    comparison: null,
    reason: "Confirm reporting scope",
    destination: {
      label: "Sales Performance Reports",
      tab: "sales-reports/overview",
      table: "datamap_business_reports",
    },
    schema: {},
  });
  mocks.archive.mockResolvedValue({
    id: "archive",
    duplicate: false,
    destination: "sales-reports/overview",
  });
});
afterEach(cleanup);
function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DataMapBusinessCanvas
        ws={
          {
            id: "business",
            name: "Actual business",
            role: "owner",
            status: "active",
            active_branch_id: "branch",
          } as Workspace
        }
      />
    </QueryClientProvider>,
  );
}
async function upload() {
  fireEvent.change(screen.getByLabelText("Upload business documents"), {
    target: { files: [new File(["source"], "report.pdf", { type: "application/pdf" })] },
  });
  await screen.findByText("Valid monthly sales report");
}
it("classifies a valid sales report, previews employee data and recommends Sales without an inventory error", async () => {
  mount();
  await upload();
  expect(
    screen.getByText("Destination recommended: Sales Performance Reports"),
  ).toBeInTheDocument();
  expect(screen.getByDisplayValue("Source employee")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(mocks.upload).toHaveBeenCalledOnce();
  expect(mocks.archive).not.toHaveBeenCalled();
});
it("requires explicit confirmation before saving only a historical record", async () => {
  mount();
  await upload();
  const save = screen.getByRole("button", { name: "Save historical document" });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByLabelText(/authorize saving a separate historical record/));
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await waitFor(() =>
    expect(mocks.archive).toHaveBeenCalledWith({
      data: { reviewId: "review", expected: 1, confirmed: true },
    }),
  );
  expect(await screen.findByText(/Transactional records created: 0/)).toBeInTheDocument();
});
it("shows permission restriction as an authorization state rather than calling a report invalid", async () => {
  mocks.analyze.mockRejectedValue(new Error("Missing permission: documents.analyze"));
  mount();
  fireEvent.change(screen.getByLabelText("Upload business documents"), {
    target: { files: [new File(["source"], "report.pdf", { type: "application/pdf" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("documents.analyze");
  expect(screen.getByText("Permission restricted")).toBeInTheDocument();
  expect(mocks.archive).not.toHaveBeenCalled();
});
