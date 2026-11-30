import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useRealtimeNotifications } from "@/hooks/useRealtimeNotifications";
import { cleanupDevWorker } from "@/lib/dev-worker-cleanup";
const mocks = vi.hoisted(() => ({ channel: vi.fn(), removeChannel: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mocks }));
afterEach(() => vi.clearAllMocks());
describe("recipient notification subscription", () => {
  it("refreshes on events and reconnect; cleans up on account change and unmount", async () => {
    let event: () => void = () => {},
      status: (s: string) => void = () => {};
    const channel = {
      on: vi.fn((_kind, _filter, cb) => {
        event = cb;
        return channel;
      }),
      subscribe: vi.fn((cb) => {
        status = cb;
        return channel;
      }),
    };
    mocks.channel.mockReturnValue(channel);
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { rerender, unmount } = renderHook(({ id }) => useRealtimeNotifications(id), {
      wrapper,
      initialProps: { id: "alice" },
    });
    expect(channel.on.mock.calls[0]?.[1]).toMatchObject({
      filter: "user_id=eq.alice",
      table: "notifications",
    });
    act(() => {
      event();
      status("SUBSCRIBED");
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(3));
    const staleEvent = event;
    rerender({ id: "bob" });
    expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
    act(() => staleEvent());
    expect(invalidate).toHaveBeenCalledTimes(3);
    act(() => event());
    expect(invalidate).toHaveBeenLastCalledWith({ queryKey: ["notifications", "bob"] });
    unmount();
    expect(mocks.removeChannel).toHaveBeenCalledTimes(2);
  });
  it("does not subscribe while signed out", () => {
    const qc = new QueryClient();
    renderHook(() => useRealtimeNotifications(undefined), {
      wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });
    expect(mocks.channel).not.toHaveBeenCalled();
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
