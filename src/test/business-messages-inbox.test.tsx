import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Workspace } from "@/lib/pharmacy-types";
import { BusinessMessagesTab } from "@/components/workspace/BusinessMessagesTab";
const conversations = vi.hoisted(() => vi.fn());
vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: {
    conversations,
    unreadMessages: async () => ({ total: 0, conversations: [] }),
  },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/components/workspace/WholesaleChat", () => ({
  WholesaleChat: ({ buyerId, supplierId, side }: any) => (
    <div>
      Thread {buyerId} / {supplierId} / {side}
    </div>
  ),
}));
afterEach(cleanup);
it.each(["pharmacy", "supplier"] as const)(
  "uses the authorized conversation side for the %s inbox",
  async (business_type) => {
    conversations.mockResolvedValue([
      {
        buyerId: "workspace",
        supplierId: "vendor",
        side: "buyer",
        name: "Vendor",
        last: "Purchase reply",
        at: null,
      },
      {
        buyerId: "customer",
        supplierId: "workspace",
        side: "supplier",
        name: "Customer",
        last: "Customer reply",
        at: "2026-12-08T10:00:00Z",
      },
    ]);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <BusinessMessagesTab
          ws={{ id: "workspace", name: "Business", role: "owner", business_type } as Workspace}
        />
      </QueryClientProvider>,
    );
    await screen.findByText("Vendor");
    expect(screen.queryByText("Invalid Date")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open conversation with Vendor" }));
    expect(screen.getByText("Thread workspace / vendor / buyer")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open conversation with Customer" }));
    expect(screen.getByText("Thread customer / workspace / supplier")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search conversations" }), {
      target: { value: "Purchase reply" },
    });
    expect(
      screen.getByRole("button", { name: "Open conversation with Vendor" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open conversation with Customer" }),
    ).not.toBeInTheDocument();
  },
);
