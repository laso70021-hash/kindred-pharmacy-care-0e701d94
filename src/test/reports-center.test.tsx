import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const api = vi.hoisted(() => ({
  generate: vi.fn(),
  list: vi.fn(),
  load: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/lib/sales-intelligence.functions", () => ({
  generateIntelligenceReport: api.generate,
  listIntelligenceReports: api.list,
  loadIntelligenceReport: api.load,
}));
vi.mock("@/components/workspace/download-intelligence-pdf", () => ({
  downloadIntelligencePdf: api.download,
}));
vi.mock("@/components/workspace/PdfReportCanvas", () => ({
  PdfReportCanvas: () => <div>Authorized report canvas</div>,
}));
import { ReportsCenter } from "@/components/workspace/ReportsCenter";
import type { Workspace } from "@/lib/pharmacy-types";
const ws = { id: "tenant" } as Workspace;
const report = {
  id: "report",
  kind: "sales-ranking",
  theme: "light-navy",
  filters: { starts_on: "2026-11-01", ends_on: "2026-11-30" },
  source: { staff: [], shifts: [] },
};
beforeEach(() => {
  vi.resetAllMocks();
  api.generate.mockResolvedValue(report);
  api.list.mockResolvedValue([{ ...report, created_at: "2026-11-30T10:00:00Z" }]);
  api.load.mockResolvedValue(report);
});
afterEach(cleanup);
const setup = () =>
  render(<ReportsCenter ws={ws} branches={[]} initialDate="2026-11-30" initialBranch="" />);
describe("Report generation and archive workflow", () => {
  it("opens a dedicated canvas after generation and can return to horizontal controls", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Generate Report" }));
    await screen.findByLabelText("Report canvas workspace");
    expect(screen.queryByRole("heading", { name: "Reports Center" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Report actions"));
    fireEvent.click(screen.getByRole("button", { name: "Back to reports" }));
    expect(screen.getByRole("heading", { name: "Reports Center" })).toBeInTheDocument();
  });
  it("reopens saved reports through an authorized server request", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Report archive" }));
    fireEvent.click(await screen.findByRole("button", { name: /Sales & Ranking/ }));
    await screen.findByLabelText("Report canvas workspace");
    expect(api.load).toHaveBeenCalledWith({ data: { id: "report", export: false } });
  });
  it("does not create a PDF when server export permission is denied", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Generate Report" }));
    await screen.findByLabelText("Report canvas workspace");
    api.load.mockRejectedValueOnce(new Error("Export permission denied"));
    fireEvent.click(screen.getByText("Report actions"));
    fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Export permission denied"),
    );
    expect(api.download).not.toHaveBeenCalled();
  });
});
