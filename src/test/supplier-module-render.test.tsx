import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ rpc: vi.fn(), conversations: vi.fn(), orders: vi.fn() }));
vi.mock("@/lib/cloudhike-browser-client", () => ({ cloudhike: { rpc: api.rpc } }));
vi.mock("@/lib/pharmacy-service", () => ({
  SupplierPortalService: { conversations: api.conversations },
  WholesaleService: { orders: api.orders, conversations: api.conversations, unreadMessages: async () => ({total:0,conversations:[]}) },
  NotificationService: {},
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" } }) }));
vi.mock("@/hooks/useInventoryScope", () => ({ useInventoryScope: () => ({}) }));
vi.mock("@/components/workspace/WholesaleChat", () => ({ WholesaleChat: () => null }));
vi.mock("@/components/common/PublicProductImageScan", () => ({
  PublicProductImageScan: () => null,
}));
vi.mock("@/components/common/ProductImage", () => ({ ProductImage: () => null }));
import { MarketDemandTab } from "@/components/workspace/MarketDemandTab";
import { SupplierMessages } from "@/components/workspace/SupplierPortal";
import type { Workspace } from "@/lib/pharmacy-types";
const ws = { id: "supplier", role: "owner", business_type: "supplier" } as Workspace;
afterEach(cleanup);
function mount(node: React.ReactNode) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );
}
it("renders Market Demand on first opening and with loaded demand", async () => {
  api.rpc.mockResolvedValue({
    data: [
      {
        product: "Medicine",
        strength: "",
        units_90d: "4000",
        units_30d: "4000",
        units_prev_30d: "0",
        pharmacies: "2",
        your_stock: "0",
      },
    ],
    error: null,
  });
  mount(<MarketDemandTab ws={ws} />);
  expect(await screen.findByRole("cell", { name: /Medicine/ })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "4,000" })).toBeInTheDocument();
});
it("keeps a malformed demand response inside the module and retries the query", async () => {
  api.rpc
    .mockResolvedValueOnce({ data: [{ product: "Broken", units_30d: null }], error: null })
    .mockResolvedValue({ data: [], error: null });
  mount(<MarketDemandTab ws={ws} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load market demand");
  const { fireEvent } = await import("@testing-library/react");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/Not enough sales/)).toBeInTheDocument();
});
it("shows message failures with retry rather than reporting an empty inbox", async () => {
  api.conversations.mockRejectedValue(new Error("Connection unavailable"));
  api.orders.mockResolvedValue([]);
  mount(<SupplierMessages ws={ws} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Connection unavailable");
  expect(screen.queryByText(/No conversations yet/)).not.toBeInTheDocument();
});
it("renders Messages on first opening and after loading", async () => {
  api.conversations.mockResolvedValue([
    { buyerId: "buyer", name: "Buyer pharmacy", last: "Hello", at: "2026-12-03" },
  ]);
  api.orders.mockResolvedValue([]);
  mount(<SupplierMessages ws={ws} />);
  expect(await screen.findByText("Buyer pharmacy")).toBeInTheDocument();
});
