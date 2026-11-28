import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ShiftSettings } from "@/components/workspace/ShiftSettings";
import { DEFAULT_SHIFT_RULES } from "@/lib/shift-management";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ save: vi.fn(async () => {}) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/shift.functions", () => ({ deliverShiftReport: vi.fn() }));
vi.mock("@/lib/shift-service", () => ({
  ShiftService: {
    rules: async () => ({
      ...DEFAULT_SHIFT_RULES,
      default_shift_minutes: 420,
      employee_minutes: { worker: 360 },
    }),
    saveRules: mocks.save,
    emailHistory: async () => [],
  },
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: { getBranches: async () => [], getStaff: async () => [] },
}));
afterEach(cleanup);
it("saves weekly hours without dropping owner-configured employee durations", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShiftSettings ws={{ id: "fixture", role: "owner" } as Workspace} section="hours" />
    </QueryClientProvider>,
  );
  expect(screen.queryByText("Employee planned working hours")).toBeNull();
  expect(screen.queryByText("Shift report email delivery history")).toBeNull();
  await waitFor(
    () => expect(screen.getByRole("button", { name: "Save opening hours" })).not.toBeDisabled(),
    { timeout: 5000 },
  );
  fireEvent.click(screen.getByRole("switch", { name: "Sunday open" }));
  fireEvent.click(screen.getByRole("button", { name: "Save opening hours" }));
  await waitFor(() =>
    expect(mocks.save).toHaveBeenCalledWith(
      "fixture",
      expect.objectContaining({
        default_shift_minutes: 420,
        employee_minutes: { worker: 360 },
        weekly: expect.arrayContaining([expect.objectContaining({ enabled: false })]),
      }),
    ),
  );
}, 15000);

it("provides an explicit Cancel action without saving the draft", () => {
  const cancel = vi.fn();
  mocks.save.mockClear();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ShiftSettings
        ws={{ id: "fixture", role: "owner" } as Workspace}
        section="hours"
        onCancel={cancel}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalledOnce();
  expect(mocks.save).not.toHaveBeenCalled();
});
