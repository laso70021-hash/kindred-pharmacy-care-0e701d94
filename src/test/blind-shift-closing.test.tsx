import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const mocks = vi.hoisted(() => ({
  close: vi.fn(),
  summary: vi.fn(),
  activity: vi.fn(),
  operations: [] as { kind: string; pharmacyId: string; userId: string; status: string }[],
}));
vi.mock("@/lib/shift-service", () => ({
  ShiftService: { blindClose: mocks.close, summary: mocks.summary, activity: mocks.activity },
}));
vi.mock("@/lib/pharmacy-service", () => ({ WorkspaceService: { getStaff: async () => [] } }));
vi.mock("@/components/pwa/OfflineProvider", () => ({
  useOffline: () => ({ operations: mocks.operations }),
}));
import { BlindShiftCloseModal } from "@/components/workspace/BlindShiftCloseModal";
import { declarationAmount } from "@/lib/blind-reconciliation";
import type { Workspace } from "@/lib/pharmacy-types";
import type { Shift } from "@/lib/shifts";
const mount = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BlindShiftCloseModal
        ws={{ id: "p", role: "cashier" } as Workspace}
        userId="u"
        shift={{ id: "s" } as Shift}
        mode="end"
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
beforeEach(() => {
  mocks.operations = [];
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
  mocks.operations = [{ kind: "sale", pharmacyId: "p", userId: "u", status: "pending" }];
  mount();
  expect(screen.getByRole("alert")).toHaveTextContent("Sync or resolve");
  expect(screen.getByRole("button", { name: "Submit & End Shift" })).toBeDisabled();
});
