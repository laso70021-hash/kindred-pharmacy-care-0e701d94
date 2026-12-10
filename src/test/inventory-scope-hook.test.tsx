import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import type { Workspace, WsBatch, WsProduct } from "@/lib/pharmacy-types";

const auth = vi.hoisted(() => ({ user: { id: "owner" } }));
const service = vi.hoisted(() => ({
  getBranches: vi.fn(),
  getProducts: vi.fn(),
  getBatches: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: service,
  EntryService: { workspaceProduct: (row: unknown) => row },
}));

const workspace: Workspace = {
  id: "tenant",
  name: "Test",
  role: "owner",
  business_type: "pharmacy",
  city: null,
  status: "active",
  plan_name: "Plan",
  plan_slug: "plan",
  limits: { max_branches: 3, max_employees: 10 },
  trial_ends_at: null,
  subscription_ends_at: null,
};
const product: WsProduct = {
  id: "p",
  name: "Medicine",
  generic_name: "",
  sku: "P",
  barcode: "",
  dosage_form: "tablet",
  strength: "",
  cost_price: 10,
  selling_price: 20,
  min_stock_level: 5,
  is_active: true,
  is_prescription_required: false,
  image_path: null,
  image_src: null,
  stock: 70,
  stock_by_branch: {},
  branch_ids: ["hq", "pongwe", "mikocheni"],
  nearest_expiry: null,
  created_at: "2026-11-25",
};
const batch = (branch: string, quantity: number): WsBatch => ({
  id: branch,
  product_id: "p",
  product_name: "Medicine",
  branch_id: branch,
  batch_number: branch,
  quantity,
  cost_per_unit: 10,
  expiry_date: "2030-01-01",
  received_date: "2026-11-25",
  days_to_expiry: 100,
  created_at: "2026-11-25",
});
let sequence = 0;
function setup(role: Workspace["role"] = "owner", assigned?: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const ws = {
    ...workspace,
    id: `tenant-${++sequence}`,
    role,
    ...(assigned ? { assigned_branch_ids: assigned } : {}),
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useInventoryScope(ws), { wrapper }), client, ws };
}
beforeEach(() => {
  auth.user = { id: "owner" };
  service.getBranches.mockResolvedValue([
    { id: "pongwe", name: "Pongwe City" },
    { id: "hq", name: "HQ", is_main: true },
    { id: "mikocheni", name: "Mikocheni" },
  ]);
  service.getProducts.mockImplementation(
    async (_pid: string, _ids: string[] | null, batches?: () => Promise<WsBatch[]>) => {
      if (batches) await batches();
      return [product];
    },
  );
  service.getBatches.mockImplementation(async (_pid: string, ids: string[] | null) =>
    [batch("hq", 0), batch("pongwe", 50), batch("mikocheni", 20)].filter(
      (b) => ids === null || ids.includes(b.id),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("branch query lifecycle", () => {
  it("loads HQ only initially and never fetches an implicit aggregate", async () => {
    const { result, ws } = setup();
    await waitFor(() => expect(result.current.products).toHaveLength(1));
    expect(result.current.branch).toBe("hq");
    expect(result.current.products[0]?.stock).toBe(0);
    expect(service.getProducts).toHaveBeenCalledWith(ws.id, ["hq"], expect.any(Function));
    expect(service.getProducts).not.toHaveBeenCalledWith(ws.id, null);
  });
  it("removes previous inventory immediately while the next branch loads", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.products).toHaveLength(1));
    let complete: ((value: WsBatch[]) => void) | undefined;
    service.getBatches.mockImplementationOnce(
      () =>
        new Promise<WsBatch[]>((resolve) => {
          complete = resolve;
        }),
    );
    act(() => result.current.setBranch("pongwe"));
    expect(result.current.branch).toBe("pongwe");
    expect(result.current.products).toEqual([]);
    expect(result.current.batches).toEqual([]);
    await act(async () => complete?.([batch("pongwe", 50)]));
    await waitFor(() => expect(result.current.products[0]?.stock).toBe(50));
    expect(Object.keys(result.current.products[0]?.stock_by_branch ?? {})).toEqual(["pongwe"]);
  });
  it("shares the selected branch between tabs of the same workspace", async () => {
    const { result, client, ws } = setup();
    await waitFor(() => expect(result.current.branch).toBe("hq"));
    act(() => result.current.setBranch("mikocheni"));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const other = renderHook(() => useInventoryScope(ws), { wrapper });
    expect(other.result.current.branch).toBe("mikocheni");
    await waitFor(() => expect(other.result.current.products[0]?.stock).toBe(20));
  });
  it("updates the current page from the shared top-bar selection and honors an unsaved-work guard", async () => {
    const { result: page, client, ws } = setup();
    await waitFor(() => expect(page.current.branch).toBe("hq"));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const top = renderHook(() => useInventoryScope(ws, false, false), { wrapper });
    const guard = vi.fn(() => false);
    const unregister = page.current.registerBranchGuard(guard);
    act(() => top.result.current.setBranch("pongwe"));
    expect(guard).toHaveBeenCalledOnce();
    expect(page.current.branch).toBe("hq");
    unregister();
    act(() => top.result.current.setBranch("pongwe"));
    expect(page.current.branch).toBe("pongwe");
    expect(page.current.products).toEqual([]);
    await waitFor(() => expect(page.current.products[0]?.stock).toBe(50));
    expect(service.getProducts).toHaveBeenLastCalledWith(ws.id, ["pongwe"], expect.any(Function));
  });
  it("uses one concrete warehouse on transaction pages after an aggregate view", async () => {
    const { result, client, ws } = setup();
    await waitFor(() => expect(result.current.branch).toBe("hq"));
    act(() => result.current.setBranch(""));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const top = renderHook(() => useInventoryScope(ws, true, false), { wrapper });
    const page = renderHook(() => useInventoryScope(ws, true), { wrapper });
    expect(top.result.current.branch).toBe("hq");
    expect(page.result.current.branch).toBe("hq");
    expect(top.result.current.allowAll).toBe(false);
    act(() => top.result.current.setBranch("mikocheni"));
    expect(page.result.current.branch).toBe("mikocheni");
    await waitFor(() => expect(page.result.current.products[0]?.stock).toBe(20));
  });
  it("permits an owner to explicitly aggregate but denies staff aggregate and unassigned selection", async () => {
    const owner = setup();
    await waitFor(() => expect(owner.result.current.branch).toBe("hq"));
    act(() => owner.result.current.setBranch(""));
    await waitFor(() => expect(owner.result.current.products[0]?.stock).toBe(70));
    const staff = setup("cashier", ["pongwe", "mikocheni"]);
    await waitFor(() => expect(staff.result.current.branch).toBe("pongwe"));
    expect(staff.result.current.allowAll).toBe(false);
    act(() => {
      staff.result.current.setBranch("hq");
      staff.result.current.setBranch("");
    });
    expect(staff.result.current.branch).toBe("pongwe");
  });
  it("does not read inventory when branch authorization fails", async () => {
    service.getBranches.mockRejectedValue(new Error("Access denied"));
    const { result } = setup();
    await waitFor(() => expect(result.current.error?.message).toBe("Access denied"));
    expect(result.current.products).toEqual([]);
    expect(result.current.batches).toEqual([]);
    expect(service.getProducts).not.toHaveBeenCalled();
    expect(service.getBatches).not.toHaveBeenCalled();
  });
  it("separates cached inventory and selections by authenticated user", async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.branch).toBe("hq"));
    act(() => result.current.setBranch("pongwe"));
    auth.user = { id: "another-user" };
    rerender();
    expect(result.current.products).toEqual([]);
    await waitFor(() => expect(result.current.branch).toBe("hq"));
    expect(result.current.key("products")).toContain("another-user");
  });
});

it("shares one branch-scoped batch request between product mapping and batch display", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.products).toHaveLength(1));
  expect(service.getBatches).toHaveBeenCalledTimes(1);
});
