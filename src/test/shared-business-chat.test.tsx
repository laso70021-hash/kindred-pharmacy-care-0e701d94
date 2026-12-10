import { cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { WholesaleChat } from "@/components/workspace/WholesaleChat";
import { useBusinessChatPresence } from "@/hooks/useBusinessChatPresence";
const api = vi.hoisted(() => ({
  chatSnapshot: vi.fn(),
  chatActivity: vi.fn(),
  sendChatMessage: vi.fn(),
  chatHeartbeat: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({ WholesaleService: api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
const incoming = {
  id: "incoming",
  buyer_pharmacy_id: "buyer",
  supplier_id: "supplier",
  sender_id: "partner",
  sender_side: "supplier",
  sender_name: "Supplier team",
  body: "Your order is ready",
  created_at: "2026-12-08T10:00:00Z",
  seen: false,
};
beforeEach(() => {
  vi.clearAllMocks();
  api.chatActivity.mockResolvedValue(undefined);
  api.chatHeartbeat.mockResolvedValue(undefined);
  api.sendChatMessage.mockResolvedValue("sent-id");
  api.chatSnapshot.mockResolvedValue({ messages: [incoming], online: true, typing: false });
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <WholesaleChat
      buyerId="buyer"
      supplierId="supplier"
      side="buyer"
      myName="Pharmacy"
      partnerName="Supplier"
      onClose={vi.fn()}
    />,
    { wrapper: wrapper(client) },
  );
  return client;
}
it("checks presence before showing offline, then shows online and acknowledges read messages", async () => {
  let resolve!: (value: unknown) => void;
  api.chatSnapshot.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  mount();
  expect(screen.getByText("Checking status…")).toBeInTheDocument();
  expect(screen.queryByText("Offline")).not.toBeInTheDocument();
  resolve({ messages: [incoming], online: true, typing: false });
  expect(await screen.findByText("Online")).toBeInTheDocument();
  await waitFor(() =>
    expect(api.chatActivity).toHaveBeenCalledWith(
      "buyer",
      "supplier",
      "buyer",
      expect.any(String),
      false,
      ["incoming"],
    ),
  );
});
it("replies to a specific message, sends immediately and retries using the same request", async () => {
  api.sendChatMessage
    .mockRejectedValueOnce(new Error("Connection lost"))
    .mockResolvedValue("sent-id");
  mount();
  await screen.findByText("Your order is ready");
  fireEvent.click(
    screen.getByRole("button", { name: "Reply to Supplier team: Your order is ready" }),
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
    target: { value: "Please deliver tomorrow" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByText("Please deliver tomorrow")).toBeInTheDocument();
  expect(await screen.findByText("Not sent")).toBeInTheDocument();
  const first = api.sendChatMessage.mock.calls[0];
  expect(first).toEqual([
    "buyer",
    "supplier",
    "buyer",
    "Please deliver tomorrow",
    expect.any(String),
    "incoming",
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Retry message" }));
  await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledTimes(2));
  expect(api.sendChatMessage.mock.calls[1]).toEqual(first);
  await waitFor(() => expect(screen.queryByText("Not sent")).not.toBeInTheDocument());
});
it("refreshes typing and Seen status from server data and deduplicates optimistic messages", async () => {
  const client = mount();
  await screen.findByText("Online");
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
    target: { value: "Thank you" },
  });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Message" }), { key: "Enter" });
  await waitFor(() => expect(api.sendChatMessage).toHaveBeenCalledOnce());
  const request = api.sendChatMessage.mock.calls[0]![4];
  api.chatSnapshot.mockResolvedValue({
    messages: [
      incoming,
      {
        ...incoming,
        id: "sent-id",
        body: "Thank you",
        sender_side: "buyer",
        sender_id: "actor",
        seen: true,
        client_request: request,
      },
    ],
    online: true,
    typing: true,
  });
  await client.invalidateQueries({ queryKey: ["business-chat"] });
  expect(await screen.findByText("Seen")).toBeInTheDocument();
  expect(screen.getAllByText("Thank you")).toHaveLength(1);
  expect(screen.getByText("Supplier is typing…")).toBeInTheDocument();
});
it("leases workspace presence without an open chat and cleans up only its own client", async () => {
  const client = new QueryClient();
  const first = renderHook(() => useBusinessChatPresence("supplier", "actor", true), {
    wrapper: wrapper(client),
  });
  const second = renderHook(() => useBusinessChatPresence("supplier", "actor", true), {
    wrapper: wrapper(client),
  });
  await waitFor(() => expect(api.chatHeartbeat).toHaveBeenCalledTimes(2));
  const firstId = api.chatHeartbeat.mock.calls[0]![1],
    secondId = api.chatHeartbeat.mock.calls[1]![1];
  expect(firstId).not.toBe(secondId);
  first.unmount();
  expect(api.chatHeartbeat).toHaveBeenCalledWith("supplier", firstId, false);
  expect(api.chatHeartbeat).not.toHaveBeenCalledWith("supplier", secondId, false);
  second.unmount();
});
