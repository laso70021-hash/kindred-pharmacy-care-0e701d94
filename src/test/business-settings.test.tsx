import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { BusinessSettings } from "@/components/workspace/BusinessSettings";
import type { Workspace } from "@/lib/pharmacy-types";
vi.mock("@/lib/pharmacy-service", () => ({
  EntryService: {
    list: async () => [{ name: "Fixture pharmacy", email: "fixture@example.test" }],
    references: async () => ({}),
  },
}));
vi.mock("@/components/workspace/ShiftSettings", () => ({
  ShiftSettings: ({ section }: { section: string }) => <div>Settings section: {section}</div>,
}));
vi.mock("@/components/workspace/BusinessHoursDashboard", () => ({
  BusinessHoursDashboard: () => <div>Business Hours dashboard</div>,
}));
vi.mock("@/components/workspace/ShelvesTab", () => ({
  ShelvesTab: () => <div>Shelf management</div>,
}));
vi.mock("@/components/workspace/StaffTab", () => ({
  StaffTab: ({ roleFilter }: { roleFilter?: string }) => <div>Staff filter: {roleFilter}</div>,
}));
afterEach(cleanup);
const owner = {
  id: "a",
  name: "Fixture pharmacy",
  city: "Dar es Salaam",
  role: "owner",
  status: "active",
  business_type: "pharmacy",
} as Workspace;
function mount(ws = owner) {
  const navigate = vi.fn(),
    switchBusiness = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BusinessSettings
        ws={ws}
        all={[owner, { ...owner, id: "other", name: "Other business", role: "cashier" }]}
        onSwitch={switchBusiness}
        onNavigate={navigate}
        allowedTabs={["staff", "branches"]}
      />
    </QueryClientProvider>,
  );
  return { navigate, switchBusiness };
}
it("opens the dedicated opening-hours editor and returns to settings cards", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Manage Business Hours" }));
  expect(screen.getByText("Business Hours dashboard")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to Settings" }));
  expect(screen.getByRole("button", { name: "Manage Business Profile" })).toBeTruthy();
});
it("reuses profile data and only lists businesses actually owned by this user", async () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Manage Business Profile" }));
  expect(await screen.findByText("fixture@example.test")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to Settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Manage My Businesses" }));
  expect(screen.queryByText("Other business")).toBeNull();
  expect(screen.getByRole("button", { name: "Open business" })).toBeTruthy();
});
it("links staff and branches to existing modules and keeps owner controls out of platform views", () => {
  const { navigate } = mount({ ...owner, role: "admin" });
  expect(screen.queryByRole("button", { name: "Manage Business Hours" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Manage Staff & Roles" }));
  expect(navigate).toHaveBeenCalledWith("staff");
});

it("opens shelf management and the filtered rider workflow from Settings", () => {
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Manage Shelves" }));
  expect(screen.getByText("Shelf management")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Back to Settings" }));
  fireEvent.click(screen.getByRole("button", { name: "Manage Delivery Riders" }));
  expect(screen.getByText("Staff filter: delivery_rider")).toBeTruthy();
});
