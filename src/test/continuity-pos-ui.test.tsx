import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ContinuityCatalogue } from "@/lib/continuity";
const mock = vi.hoisted(() => ({
  request: vi.fn(),
  catalogue: null as ContinuityCatalogue | null,
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/continuity", () => ({
  continuityRequest: mock.request,
  continuityOperationId: () => "00000000-0000-8000-8000-000000000001",
}));
vi.mock("@/lib/offline-store", () => ({
  offlineOperations: async () => [],
  patchOfflineOperation: vi.fn(),
}));
vi.mock("@/components/workspace/ReceiptModal", () => ({ ReceiptModal: () => null }));
import { ContinuityPos } from "@/routes/continuity";
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  localStorage.clear();
  vi.clearAllMocks();
  mock.catalogue = {
    backend: "supabase",
    isAdministrator: false,
    user: { id: "user", email: "owner@example.test" },
    branches: [
      {
        id: "branch",
        pharmacyId: "business",
        business: "Business",
        name: "Main",
        canDiscount: false,
      },
    ],
    products: [{ id: "product", name: "Source product", price: 100, quantity: 2 }],
    pendingRecovery: 0,
  };
  mock.request.mockImplementation(async (action: string) =>
    action === "catalogue" ? mock.catalogue : { id: "saved", backend: "supabase", total: "100" },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("hides backend details for ordinary users and provides the actual business shift link", async () => {
  render(<ContinuityPos />);
  await screen.findByText("owner@example.test");
  expect(screen.queryByText(/Supabase|CloudHike/)).toBeNull();
  expect(screen.getByRole("link", { name: "My shift" })).toHaveAttribute(
    "href",
    "/pharmacy?id=business#shifts",
  );
  expect(screen.queryByText(/No prepared active shift/)).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: /Source product/ }));
  const charge = screen.getByRole("button", { name: "Charge TZS 100" });
  await waitFor(() => expect(charge).toBeEnabled());
  fireEvent.click(charge);
  await screen.findByText(/Payment and stock recorded successfully/);
  expect(screen.queryByText(/Supabase|CloudHike/)).toBeNull();
});
it("shows connection diagnostics only for a verified platform administrator", async () => {
  mock.catalogue!.isAdministrator = true;
  render(<ContinuityPos />);
  expect(await screen.findByText("Connected · Supabase")).toBeInTheDocument();
});
it("offers workspace access instead of an outage error when connected with no authorized branches", async () => {
  mock.catalogue!.branches = [];
  mock.catalogue!.products = [];
  render(<ContinuityPos />);
  expect(await screen.findByRole("link", { name: "Open workspace" })).toHaveAttribute(
    "href",
    "/pharmacy#shifts",
  );
  expect(screen.queryByText(/No prepared active shift|Supabase|CloudHike/)).toBeNull();
  expect(screen.getByRole("button", { name: "Charge TZS 0" })).toBeDisabled();
});
it("keeps outage checkout unavailable when no verified standby branch exists", async () => {
  mock.catalogue!.backend = "cloudhike";
  mock.catalogue!.branches = [];
  mock.catalogue!.products = [];
  render(<ContinuityPos />);
  await screen.findByText(/Checkout is temporarily unavailable/);
  expect(screen.queryByRole("link", { name: "My shift" })).toBeNull();
  expect(screen.queryByText(/Supabase|CloudHike/)).toBeNull();
  expect(screen.getByRole("button", { name: "Charge TZS 0" })).toBeDisabled();
});
