import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { SupplierPurchasingService, WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { PharmacyWorkspace } from "@/components/workspace/PharmacyWorkspace";
import type { Workspace } from "@/lib/pharmacy-types";
import { emptyEnterprise } from "@/lib/enterprise-elite";
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "actor" }, profile: null }) }));
vi.mock("@/hooks/useWorkspaceSubscription", () => ({
  useWorkspaceSubscription: (ws: Workspace) => ws,
}));
vi.mock("@/hooks/useSupplierOrderPush", () => ({
  SupplierOrderLive: () => null,
  useOrderPushLive: () => false,
}));
vi.mock("@/hooks/useBusinessChatPresence", () => ({ useBusinessChatPresence: () => {} }));
vi.mock("@/hooks/useIncomingSupplierOrders", () => ({ useIncomingSupplierOrders: () => ({}) }));
vi.mock("@/hooks/useUnreadBusinessMessages", () => ({ useUnreadBusinessMessages: () => ({}) }));
vi.mock("@/components/workspace/SupplierOrderArrival", () => ({
  SupplierOrderArrival: () => null,
}));
vi.mock("@/components/common/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/hooks/useInventoryScope", () => {
  const scope = {
    ready: true,
    branch: "branch",
    branches: [{ id: "branch", is_active: true, name: "Main" }],
    queryIds: ["branch"],
    products: [],
    batches: [],
    registerBranchGuard: () => () => {},
    key: (...parts: string[]) => parts,
    setBranch: vi.fn(),
  };
  return { useInventoryScope: () => scope };
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it.each(["supplier", "pharmacy"] as const)(
  "opens every granted %s page in an offline workspace",
  async (business_type) => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Offline")));
    vi.spyOn(SupplierPurchasingService, "snapshot").mockResolvedValue({
      suppliers: [{ id: "vendor", name: "Fixture supplier", active: true }],
      products: [],
      orders: [],
      returns: [],
      receipts: [],
    });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const ws: Workspace = {
      id: "business",
      role: "owner",
      name: "Fixture",
      city: null,
      status: "active",
      business_type,
      plan_name: "Enterprise Elite",
      plan_slug: "enterprise",
      enterprise: {
        ...emptyEnterprise("business"),
        active: true,
        features: ["custom_imports", "custom_pricing"],
      },
      trial_ends_at: null,
      subscription_ends_at: null,
      assigned_branch_ids: null,
      limits: { max_branches: 2, max_employees: 20 },
    };
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, networkMode: "offlineFirst", refetchInterval: false },
        mutations: { retry: false },
      },
    });
    if (business_type === "supplier") {
      window.history.replaceState(null, "", "/pharmacy?id=business#orders");
      vi.spyOn(WholesaleService, "orders").mockResolvedValue([{
        supplier_customer_id: null,
        revision: 1,
        id: "incoming",
        order_number: "WO-INCOMING",
        buyer_pharmacy_id: "buyer",
        buyer_name: "Fixture pharmacy",
        supplier_id: ws.id,
        supplier_name: ws.name,
        branch_id: "buyer-branch",
        branch_name: "Main",
        status: "payment_submitted",
        order_origin: "buyer",
        created_at: "2026-12-13T15:27:34Z",
        total_amount: 625,
        payment_method: "cash",
        payment_reference: "ROLLBACK-ONLY",
        receipt_path: null,
        supplier_note: null,
        reviewed_at: null,
        contact_name: null,
        contact_phone: null,
        delivery_address: null,
        delivery_note: null,
        items: [],
      } as WholesaleOrder]);
    }
    const { container } = render(
      <QueryClientProvider client={client}>
        <PharmacyWorkspace
          ws={ws}
          all={[ws]}
          userId="actor"
          onSwitch={vi.fn()}
          onSignOut={vi.fn()}
        />
      </QueryClientProvider>,
    );
    const sidebar = within(container.querySelector("aside")!);
    if (business_type === "supplier") {
      const page = within(container.querySelector("main")!);
      const newOrders = await page.findByRole("button", { name: "New orders 1" }, { timeout: 20000 });
      fireEvent.click(newOrders);
      expect(WholesaleService.orders).toHaveBeenCalledWith(ws.id, "supplier", null);
      const row = page.getByRole("row", { name: /WO-INCOMING/ });
      expect(row).toHaveTextContent("Fixture pharmacy");
      expect(row).toHaveTextContent("Payment proof received");
      expect(sidebar.getByRole("button", { name: "Sales Orders" })).toHaveTextContent("1");
    }
    expect(sidebar.getByRole("img", { name: "Afyadawa" }).getAttribute("src")).toContain(
      "/brand/afyadawa_logo_white.png",
    );
    expect(sidebar.getByText(business_type === "supplier" ? "Supplier" : "Pharmacy")).toBeVisible();
    const profile = sidebar.getByRole("button", { name: "Open profile" });
    expect(profile).toHaveTextContent("User");
    fireEvent.click(profile);
    const menu = await within(document.body).findByRole("dialog", { name: "User profile" });
    expect(within(menu).getByText("Account & password")).toBeVisible();
    expect(within(menu).getByRole("button", { name: "Sign out" })).toBeVisible();
    fireEvent.click(profile);
    fireEvent.click(within(container).getByRole("button", { name: "Open navigation" }));
    const drawer = await within(document.body).findByRole("dialog", { name: "Navigation" });
    fireEvent.click(within(drawer).getByRole("button", { name: "Open profile" }));
    expect(
      await within(document.body).findByRole("dialog", { name: "User profile" }),
    ).toBeVisible();
    expect(drawer).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole("button", { name: "Open profile" }));
    fireEvent.click(within(drawer).getByRole("button", { name: "POS" }));
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    const pages = Array.from(
      container.querySelectorAll<HTMLButtonElement>('nav [role="group"] button'),
    );
    expect(pages.length).toBeGreaterThan(25);
    expect(pages.some((p) => p.getAttribute("aria-label") === "Product & stock tools")).toBe(true);
    expect(pages.some((p) => p.getAttribute("aria-label") === ws.plan_name)).toBe(false);
    const failures: string[] = [];
    expect(new Set(pages.map((p) => p.getAttribute("aria-label"))).size).toBe(pages.length);
    for (const button of pages) {
      const label = button.getAttribute("aria-label")!;
      const group = button.closest<HTMLElement>('[role="group"]')!;
      if (group.hidden) fireEvent.click(group.previousElementSibling as HTMLElement);
      fireEvent.click(button);
      await waitFor(() => expect(button.getAttribute("aria-current")).toBe("page"), {
        timeout: 2000,
      });
      const body = container.querySelector<HTMLElement>("main fieldset")!;
      await waitFor(
        () => {
          if (body.querySelector('[aria-label="Loading workspace module"]'))
            throw Error(label + " loading");
          if (!body.textContent?.trim() && !body.querySelector("input,button,table,textarea"))
            throw Error(label + " empty");
        },
        { timeout: 20000 },
      );
      if (body.textContent?.includes("This module could not open")) failures.push(label);
      if (label === "Goods Receiving") {
        const form = within(body);
        const invoice = await form.findByLabelText("Supplier invoice #", {}, { timeout: 5000 });
        fireEvent.change(invoice, { target: { value: "DRAFT-1" } });
        fireEvent.click(pages.find((p) => p.getAttribute("aria-label") === "Overview")!);
        expect(invoice).toHaveValue("DRAFT-1");
        window.location.hash = "#imports";
        fireEvent(window, new Event("hashchange"));
        window.history.replaceState(null, "", window.location.pathname);
        expect(form.getByLabelText("Supplier invoice #")).toHaveValue("DRAFT-1");
        fireEvent.click(form.getByRole("button", { name: "Clear" }));
      }
      expect(container.querySelector("header h1")?.textContent).toBe(label);
    }
    client.clear();
    expect(failures).toEqual([]);
  },
  240000,
);
