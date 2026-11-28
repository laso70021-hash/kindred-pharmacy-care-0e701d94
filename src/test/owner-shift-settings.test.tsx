import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { ShiftSettings } from "@/components/workspace/ShiftSettings";
import { DEFAULT_SHIFT_RULES } from "@/lib/shift-management";
import type { Workspace } from "@/lib/pharmacy-types";
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/shift.functions", () => ({ deliverShiftReport: vi.fn() }));
vi.mock("@/lib/shift-service", () => ({
  ShiftService: {
    rules: async () => ({ ...DEFAULT_SHIFT_RULES, default_shift_minutes: 360 }),
    emailHistory: async () => [],
  },
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: { getBranches: async () => [], getStaff: async () => [] },
}));
afterEach(cleanup);
const mount = (role: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ShiftSettings ws={{ id: "fixture", role } as Workspace} />
    </QueryClientProvider>,
  );
it("only lets the actual owner configure business and employee hours", async () => {
  mount("owner");
  expect(await screen.findByLabelText("Default shift hours")).toBeTruthy();
});
it("hides operating-hour configuration for staff, managers and platform views", () => {
  for (const role of ["cashier", "manager", "admin", "pharmacist"]) {
    const view = mount(role);
    expect(screen.queryByText("Employee planned working hours")).toBeNull();
    view.unmount();
  }
});
