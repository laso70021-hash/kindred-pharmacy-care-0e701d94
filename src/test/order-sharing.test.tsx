import { it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OrderSharing } from "@/components/workspace/OrderSharing";
import type { WholesaleOrder } from "@/lib/pharmacy-service";
const mocks = vi.hoisted(() => ({ readers: vi.fn() }));
vi.mock("@/lib/pharmacy-service", () => ({ WholesaleService: { readers: mocks.readers } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "viewer" } }) }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("records a view only after opening the shared panel and distinguishes old versions", async () => {
  mocks.readers.mockResolvedValue([
    { name: "Buyer member", seenAt: "2026-12-02T10:00:00Z", revision: 1, current: false },
  ]);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OrderSharing
        order={{ id: "order", order_number: "QR-1", revision: 2 } as WholesaleOrder}
        onRefresh={() => {}}
      />
    </QueryClientProvider>,
  );
  expect(mocks.readers).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Open shared order · seen by" }));
  await waitFor(() => expect(mocks.readers).toHaveBeenCalledWith("order", true));
  expect(await screen.findByText(/Buyer member/)).toHaveTextContent("Seen an earlier version");
});
