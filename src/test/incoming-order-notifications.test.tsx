import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { Workspace } from "@/lib/pharmacy-types";
import { NotificationBell } from "@/components/common/NotificationBell";
import { useIncomingSupplierOrders } from "@/hooks/useIncomingSupplierOrders";

const api = vi.hoisted(() => ({
  incomingCount: vi.fn(),
  list: vi.fn(),
  markAllRead: vi.fn(),
  openOrders: vi.fn(),
  markRead: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: { incomingCount: api.incomingCount },
  NotificationService: { list: api.list, markAllRead: api.markAllRead, markRead: api.markRead },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/hooks/useRealtimeNotifications", () => ({ useRealtimeNotifications: vi.fn() }));
const supplier = {
  id: "supplier",
  business_type: "supplier",
  role: "owner",
  active_branch_id: "warehouse",
} as Workspace;
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.list.mockResolvedValue([]);
  api.incomingCount.mockResolvedValue(3);
  api.markAllRead.mockResolvedValue(undefined);
});
afterEach(cleanup);
function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
function Notices() {
  const count = useIncomingSupplierOrders(supplier, "actor", true);
  const clear = async () => {
    api.incomingCount.mockResolvedValue(0);
    await count.refetch();
  };
  return (
    <NotificationBell
      incomingOrders={
        count.data === undefined
          ? undefined
          : { count: count.data, onOpen: api.openOrders, onClear: clear }
      }
    />
  );
}
it("dismisses a viewed incoming-order alert and lets subsequent updates alert again", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<Notices />, { wrapper: wrapper(client) });
  await screen.findByLabelText(/3 incoming pharmacy orders/);
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(screen.getByRole("button", { name: /Incoming pharmacy orders \(3\)/ }));
  await waitFor(() => expect(api.openOrders).toHaveBeenCalledOnce());
  expect(screen.queryByLabelText("3 incoming pharmacy orders")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  expect(screen.getByText("You're all caught up.")).toBeInTheDocument();
  api.incomingCount.mockResolvedValue(1);
  await client.invalidateQueries({ queryKey: ["wholesale"] });
  expect(await screen.findByText("Incoming pharmacy orders (1)")).toBeInTheDocument();
});
it("clears order alerts and unread notifications without displaying historical read rows", async () => {
  let read = false;
  api.list.mockImplementation(async () => [
    { id: "new", title: "New update", kind: "info", read_at: read ? "now" : null },
    { id: "old", title: "Previously read", kind: "info", read_at: "before" },
  ]);
  api.markAllRead.mockImplementation(async () => {
    read = true;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<Notices />, { wrapper: wrapper(client) });
  await screen.findByLabelText(/3 incoming pharmacy orders/);
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  expect(await screen.findByText("New update")).toBeInTheDocument();
  expect(screen.queryByText("Previously read")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Clear notifications" }));
  expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
  expect(api.markAllRead).toHaveBeenCalledOnce();
  expect(screen.queryByText("New update")).not.toBeInTheDocument();
});
it("removes an individual notification after viewing it", async () => {
  let read = false;
  api.list.mockImplementation(async () => [
    { id: "new", title: "View this update", kind: "info", read_at: read ? "now" : null },
  ]);
  api.markRead.mockImplementation(async () => {
    read = true;
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<NotificationBell />, { wrapper: wrapper(client) });
  await screen.findByLabelText("1 unread notifications");
  fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
  fireEvent.click(await screen.findByRole("button", { name: "View this update" }));
  expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
  expect(api.markRead).toHaveBeenCalledWith("new");
});
it.each([
  ["supplier", false],
  ["pharmacy", true],
] as const)(
  "does not request supplier counts for %s with orders allowed=%s",
  async (business_type, allowed) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(
      () => useIncomingSupplierOrders({ ...supplier, business_type }, "actor", allowed),
      { wrapper: wrapper(client) },
    );
    expect(result.current.fetchStatus).toBe("idle");
    expect(api.incomingCount).not.toHaveBeenCalled();
  },
);
it("keeps counts separate when switching businesses and actors", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, rerender } = renderHook(
    ({ id, actor }) => useIncomingSupplierOrders({ ...supplier, id }, actor, true),
    { initialProps: { id: "supplier", actor: "actor" }, wrapper: wrapper(client) },
  );
  await waitFor(() => expect(result.current.data).toBe(3));
  api.incomingCount.mockImplementation(async (id) => (id === "other-supplier" ? 7 : 0));
  rerender({ id: "other-supplier", actor: "another-actor" });
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data).toBe(7));
});
