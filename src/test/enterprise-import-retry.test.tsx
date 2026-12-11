import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EnterpriseWorkspace } from "@/components/workspace/EnterpriseWorkspace";
import { emptyEnterprise } from "@/lib/enterprise-elite";
import type { Workspace } from "@/lib/pharmacy-types";

const service = vi.hoisted(() => ({ preview: vi.fn(), commit: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ EnterpriseService: service, WorkspaceService: {} }));
const ws = {
  id: "business",
  name: "Test Pharmacy",
  business_type: "pharmacy",
  active_branch_id: "branch",
  enterprise: { ...emptyEnterprise("business"), active: true, features: ["custom_imports"] },
} as Workspace;
const csv = "Product Name,Barcode,Category,Min Stock,Type\nSample,123,General,1,Stockable";
const file = () =>
  Object.assign(new File([csv], "same-file.csv", { type: "text/csv" }), { text: async () => csv });
beforeEach(() => {
  service.preview.mockResolvedValue({
    valid: true,
    revision: 1,
    rows: [{ row: 2, name: "Sample", code: "123", errors: [] }],
  });
  service.commit.mockResolvedValue({ saved: 1, id: "receipt" });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function mount(kind: "products" | "stock" = "products") {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EnterpriseWorkspace ws={ws} templateKind={kind} />
    </QueryClientProvider>,
  );
}
it("explains missing shared stock details once and preserves all five imported columns", async () => {
  mount("stock");
  const stockCsv = "Code,Product Name,Buy Price,Sell Price,Quantity\n1,Sample,100,150,5";
  const stockFile = Object.assign(new File([stockCsv], "stock.csv", { type: "text/csv" }), {
    text: async () => stockCsv,
  });
  fireEvent.change(screen.getByLabelText("Enterprise import file"), {
    target: { files: [stockFile] },
  });
  const validate = await screen.findByRole("button", { name: "Validate & preview" });
  await waitFor(() => expect(validate).toBeEnabled());
  fireEvent.click(validate);
  await screen.findByText(/Your file rows are loaded. Enter Batch No and Expiry Date/);
  expect(service.preview).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Batch No")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Batch No"), { target: { value: "TEST-BATCH" } });
  fireEvent.click(validate);
  await screen.findByText(/Your file rows are loaded. Enter Expiry Date/);
  expect(service.preview).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Expiry Date")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("Expiry Date"), { target: { value: "2028-11-12" } });
  fireEvent.click(validate);
  await waitFor(() =>
    expect(service.preview).toHaveBeenCalledWith(
      "business",
      "branch",
      "stock",
      [
        {
          Code: "1",
          "Product Name": "Sample",
          "Buy Price": "100",
          "Sell Price": "150",
          Quantity: "5",
        },
      ],
      expect.objectContaining({ batch_number: "TEST-BATCH", expiry_date: "2028-11-12" }),
      "custom_imports",
    ),
  );
});
async function reviewFile() {
  fireEvent.change(screen.getByLabelText("Enterprise import file"), {
    target: { files: [file()] },
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Validate & preview" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Validate & preview" }));
  const confirmation = await screen.findByLabelText(/I reviewed the new and matched products/);
  fireEvent.click(confirmation);
}
it("uses a fresh request for a later import of the identical file after a confirmed save", async () => {
  mount();
  await reviewFile();
  fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
  await screen.findByText(/1 row\(s\) saved successfully/);
  const first = service.commit.mock.calls[0]![7];
  // Backend preview represents eligibility after the previous stock was removed.
  await reviewFile();
  fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
  await waitFor(() => expect(service.commit).toHaveBeenCalledTimes(2));
  expect(service.commit.mock.calls[1]![7]).not.toBe(first);
});
it("keeps the same request when retrying an uncertain save", async () => {
  service.commit.mockRejectedValueOnce(new Error("Connection interrupted"));
  mount();
  await reviewFile();
  fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
  await screen.findByText(/Import could not be confirmed/);
  const first = service.commit.mock.calls[0]![7];
  fireEvent.click(screen.getByRole("button", { name: "Save reviewed records" }));
  await waitFor(() => expect(service.commit).toHaveBeenCalledTimes(2));
  expect(service.commit.mock.calls[1]![7]).toBe(first);
});
