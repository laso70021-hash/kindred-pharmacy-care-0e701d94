import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({
  close: vi.fn(),
  requestClosingTime: vi.fn(),
  summary: vi.fn(),
  activity: vi.fn(),
  operations: [] as import("@/lib/offline-store").OfflineOperation[],
  durable: null as import("@/lib/offline-store").OfflineOperation[] | null,
  sync: vi.fn(),
  retry: vi.fn(),
  correct: vi.fn(),
}));
vi.mock("@/lib/shift-service", () => ({
  ShiftService: {
    blindClose: mocks.close,
    summary: mocks.summary,
    activity: mocks.activity,
    requestClosingTime: mocks.requestClosingTime,
  },
}));
vi.mock("@/lib/pharmacy-service", () => ({ WorkspaceService: { getStaff: async () => [] } }));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({
    operations: mocks.operations,
    sync: mocks.sync,
    retry: mocks.retry,
    correct: mocks.correct,
    error: "",
  }),
}));
vi.mock("@/lib/offline-store", () => ({
  offlineOperations: async () => mocks.durable ?? mocks.operations,
}));
import { BlindShiftCloseModal } from "@/components/workspace/BlindShiftCloseModal";
import { declarationAmount } from "@/lib/blind-reconciliation";
import type { Workspace } from "@/lib/pharmacy-types";
import type { Shift } from "@/lib/shifts";
const mount = (closingExtension?: Shift["closing_extension"]) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BlindShiftCloseModal
        ws={{ id: "p", role: "cashier" } as Workspace}
        userId="u"
        shift={
          {
            id: "s",
            pharmacy_id: "p",
            branch_id: "b",
            started_at: "2026-12-01T05:00:00Z",
            ended_at: null,
            closing_extension: closingExtension,
          } as Shift
        }
        mode="end"
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
beforeEach(() => {
  mocks.operations = [];
  mocks.durable = null;
  mocks.sync.mockResolvedValue(undefined);
  mocks.close.mockResolvedValue({ status: "closed" });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("validates explicit nonnegative declarations with at most two decimal places", () => {
  for (const value of ["", "-1", "NaN", "Infinity", "1.234", "1e5"])
    expect(declarationAmount(value)).toBeNull();
  expect(declarationAmount("0")).toBe(0);
  expect(declarationAmount("123.45")).toBe(123.45);
});
it("never fetches a financial summary and submits all four independent declarations", async () => {
  mount();
  expect(mocks.summary).not.toHaveBeenCalled();
  expect(mocks.activity).not.toHaveBeenCalled();
  expect(screen.queryByText("Expected cash")).toBeNull();
  expect(screen.queryByText("Net sales")).toBeNull();
  const submit = screen.getByRole("button", { name: "Submit & End Shift" });
  expect(submit).toBeDisabled();
  for (const [label, value] of [
    ["Physical cash counted (TZS)", "830000"],
    ["Mobile money received (TZS)", "350000"],
    ["Card payments (TZS)", "120000"],
    ["Bank transfers (TZS)", "0"],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(mocks.close).toHaveBeenCalledWith(
      "s",
      { cash: 830000, mobile: 350000, card: 120000, bank: 0 },
      "",
      expect.any(String),
      null,
      null,
    ),
  );
});
it("blocks closing while an offline sale still needs synchronization", () => {
  mocks.operations = [sale()];
  mount();
  expect(screen.getByRole("alert")).toHaveTextContent("Sync or resolve");
  expect(screen.getByRole("button", { name: "Submit & End Shift" })).toBeDisabled();
});

function sale(
  overrides: Partial<import("@/lib/offline-store").OfflineOperation> = {},
): import("@/lib/offline-store").OfflineOperation {
  return {
    id: "receipt-a",
    kind: "sale",
    pharmacyId: "p",
    branchId: "b",
    userId: "u",
    status: "pending",
    capturedAt: "2026-12-01T06:00:00Z",
    payload: {},
    summary: "Sale",
    attempts: 0,
    ...overrides,
  };
}
it("does not let earlier shifts or another branch block the current shift", () => {
  mocks.operations = [
    sale({ id: "old", capturedAt: "2026-11-30T06:00:00Z" }),
    sale({ id: "other", branchId: "other" }),
    sale({ id: "explicit-old", shiftId: "previous-shift" }),
  ];
  mount();
  expect(screen.queryByRole("alert")).toBeNull();
});
it("offers a usable synchronization action without showing financial totals", async () => {
  mocks.operations = [sale()];
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Sync sales now" }));
  await waitFor(() => expect(mocks.sync).toHaveBeenCalledOnce());
  expect(screen.getByText(/Receipt receipt-/)).toBeInTheDocument();
  expect(mocks.summary).not.toHaveBeenCalled();
});
it("rechecks durable queued sales before submitting a previously clear form", async () => {
  mocks.durable = [sale()];
  mount();
  for (const label of [
    "Physical cash counted (TZS)",
    "Mobile money received (TZS)",
    "Card payments (TZS)",
    "Bank transfers (TZS)",
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit & End Shift" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("pending"));
  expect(mocks.close).not.toHaveBeenCalled();
});
it("shows the shift rejection and retries just this shift before allowing closure", async () => {
  const blocked = sale({
    id: "cf2137f4-test",
    shiftId: "s",
    status: "review",
    rejectionCode: "P0001",
    error: "Maximum shift duration reached; end the shift or request an approved extension",
  });
  const unrelated = sale({ id: "other", shiftId: "other-shift", status: "review" });
  mocks.operations = [blocked, unrelated];
  mount();
  expect(screen.getByText("tell manager to extend time")).toBeInTheDocument();
  mocks.requestClosingTime.mockResolvedValueOnce({
    id: "request",
    receipts: [blocked.id],
    approved: false,
  });
  fireEvent.click(screen.getByRole("button", { name: "Request closing extension" }));
  await screen.findByText(/Waiting for manager approval/);
  expect(mocks.requestClosingTime).toHaveBeenCalledWith("s", [blocked.id]);
  expect(mocks.sync).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Review sale" })).toBeNull();
  for (const label of [
    "Physical cash counted (TZS)",
    "Mobile money received (TZS)",
    "Card payments (TZS)",
    "Bank transfers (TZS)",
  ])
    fireEvent.change(screen.getByLabelText(label), { target: { value: "0" } });
  const submit = screen.getByRole("button", { name: "Submit & End Shift" });
  expect(submit).toBeDisabled();
  mocks.durable = [{ ...blocked, status: "synced" }, unrelated];
  fireEvent.click(screen.getByRole("button", { name: "Sync sales now" }));
  await waitFor(() => expect(submit).toBeEnabled());
  expect(mocks.sync).toHaveBeenCalledWith([blocked.id]);
  expect(mocks.correct).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await waitFor(() => expect(mocks.close).toHaveBeenCalledOnce());
});

it("automatically retries only listed receipts when closing time is approved, without submitting cash counts", async () => {
  const blocked = sale({ id: "saved", status: "review", error: "Maximum shift duration reached" });
  mocks.operations = [blocked, sale({ id: "price", status: "review", error: "Price changed" })];
  mount({
    id: "approval",
    receipts: [blocked.id],
    deadline: "2026-12-01T05:30:00Z",
    approved: true,
  });
  await waitFor(() => expect(mocks.sync).toHaveBeenCalledWith(["saved"]));
  expect(mocks.sync).toHaveBeenCalledOnce();
  expect(mocks.close).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Submit & End Shift" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Request closing extension" })).toBeNull();
});
