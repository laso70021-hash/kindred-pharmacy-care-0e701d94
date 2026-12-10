import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import { BusinessMessagesTab } from "@/components/workspace/BusinessMessagesTab";
import { NotificationBell } from "@/components/common/NotificationBell";
import { useUnreadBusinessMessages } from "@/hooks/useUnreadBusinessMessages";
const api = vi.hoisted(() => ({
  conversations: vi.fn(),
  unreadMessages: vi.fn(),
  chatSnapshot: vi.fn(),
  chatActivity: vi.fn(),
  list: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: api,
  NotificationService: { list: api.list },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/hooks/useRealtimeNotifications", () => ({ useRealtimeNotifications: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockResolvedValue([]);
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});
afterEach(cleanup);
function Harness({ ws }: { ws: Workspace }) {
  const unread = useUnreadBusinessMessages(ws, "actor", true);
  return (
    <>
      <NotificationBell
        unreadMessages={unread.data ? { count: unread.data.total, onOpen: () => {} } : undefined}
      />
      <BusinessMessagesTab ws={ws} />
    </>
  );
}
it.each(["pharmacy", "supplier"] as const)(
  "shows unread counts and automatically clears both inbox and bell when a %s views the message",
  async (business_type) => {
    const side = business_type === "pharmacy" ? "buyer" : "supplier";
    let seen = false;
    const pair = {
      buyerId: "buyer",
      supplierId: "supplier",
      side,
      name: "Partner",
      last: "Unread hello",
      at: "2026-12-08T10:00:00Z",
    };
    api.conversations.mockResolvedValue([pair]);
    api.unreadMessages.mockImplementation(async () => ({
      total: seen ? 0 : 1,
      conversations: seen ? [] : [{ buyerId: "buyer", supplierId: "supplier", side, unread: 1 }],
    }));
    api.chatSnapshot.mockResolvedValue({
      online: true,
      typing: false,
      messages: [
        {
          id: "message",
          buyer_pharmacy_id: "buyer",
          supplier_id: "supplier",
          sender_side: side === "buyer" ? "supplier" : "buyer",
          sender_id: "other",
          sender_name: "Partner",
          body: "Unread hello",
          created_at: "2026-12-08T10:00:00Z",
        },
      ],
    });
    api.chatActivity.mockImplementation(async (_buyer, _supplier, _side, _client, _typing, ids) => {
      if (ids?.includes("message")) seen = true;
    });
    const ws = {
      id: side,
      name: "Business",
      business_type,
      role: "owner",
      status: "active",
    } as Workspace;
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Harness ws={ws} />
      </QueryClientProvider>,
    );
    expect(await screen.findByLabelText("1 unread messages")).toHaveTextContent("1");
    expect(await screen.findByLabelText("1 unread messages from Partner")).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Notifications" }));
    fireEvent.click(screen.getByRole("button", { name: /Unread messages \(1\)/ }));
    expect(screen.getByLabelText("1 unread messages")).toBeInTheDocument();
    expect(api.chatActivity).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open conversation with Partner" }));
    await screen.findByRole("dialog", { name: "Conversation with Partner" });
    await waitFor(() =>
      expect(api.chatActivity).toHaveBeenCalledWith(
        "buyer",
        "supplier",
        side,
        expect.any(String),
        false,
        ["message"],
      ),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("1 unread messages")).not.toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("1 unread messages from Partner")).not.toBeInTheDocument();
  },
);
it("includes unread messages alongside order alerts in the bell total", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationBell
        incomingOrders={{ count: 2, onOpen: () => {} }}
        unreadMessages={{ count: 3, onOpen: () => {} }}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByLabelText("2 incoming pharmacy orders, 3 unread messages")).toHaveTextContent(
    "5",
  );
});
