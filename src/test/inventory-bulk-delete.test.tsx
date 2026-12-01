import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { InventoryTab } from "@/components/workspace/InventoryTab";
import type { Workspace, WsProduct } from "@/lib/pharmacy-types";

const services = vi.hoisted(() => ({
  remove: vi.fn(async () => ({ deleted: 1, kept: 1, keptProducts: [{id:'p2',reasons:['Remaining quantity in inventory batches (including expired stock)']}] })),
  deactivate: vi.fn(async()=>({deactivated:1,kept:0})),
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
  WorkspaceService: { deleteProducts: services.remove, deactivateProducts:services.deactivate },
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
vi.mock("@/components/common/PublicProductImageScan", () => ({
  PublicProductImageScan: () => null,
}));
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
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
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
  fireEvent.click(screen.getByRole("button", { name: "Permanently delete 2 products" }));
  await waitFor(() => expect(services.remove).toHaveBeenCalledWith("business", ["p1", "p2"]));
  await screen.findByRole('dialog',{name:'Products retained'});
  expect(screen.getByText('Remaining quantity in inventory batches (including expired stock)')).toBeInTheDocument();
  expect(services.deactivate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Mark retained products inactive'}));
  await waitFor(()=>expect(services.deactivate).toHaveBeenCalledWith('business',['p2']));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(services.success).toHaveBeenCalledWith(expect.stringContaining("1 kept"));
  expect(screen.getByRole("button", { name: "Delete selected (0)" })).toBeDisabled();
});
