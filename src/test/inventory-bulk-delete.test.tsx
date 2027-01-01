import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { InventoryTab } from "@/components/workspace/InventoryTab";
import type { Workspace, WsProduct } from "@/lib/pharmacy-types";

const services = vi.hoisted(() => ({
  remove: vi.fn(async () => ({ deleted: 1, archived: 1, kept: 1, reasons: { already_archived: 1 } })),
  success: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));
const products: WsProduct[] = [1, 2].map((n) => ({
  id: `p${n}`,
  name: `Medicine ${n}`,
  sku: `SKU${n}`,
  generic_name: "",
  barcode: "",
  dosage_form: "Tablet",
  strength: "",
  cost_price: 0,
  selling_price: 0,
  min_stock_level: 0,
  is_active: true,
  is_prescription_required: false,
  image_path: null,
  image_src: null,
  stock: 0,
  stock_by_branch: { a: 0 },
  branch_ids: ["a"],
  nearest_expiry: null,
  created_at: "2026-11-26",
}));
vi.mock("@/lib/pharmacy-service", () => ({
  EntryService: { list: vi.fn(async () => []), references: vi.fn(async () => ({})) },
  WorkspaceService: {
    deleteProducts: services.remove,
    previewProductDeletion: vi.fn(async () => ({ deleted: 1, kept: 1 })),
  },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    products,
    batches: [],
    branches: [{ id: "a", name: "HQ" }],
    branch: "a",
    setBranch: vi.fn(),
    allowAll: false,
    isLoading: false,
    error: null,
    key: (kind: string) => ["ws", "business", kind],
  }),
}));
vi.mock("@/components/common/ProductImage", () => ({ ProductImage: () => null }));

vi.mock("@/components/workspace/EntryForm", () => ({ EntryForm: () => null }));
vi.mock("sonner", () => ({
  toast: { success: services.success, info: services.info, error: services.error },
}));
const ws: Workspace = {
  id: "business",
  name: "Pharmacy",
  business_type: "pharmacy",
  city: null,
  role: "owner",
  status: "active",
  plan_name: "Plan",
  plan_slug: "plan",
  limits: { max_branches: 3, max_employees: 5 },
  trial_ends_at: null,
  subscription_ends_at: null,
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("bulk deletes from the inventory grid only after confirmation, reports kept products and clears selection", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const dependentKeys = [
    ["ws", "business", "operational-report", "a"],
    ["ws", "business", "historical-valuation", "a"],
    ["enterprise-product-choices", "business", "a"],
    ["daily-dashboard-stock", "business", "owner"],
    ["business-dashboard-v2", "business", "owner"],
    ["bulk-history", "business", "a"],
  ];
  for (const key of [...dependentKeys, ["ws", "another-business", "products"]])
    client.setQueryData(key, { cached: true });
  render(
    <QueryClientProvider client={client}>
      <InventoryTab ws={ws} userId="owner" />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Select all matching (2)" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete selected (2)" }));
  expect(services.remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(services.remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected (2)" }));
  fireEvent.change(screen.getByLabelText("Type DELETE to confirm product deletion"), {
    target: { value: "DELETE" },
  });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Remove 2 products" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove 2 products" }));
  await waitFor(() =>
    expect(services.remove).toHaveBeenCalledWith(
      "business",
      ["p1", "p2"],
      expect.objectContaining({
        branch: "a",
        removeUnusedStock: false,
        request: expect.any(String),
      }),
    ),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(services.success).toHaveBeenCalledWith(
    "Removed 2 product(s) from this branch: 1 deleted, 1 archived · 1 kept: 1 already archived",
  );
  expect(screen.getByRole("button", { name: "Delete selected (0)" })).toBeDisabled();
  await waitFor(() => {
    for (const key of dependentKeys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });
  expect(client.getQueryState(["ws", "another-business", "products"])?.isInvalidated).toBe(false);
});
