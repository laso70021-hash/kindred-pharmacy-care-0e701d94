import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { StaffTab } from "@/components/workspace/StaffTab";
import type { Workspace } from "@/lib/pharmacy-types";
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/management.functions", () => ({ sendRecordEmail: vi.fn() }));
vi.mock("@/lib/staff.functions", () => ({ createStaffAccount: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/components/workspace/StaffAccessManagement", () => ({
  StaffAccessManagement: () => null,
}));
vi.mock("@/lib/pharmacy-service", () => ({
  WorkspaceService: {
    getStaff: async () => [
      {
        membership_id: "r",
        user_id: "r",
        full_name: "Fixture Rider",
        email: "r@example.test",
        role: "delivery_rider",
        is_active: true,
      },
      {
        membership_id: "c",
        user_id: "c",
        full_name: "Fixture Cashier",
        email: "c@example.test",
        role: "cashier",
        is_active: true,
      },
    ],
    getInvites: async () => [
      { id: "i", email: "r2@example.test", full_name: "Pending Rider", role: "delivery_rider" },
      { id: "j", email: "c2@example.test", full_name: "Pending Cashier", role: "cashier" },
    ],
    getBranches: async () => [],
  },
  EntryService: { references: async () => ({}), staffDetails: async () => [] },
}));
afterEach(cleanup);
function mount(limit: number) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StaffTab
        ws={
          {
            id: "business",
            role: "owner",
            status: "active",
            plan_name: "Fixture",
            limits: { max_employees: limit },
          } as Workspace
        }
        roleFilter="delivery_rider"
      />
    </QueryClientProvider>,
  );
}
it("shows only riders and their invites while counting all staff seats", async () => {
  mount(4);
  expect(await screen.findByText("Fixture Rider")).toBeTruthy();
  expect(await screen.findByText("Pending Rider")).toBeTruthy();
  expect(screen.queryByText("Fixture Cashier")).toBeNull();
  expect(screen.queryByText("Pending Cashier")).toBeNull();
  expect(screen.getByRole("button", { name: "Create account" })).toBeDisabled();
});
it("defaults new accounts to the delivery rider role", async () => {
  mount(10);
  await screen.findByText("Fixture Rider");
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(within(screen.getByRole("dialog")).getByLabelText("Role")).toHaveValue("delivery_rider");
});
