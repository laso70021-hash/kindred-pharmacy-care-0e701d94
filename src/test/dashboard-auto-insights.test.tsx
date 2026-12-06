import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DashboardAIInsights } from "@/components/workspace/DashboardAIInsights";
import type { Workspace } from "@/lib/pharmacy-types";
const state = vi.hoisted(() => ({ allowed: true, generate: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => state.generate }));
vi.mock("@/lib/dashboard-insights.functions", () => ({ getDashboardInsights: {} }));
vi.mock("@/lib/access", () => ({ hasCovloAccess: () => state.allowed }));
const ws = { id: "tenant", role: "owner", status: "active" } as Workspace;
beforeEach(() => {
  state.allowed = true;
  state.generate
    .mockReset()
    .mockResolvedValue({
      generatedAt: "2026-12-05T10:00:00Z",
      cards: [
        {
          category: "stock",
          title: "Verified stock insight",
          detail: "Based on permitted records",
          action: "inventory",
          actionLabel: "View inventory",
        },
      ],
    });
});
afterEach(cleanup);
function setup(ready = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = (day: string, isReady = ready) => (
    <QueryClientProvider client={client}>
      <DashboardAIInsights
        ws={ws}
        userId="actor"
        branch="branch"
        day={day}
        span="day"
        ready={isReady}
        allowedTabs={["inventory"]}
        onNavigate={vi.fn()}
      />
    </QueryClientProvider>
  );
  return { ...render(view("2026-12-03")), view, client };
}
it("generates automatically, removes manual controls and reuses fresh scoped results", async () => {
  const { rerender, view, client } = setup();
  await screen.findByText("Verified stock insight");
  expect(state.generate).toHaveBeenCalledTimes(1);
  expect(state.generate).toHaveBeenCalledWith({
    data: { pharmacyId: "tenant", branchId: "branch", day: "2026-12-03", span: "day" },
  });
  expect(
    screen.queryByRole("button", { name: /generate|refresh insights/i }),
  ).not.toBeInTheDocument();
  rerender(view("2026-12-04"));
  await waitFor(() => expect(state.generate).toHaveBeenCalledTimes(2));
  rerender(view("2026-12-03"));
  await screen.findByText("Verified stock insight");
  expect(state.generate).toHaveBeenCalledTimes(2);
  client.clear();
});
it("waits for branch/report readiness and never calls AI for unauthorized accounts", async () => {
  const { rerender, view, client } = setup(false);
  expect(state.generate).not.toHaveBeenCalled();
  state.allowed = false;
  rerender(view("2026-12-03", true));
  expect(
    await screen.findByText("Business AI is unavailable for this account."),
  ).toBeInTheDocument();
  expect(state.generate).not.toHaveBeenCalled();
  client.clear();
});
