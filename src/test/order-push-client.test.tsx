import { act, cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { SupplierOrderLive, useOrderPushLive } from "@/hooks/useSupplierOrderPush";
import type { Workspace } from "@/lib/pharmacy-types";
const ws = {
  id: "supplier",
  active_branch_id: "warehouse",
  role: "owner",
  business_type: "supplier",
  status: "active",
} as Workspace;
class Source {
  static last: Source;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  close = vi.fn();
  constructor(
    public url: string,
    public options: unknown,
  ) {
    Source.last = this;
  }
}
function State() {
  return <span>{useOrderPushLive(ws, "user") ? "Push connected" : "Fallback refresh"}</span>;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("switches to live push only after server readiness, refreshes data, and restores fallback on disconnect", () => {
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", Source);
  const client = new QueryClient(),
    invalidate = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
  const view = render(
    <QueryClientProvider client={client}>
      <SupplierOrderLive ws={ws} userId="user" />
      <State />
    </QueryClientProvider>,
  );
  expect(screen.getByText("Fallback refresh")).toBeVisible();
  expect(Source.last.url).toBe("/api/orders/events?supplier=supplier&warehouse=warehouse");
  expect(Source.last.options).toEqual({ withCredentials: true });
  act(() => {
    Source.last.onmessage?.(new MessageEvent("message", { data: '{"type":"ready"}' }));
    vi.advanceTimersByTime(100);
  });
  expect(screen.getByText("Push connected")).toBeVisible();
  expect(invalidate).toHaveBeenCalledWith(
    { queryKey: ["wholesale", "orders", "supplier"] },
    { cancelRefetch: false },
  );
  expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ["wholesale"] });
  act(() => {
    Source.last.onmessage?.(new MessageEvent("message", { data: '{"type":"orders-changed"}' }));
    vi.advanceTimersByTime(100);
  });
  expect(invalidate).toHaveBeenCalledWith(
    { queryKey: ["wholesale", "orders", "supplier"] },
    { cancelRefetch: true },
  );
  const source = Source.last;
  const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(source.close).toHaveBeenCalledOnce();
  expect(screen.getByText("Fallback refresh")).toBeVisible();
  visibility.mockRestore();
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(Source.last).not.toBe(source);
  act(() => {
    Source.last.onerror?.();
  });
  expect(screen.getByText("Fallback refresh")).toBeVisible();
  view.unmount();
  expect(Source.last.close).toHaveBeenCalledOnce();
  client.clear();
});
