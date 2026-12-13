import { act, renderHook, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { useShiftState } from "@/hooks/useShiftState";
vi.mock("@/hooks/useOnline", () => ({ useOnline: () => true }));
vi.mock("@/lib/shift-service", () => ({
  ShiftService: {
    snapshot: vi.fn(async () => ({ server_time: "2026-11-28T08:00:00Z", mine: null, shifts: [] })),
  },
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it("does not repaint POS every second but still marks an unrefreshed snapshot stale", () => {
  vi.useFakeTimers();
  const client = new QueryClient();
  client.setQueryData(["shift", "p", "snapshot", "u", "branch"], {
    received: performance.now(),
    snapshot: { server_time: "2026-11-28T08:00:00Z", mine: null, shifts: [] },
  });
  let renders = 0;
  const { result, unmount } = renderHook(
    () => {
      renders++;
      return useShiftState("p", "u", "branch", "status");
    },
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  const initial = renders;
  act(() => vi.advanceTimersByTime(10_000));
  expect(renders).toBe(initial);
  expect(result.current.stale).toBe(false);
  act(() => vi.advanceTimersByTime(80_010));
  expect(result.current.stale).toBe(true);
  unmount();
  client.clear();
});
it("changing the device clock cannot jump the server-synchronized timer", async () => {
  let elapsed = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => elapsed);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, rerender } = renderHook(() => useShiftState("p", "u"), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.snapshot).toBeDefined());
  const original = result.current.now!;
  vi.spyOn(Date, "now").mockReturnValue(9999999999999);
  elapsed += 5000;
  rerender();
  expect(result.current.now).toBe(original + 5000);
});
