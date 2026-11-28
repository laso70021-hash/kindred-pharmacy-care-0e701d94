import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LiveBranchMonitoring } from "@/components/workspace/LiveBranchMonitoring";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ query: vi.fn(), online: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQuery: (o: unknown) => mocks.query(o) }));
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => mocks.online() }));
vi.mock("@/lib/shift-service", () => ({ ShiftService: { snapshot: vi.fn() } }));
afterEach(cleanup);
const snapshot = {
  server_time: "2026-11-28T13:00:00Z",
  rules: { timezone: "Africa/Dar_es_Salaam" },
  branches: [
    { id: "a", name: "Main", is_active: true },
    { id: "b", name: "North", is_active: true },
  ],
  shifts: [
    {
      id: "s1",
      branch_id: "a",
      ended_at: null,
      status: "active",
      employee_name: "Ahmed",
      started_at: "2026-11-28T05:00:00Z",
      daily_sales: [{ day: "2026-11-28", net: 500000 }],
      requires_review: false,
    },
    {
      id: "s2",
      branch_id: "a",
      ended_at: null,
      status: "on_break",
      employee_name: "Amina",
      started_at: "2026-11-28T06:00:00Z",
      daily_sales: [{ day: "2026-11-27", net: 999999 }],
      requires_review: true,
    },
  ],
};
it("shows multiple staff, breaks, review warnings and daily shift sales without adding yesterday", () => {
  mocks.online.mockReturnValue(true);
  mocks.query.mockReturnValue({ data: snapshot, dataUpdatedAt: Date.now(), refetch: vi.fn() });
  render(<LiveBranchMonitoring ws={{ id: "fixture" } as Workspace} />);
  expect(screen.getByText("Ahmed")).toBeTruthy();
  expect(screen.getByText("Amina")).toBeTruthy();
  expect(screen.getByText("2 open shifts")).toBeTruthy();
  expect(screen.getByText(/On break/)).toBeTruthy();
  expect(screen.getByText(/Requires review/)).toBeTruthy();
  expect(screen.getByText("Today’s shift sales: TZS 500,000")).toBeTruthy();
  expect(screen.getByText("No active staff shift")).toBeTruthy();
  expect(mocks.query).toHaveBeenCalledWith(
    expect.objectContaining({ refetchInterval: 15000, queryKey: ["branch-monitor", "fixture"] }),
  );
});
it("marks cached data stale when offline and disables refresh", () => {
  mocks.online.mockReturnValue(false);
  mocks.query.mockReturnValue({ data: snapshot, dataUpdatedAt: Date.now(), refetch: vi.fn() });
  render(<LiveBranchMonitoring ws={{ id: "fixture" } as Workspace} />);
  expect(screen.getByRole("status").textContent).toContain("Offline or stale");
  expect(screen.getByRole("button", { name: "Refresh now" })).toBeDisabled();
});
