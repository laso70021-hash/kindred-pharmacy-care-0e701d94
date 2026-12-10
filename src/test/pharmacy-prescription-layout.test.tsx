import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { DispenserTab } from "@/components/workspace/DispenserTab";
import type { Workspace } from "@/lib/pharmacy-types";
const api = vi.hoisted(() => ({ list: vi.fn(), review: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/pharmacy-service", () => ({ PrescriptionService: api }));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    products: [{ id: "medicine", selling_price: 100 }],
    branches: [{ id: "branch", name: "Main" }],
    branch: "branch",
    key: (name: string) => ["test", name],
    queryIds: ["branch"],
    ready: true,
  }),
}));
vi.mock("@/components/workspace/PrescriptionAssistant", () => ({
  PrescriptionAssistant: () => null,
}));
vi.mock("@/components/workspace/CovloDocumentReview", () => ({ CovloDocumentReview: () => null }));
vi.mock("@/components/workspace/PlanFeatureGate", () => ({
  PlanFeatureGate: ({ children }: { children: React.ReactNode }) => children,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount(role = "pharmacist") {
  api.list.mockResolvedValue([
    {
      id: "rx",
      patient_name: "Patient A",
      patient_phone: "0710000000",
      prescriber: "Doctor",
      branch_id: "branch",
      status: "pending",
      created_at: "2026-12-10T10:00:00Z",
      notes: "Allergy check required",
      items: [
        { product_id: "medicine", name: "Medicine A", quantity: 2, instructions: "Twice daily" },
      ],
    },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DispenserTab
        ws={{ id: "pharmacy", role, status: "active", business_type: "pharmacy" } as Workspace}
        userId="actor"
      />
    </QueryClientProvider>,
  );
}
it("shows a patient ledger, then retains clinical instructions and canonical dispensing in preview", async () => {
  mount();
  expect(await screen.findByRole("table")).toHaveTextContent("Patient A");
  expect(screen.queryByRole("button", { name: "Dispense & charge" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Preview prescription for Patient A" }));
  expect(screen.getByRole("dialog", { name: "Prescription review" })).toHaveTextContent(
    "Twice daily",
  );
  expect(screen.getByRole("dialog")).toHaveTextContent("Allergy check required");
  fireEvent.change(screen.getByLabelText("Payment"), { target: { value: "mpesa" } });
  fireEvent.click(screen.getByRole("button", { name: "Dispense & charge" }));
  await waitFor(() => expect(api.review).toHaveBeenCalledWith("rx", "dispense", "mpesa", ""));
});
it("keeps dispensing unavailable to a cashier even when a prescription is previewed", async () => {
  mount("cashier");
  fireEvent.click(
    await screen.findByRole("button", { name: "Preview prescription for Patient A" }),
  );
  expect(screen.queryByRole("button", { name: "Dispense & charge" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
  expect(api.review).not.toHaveBeenCalled();
});
