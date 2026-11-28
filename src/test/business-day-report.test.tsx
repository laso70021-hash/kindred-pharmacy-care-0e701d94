import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { BusinessDayReport } from "@/components/workspace/BusinessDayReport";
import type { Workspace } from "@/lib/pharmacy-types";
const mocks = vi.hoisted(() => ({ summary: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: { businessDaySummary: mocks.summary },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("uses backend boundaries and explicitly requests separate calendar-day totals", async () => {
  mocks.summary.mockResolvedValue({
    day: "2026-11-29",
    start_at: "2026-11-29T05:30:00Z",
    end_at: "2026-11-30T05:30:00Z",
    timezone: "Africa/Dar_es_Salaam",
    end_timezone: "Africa/Dar_es_Salaam",
    sales: 600,
    transactions: 2,
    discounts: 0,
    tax: 0,
    configuration_history: [],
    provisional: true,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BusinessDayReport ws={{ id: "fixture" } as Workspace} branch="branch" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("TZS 600")).toBeTruthy();
  expect(screen.getByText(/08:30/)).toBeTruthy();
  expect(mocks.summary).toHaveBeenCalledWith("fixture", null, "branch", false);
  fireEvent.change(screen.getByLabelText("Reporting period"), { target: { value: "calendar" } });
  await waitFor(() => expect(mocks.summary).toHaveBeenCalledWith("fixture", null, "branch", true));
});
