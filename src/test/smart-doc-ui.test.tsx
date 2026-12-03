import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ extract: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: [{ id: "00000000-0000-4000-8000-000000000002", name: "Main branch", is_active: true }],
  }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => mocks.extract }));
vi.mock("@/lib/pharmacy-service", () => ({ WorkspaceService: { getBranches: vi.fn() } }));
vi.mock("@/lib/smart-doc.functions", () => ({ extractSmartDoc: vi.fn() }));
vi.mock('@/components/workspace/DataMapBusinessCanvas',()=>({DataMapBusinessCanvas:()=> <p>Universal business document canvas</p>}));
vi.mock("@/components/workspace/SmartImport", () => ({
  default: ({ autoPrepare }: { autoPrepare?: boolean }) => (
    <p>
      {autoPrepare ? "Automatic TMDA document capture workspace" : "Document capture workspace"}
    </p>
  ),
}));
vi.mock("@/components/workspace/TmdaMedicineLibrary", () => ({
  default: () => <p>Official TMDA reference workspace</p>,
}));
import { SmartDocTab } from "@/components/workspace/SmartDocTab";
const ws = {
  id: "00000000-0000-4000-8000-000000000001",
  active_branch_id: "00000000-0000-4000-8000-000000000002",
} as Workspace;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.extract.mockResolvedValue({
    rows: [{ "Source URL": "https://catalogue.example/products", name: "Original source product" }],
    failedPages: 0,
    next: null,
  });
});
it("extracts an authorized source into a review table without inserting inventory", async () => {
  render(<SmartDocTab ws={ws} />);
  fireEvent.click(screen.getByRole("tab", { name: "Website extraction" }));
  expect(screen.getByRole("button", { name: "Extract preview" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Minexa scraper ID"), { target: { value: "7" } });
  fireEvent.change(screen.getByLabelText("Website URLs"), {
    target: { value: "https://catalogue.example/products" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Extract preview" }));
  await screen.findByText("Original source product");
  expect(mocks.extract).toHaveBeenCalledWith({
    data: {
      pharmacyId: ws.id,
      branchId: ws.active_branch_id,
      scraperId: 7,
      urls: ["https://catalogue.example/products"],
    },
  });
  expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();
  fireEvent.change(screen.getByLabelText("Website URLs"), {
    target: { value: "https://catalogue.example/other" },
  });
  expect(screen.queryByText("Original source product")).not.toBeInTheDocument();
});
it("opens universal document classification by default", async () => {
  render(<SmartDocTab ws={ws} />);
  expect(screen.getByRole("tab", { name: "AI scan & import" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await waitFor(() =>
    expect(screen.getByText("Universal business document canvas")).toBeInTheDocument(),
  );
  expect(mocks.extract).not.toHaveBeenCalled();
});
it("opens the TMDA library separately from document import and website extraction", async () => {
  render(<SmartDocTab ws={ws} />);
  fireEvent.click(screen.getByRole("tab", { name: "TMDA medicine library" }));
  await screen.findByText("Official TMDA reference workspace");
  expect(mocks.extract).not.toHaveBeenCalled();
});
