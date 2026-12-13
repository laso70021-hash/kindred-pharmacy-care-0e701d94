import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MarketplaceTab } from "@/components/workspace/MarketplaceTab";
import type { Workspace } from "@/lib/pharmacy-types";

vi.mock("@/lib/pharmacy-service", () => ({
  WholesaleService: {
    catalog: async () => [
      {
        product_id: "paper",
        supplier_id: "supplier",
        supplier_name: "Test supplier",
        name: "Paper",
        stock: 35,
        unit_price: 625,
      },
    ],
    suppliers: async () => [],
  },
  WorkspaceService: { getBranches: async () => [] },
}));
vi.mock("@/components/workspace/WholesaleChat", () => ({
  usePartnerOnline: () => false,
  OnlineBadge: () => null,
}));
vi.mock("@/components/workspace/PurchaseListPanel", () => ({ PurchaseListPanel: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));

afterEach(cleanup);

it("keeps typed bucket quantities, product controls and restock totals in sync", async () => {
  const ws = { id: "buyer", status: "active", role: "owner" } as Workspace;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MarketplaceTab ws={ws} userId="owner" onOrdered={vi.fn()} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Test supplier/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add to bucket" }));
  const bucket = screen.getByLabelText("Bucket quantity Paper");
  const card = screen.getByLabelText("Product quantity Paper");
  fireEvent.change(bucket, { target: { value: "" } });
  expect(bucket).toHaveValue(null);
  fireEvent.change(bucket, { target: { value: "1" } });
  fireEvent.change(bucket, { target: { value: "12" } });
  expect(card).toHaveValue(12);
  expect(screen.getByText("TZS 7,500")).toBeVisible();
  fireEvent.change(card, { target: { value: "" } });
  fireEvent.blur(card);
  expect(card).toHaveValue(12);
  fireEvent.change(card, { target: { value: "99" } });
  expect(bucket).toHaveValue(35);
  const row = within(screen.getByRole("listitem"));
  expect(row.getByRole("button", { name: "More" })).toBeDisabled();
  fireEvent.click(row.getByRole("button", { name: "Less" }));
  expect(card).toHaveValue(34);
  fireEvent.click(row.getByRole("button", { name: "Remove" }));
  expect(screen.queryByLabelText("Bucket quantity Paper")).toBeNull();
});
