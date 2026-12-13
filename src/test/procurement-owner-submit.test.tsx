import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProcurementTab } from "@/components/workspace/ProcurementTab";
import { procurementOnOrder, type ProcurementRequest } from "@/lib/procurement";
import type { Workspace } from "@/lib/pharmacy-types";
const service = vi.hoisted(() => ({
  snapshot: vi.fn(),
  submitOrder: vi.fn(),
  submit: vi.fn(),
  save: vi.fn(),
  catalog: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  ProcurementService: service,
  WholesaleService: { catalog: service.catalog, orders: async () => [] },
}));
vi.mock("@/hooks/useInventoryScope", () => ({
  useInventoryScope: () => ({
    branch: "branch",
    branches: [{ id: "branch", name: "Main", code: "MAIN", is_active: true }],
    products: [],
    ready: true,
    isLoading: false,
    setBranch: vi.fn(),
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: service.error } }));
const request: ProcurementRequest = {
  id: "request",
  number: "PR-TEST",
  pharmacy_id: "buyer",
  branch_id: "branch",
  created_by: "owner",
  approver_id: null,
  status: "pending_approval",
  revision: 2,
  expected_delivery: null,
  payment_terms: null,
  note: null,
  created_at: "2026-12-08T00:00:00Z",
  updated_at: "2026-12-08T00:00:00Z",
  total: 200,
  events: [],
  orders: [],
  items: [
    {
      product_id: "buyer-product",
      supplier_product_id: "supplier-product",
      supplier_id: "chosen-supplier",
      name: "Medicine",
      strength: null,
      quantity: 2,
      unit_cost: 100,
      stock: 0,
      daily_rate: 0,
    },
  ],
};
const ws: Workspace = {
  id: "buyer",
  name: "Pharmacy",
  business_type: "pharmacy",
  city: null,
  role: "owner",
  status: "active",
  plan_name: "Pro",
  plan_slug: "pro",
  limits: { max_branches: 3, max_employees: 10 },
  trial_ends_at: null,
  subscription_ends_at: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  service.catalog.mockResolvedValue([{product_id:'supplier-product',supplier_id:'chosen-supplier',stock:10}]);
  service.snapshot.mockResolvedValue({
    available: true,
    requests: [request],
    approvers: [],
    can_approve: true,
  });
  service.submitOrder.mockResolvedValue({
    ...request,
    status: "approved",
    revision: 3,
    orders: [{ supplier_id: "chosen-supplier", order_id: "order" }],
  });
});
afterEach(cleanup);
function open(workspace = ws) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProcurementTab
        ws={workspace}
        userId="owner"
        seed={null}
        onOrders={vi.fn()}
      />
    </QueryClientProvider>,
  );
}
it("lets the owner send their pending request directly to its selected suppliers", async () => {
  open();
  expect(screen.queryByRole("button", { name: /Back to .*Dashboard/ })).toBeNull();
  expect(screen.getByRole("button", { name: "New purchase request" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Supplier orders" })).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Open request →" }));
  expect(screen.queryByText(/Another authorized approver must review it/)).not.toBeInTheDocument();
  expect(screen.getByText(/Submit this order to authorize your purchase/)).toBeInTheDocument();
  fireEvent.click(
    screen.getAllByRole("button", { name: "Submit order to selected suppliers" })[0]!,
  );
  await waitFor(() =>
    expect(service.submitOrder).toHaveBeenCalledWith("request", 2, expect.any(String)),
  );
  expect(service.submit).not.toHaveBeenCalled();
  expect(service.save).not.toHaveBeenCalled();
  expect(await screen.findByText("Sent to 1 selected supplier")).toBeInTheDocument();
});
it("does not offer owner authorization to staff on a pending request", async () => {
  open({ ...ws, role: "inventory_manager" });
  fireEvent.click(await screen.findByRole("button", { name: "Open request →" }));
  expect(
    screen.queryByRole("button", { name: "Submit order to selected suppliers" }),
  ).not.toBeInTheDocument();
});
it.each([0,1])('blocks a two-unit purchase when supplier availability is %i',async(stock)=>{
 service.catalog.mockResolvedValue([{product_id:'supplier-product',supplier_id:'chosen-supplier',stock}]);
 open();fireEvent.click(await screen.findByRole('button',{name:'Open request →'}));
 fireEvent.click(screen.getAllByRole('button',{name:'Submit order to selected suppliers'})[0]!);
 await waitFor(()=>expect(service.error).toHaveBeenCalledWith(expect.stringContaining(`only ${stock} available`)));
 expect(service.submitOrder).not.toHaveBeenCalled();
});
it("counts accepted order changes instead of stale approved draft quantities", () => {
  const approved = {
    ...request,
    status: "approved" as const,
    orders: [{ supplier_id: "chosen-supplier", order_id: "order" }],
  };
  expect(
    procurementOnOrder(
      [approved],
      [
        {
          id: "order",
          status: "quoted",
          items: [{ supplier_product_id: "supplier-product", quantity: 5 }],
        },
      ],
    ),
  ).toEqual({ "buyer-product": 5 });
  expect(
    procurementOnOrder(
      [approved],
      [
        {
          id: "order",
          status: "quoted",
          items: [{ supplier_product_id: "replacement", quantity: 5 }],
        },
      ],
    ),
  ).toEqual({});
  expect(
    procurementOnOrder(
      [approved],
      [
        {
          id: "order",
          status: "completed",
          items: [{ supplier_product_id: "supplier-product", quantity: 5 }],
        },
      ],
    ),
  ).toEqual({});
});
