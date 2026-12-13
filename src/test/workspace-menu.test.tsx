import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { MobileNavigation } from "@/components/common/MobileNavigation";
import { WORKSPACE_ICONS } from "@/components/workspace/workspace-icons";
import {
  accessibleWorkspaceTab,
  arrangeWorkspaceNavigation,
  workspaceStartTab,
} from "@/lib/workspace-navigation";
afterEach(cleanup);
it("keeps the mobile drawer open for filtering and closes it on destination selection", async () => {
  const navigate = vi.fn();
  render(
    <MobileNavigation>
      <WorkspaceNavigation items={items} active="pos" collapsed={false} onNavigate={navigate} />
    </MobileNavigation>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
  fireEvent.click(await screen.findByRole("button", { name: "Sales" }));
  const search = screen.getByRole("textbox", { name: "Search workspace pages" });
  fireEvent.change(search, { target: { value: "orders" } });
  fireEvent.click(screen.getByRole("button", { name: "Clear page search" }));
  expect(screen.getByRole("button", { name: "orders" })).toBeVisible();
  fireEvent.change(search, { target: { value: "orders" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(navigate).toHaveBeenCalledWith("orders");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("searches permitted pages across closed groups and restores the current page", () => {
  const navigate = vi.fn();
  render(
    <WorkspaceNavigation
      items={items}
      active="inventory"
      collapsed={false}
      onNavigate={navigate}
    />,
  );
  const search = screen.getByRole("textbox", { name: "Search workspace pages" });
  fireEvent.change(search, { target: { value: "sales ord" } });
  expect(screen.getByRole("button", { name: "orders" })).toBeVisible();
  fireEvent.keyDown(search, { key: "Enter" });
  expect(navigate).toHaveBeenCalledWith("orders");
  expect(search).toHaveValue("");
  fireEvent.change(search, { target: { value: "billing" } });
  expect(screen.getByRole("status")).toHaveTextContent("No matching pages");
  fireEvent.keyDown(search, { key: "Enter" });
  expect(navigate).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(search, { key: "Escape" });
  expect(screen.getByRole("button", { name: "inventory" })).toHaveAttribute("aria-current", "page");
});
const items = arrangeWorkspaceNavigation(
  ["settings", "inventory", "pos", "overview", "orders", "expenses", "reports"].map((id) => ({
    id,
    s: "old",
    label: id,
    Icon: WORKSPACE_ICONS[id]!,
  })),
);
it("pins Overview above POS and preserves the shared group order and granted destinations", () => {
  expect(items.slice(0, 2).map((n) => n.label)).toEqual(["Overview", "POS"]);
  expect(items.map((n) => n.id)).toEqual([
    "overview",
    "pos",
    "orders",
    "inventory",
    "expenses",
    "reports",
    "settings",
  ]);
  expect(items.map((n) => n.s)).toEqual([
    "Workspace",
    "Workspace",
    "Sales",
    "Inventory",
    "Accounting",
    "Reports",
    "Settings",
  ]);
  expect(workspaceStartTab()).toBe("pos");
  expect(
    accessibleWorkspaceTab(
      workspaceStartTab(),
      items.filter((n) => n.id !== "pos"),
    ),
  ).toBe("overview");
  expect(
    arrangeWorkspaceNavigation(items.filter((n) => n.id === "inventory")).map((n) => n.id),
  ).toEqual(["inventory"]);
});
it("uses a distinct icon for every registered destination", () => {
  expect(new Set(Object.values(WORKSPACE_ICONS)).size).toBe(Object.keys(WORKSPACE_ICONS).length);
});
it("keeps POS visible while groups collapse and opens the active group", async () => {
  const navigate = vi.fn();
  const page = render(
    <WorkspaceNavigation
      items={items}
      active="inventory"
      collapsed={false}
      onNavigate={navigate}
    />,
  );
  expect(screen.getByRole("button", { name: "POS" })).toBeVisible();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Inventory" })).toHaveAttribute(
      "aria-expanded",
      "true",
    ),
  );
  expect(screen.queryByRole("button", { name: "orders" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sales" }));
  fireEvent.click(screen.getByRole("button", { name: "orders" }));
  expect(navigate).toHaveBeenCalledWith("orders");
  fireEvent.click(screen.getByRole("button", { name: "Inventory" }));
  expect(screen.queryByRole("button", { name: "inventory" })).toBeNull();
  page.rerender(
    <WorkspaceNavigation items={items} active="expenses" collapsed={false} onNavigate={navigate} />,
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "expenses" })).toHaveAttribute(
      "aria-current",
      "page",
    ),
  );
});
it("shows the new order count on Sales before expanding the group", () => {
  render(
    <WorkspaceNavigation
      items={items}
      active="pos"
      collapsed={false}
      onNavigate={() => {}}
      badges={{ orders: { count: 2, label: "2 new pharmacy orders" } }}
    />,
  );
  const group = screen.getByRole("button", { name: /Sales/ });
  expect(group).toHaveTextContent("2");
  fireEvent.click(group);
  expect(screen.getByRole("button", { name: "orders" })).toHaveTextContent("2");
});
it("keeps all permitted destinations accessible in the compact sidebar", () => {
  render(
    <WorkspaceNavigation
      items={items}
      active="pos"
      collapsed
      onNavigate={() => {}}
      badges={{ orders: { count: 3, label: "3 incoming orders" } }}
    />,
  );
  expect(screen.getByRole("button", { name: "inventory" })).toBeVisible();
  expect(screen.getByRole("button", { name: "POS" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByLabelText("3 incoming orders")).toBeVisible();
});

it("places pharmacy clinical sales and incoming purchasing in their own sections", () => {
  const modules = ["rx", "orders", "deliveries", "sales-reports", "pos"].map((id) => ({
    id,
    s: "old",
    label: id,
  }));
  const pharmacy = arrangeWorkspaceNavigation(modules, "pharmacy");
  expect(pharmacy.find((n) => n.id === "rx")?.s).toBe("Sales");
  expect(pharmacy.find((n) => n.id === "orders")?.s).toBe("Purchasing");
  expect(pharmacy.find((n) => n.id === "deliveries")?.s).toBe("Purchasing");
  expect(arrangeWorkspaceNavigation(modules, "supplier").find((n) => n.id === "orders")?.s).toBe(
    "Sales",
  );
  expect(pharmacy[0]?.id).toBe("pos");
});
