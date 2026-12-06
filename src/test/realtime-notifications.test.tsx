import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";
import { cleanupDevWorker } from "@/lib/dev-worker-cleanup";
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe("CloudHike recipient notification refresh", () => {
  it("refreshes on polling, focus and reconnect; removes prior account listeners", () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { rerender, unmount } = renderHook(({ id }) => useRealtimeNotifications(id), {
      wrapper,
      initialProps: { id: "alice" },
    });
    act(() => {
      vi.advanceTimersByTime(15000);
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
    });
    expect(invalidate).toHaveBeenCalledTimes(3);
    expect(invalidate).toHaveBeenLastCalledWith({ queryKey: ["notifications", "alice"] });
    rerender({ id: "bob" });
    act(() => vi.advanceTimersByTime(15000));
    expect(invalidate).toHaveBeenCalledTimes(4);
    expect(invalidate).toHaveBeenLastCalledWith({ queryKey: ["notifications", "bob"] });
    unmount();
    act(() => {
      vi.advanceTimersByTime(30000);
      window.dispatchEvent(new Event("online"));
    });
    expect(invalidate).toHaveBeenCalledTimes(4);
  });
  it("does not refresh while signed out", () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const { unmount } = renderHook(() => useRealtimeNotifications(undefined), {
      wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });
    act(() => {
      vi.advanceTimersByTime(30000);
      window.dispatchEvent(new Event("online"));
    });
    expect(invalidate).not.toHaveBeenCalled();
    unmount();
  });
});
it("development recovery removes only worker caches and preserves transaction data", async () => {
  const unregister = vi.fn().mockResolvedValue(true),
    remove = vi.fn(),
    reload = vi.fn();
  const navigator = {
    serviceWorker: {
      controller: {},
      getRegistrations: vi
        .fn()
        .mockResolvedValue([{ active: { scriptURL: "http://localhost:8081/sw.js" }, unregister }]),
    },
  };
  const caches = {
    keys: async () => ["afyadawa-assets-v1", "workbox-precache-v2", "other-app"],
    delete: remove,
  };
  await cleanupDevWorker(
    navigator as unknown as Pick<Navigator, "serviceWorker">,
    caches as unknown as CacheStorage,
    { reload },
  );
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(remove.mock.calls.map((c) => c[0])).toEqual(["afyadawa-assets-v1", "workbox-precache-v2"]);
});
