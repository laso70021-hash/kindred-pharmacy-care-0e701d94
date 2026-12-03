import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { Workspace } from "@/lib/pharmacy-types";
const mock = vi.hoisted(() => ({ workspaces: [] as Workspace[] }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => options,
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string;
    search?: { id?: string };
    children: ReactNode;
  }) => (
    <a {...props} href={`${to}${search?.id ? `?id=${encodeURIComponent(search.id)}` : ""}`}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "owner" }, profile: null, isSuperAdmin: false, signOut: vi.fn() }),
}));
vi.mock("@/components/common/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/registration/RegistrationWizard", () => ({ RegistrationWizard: () => null }));
vi.mock("@/components/registration/PaymentProofForm", () => ({ PaymentProofForm: () => null }));
vi.mock("@/components/account/ChangePasswordCard", () => ({ ChangePasswordCard: () => null }));
vi.mock("@/components/account/ProfileCard", () => ({ ProfileCard: () => null }));
vi.mock("@/components/account/SubscriptionBanner", () => ({ SubscriptionBanner: () => null }));
vi.mock("@/lib/pharmacy-service", () => ({
  PharmacyService: { getMyBusiness: async () => null, getPlans: async () => [] },
  WorkspaceService: { myInvitations: async () => [], listWorkspaces: async () => mock.workspaces },
}));
import { AccountPage } from "@/routes/_authenticated/account";
beforeEach(() => {
  mock.workspaces = [];
});
afterEach(cleanup);
function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AccountPage />
    </QueryClientProvider>,
  );
}
it.each(["pharmacy", "supplier"] as const)(
  "shows the same approved trial dashboard entry for %s owners without a payment requirement",
  async (business_type) => {
    mock.workspaces = [
      {
        id: "actual-business-id",
        name: "Business",
        business_type,
        role: "owner",
        status: "trial",
        plan_slug: "starter",
      } as Workspace,
    ];
    mount();
    const link = await screen.findByRole("link", {
      name: business_type === "supplier" ? "Open Supplier Dashboard" : "Open Pharmacy Dashboard",
    });
    expect(link).toHaveAttribute("href", "/pharmacy?id=actual-business-id");
  },
);
it.each(["pending", "rejected", "suspended"] as const)(
  "keeps %s suppliers on account/approval flow",
  async (status) => {
    mock.workspaces = [
      { id: "business", business_type: "supplier", role: "owner", status } as Workspace,
    ];
    mount();
    await screen.findByRole("heading", { name: "Register your business" });
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "Open Supplier Dashboard" })).toBeNull(),
    );
  },
);
it("links approved supplier staff to their actual assigned business", async () => {
  mock.workspaces = [
    {
      id: "assigned-supplier",
      name: "Supplier business",
      business_type: "supplier",
      role: "manager",
      status: "trial",
    } as Workspace,
  ];
  mount();
  expect(await screen.findByRole("link", { name: "Open Supplier Dashboard" })).toHaveAttribute(
    "href",
    "/pharmacy?id=assigned-supplier",
  );
});
