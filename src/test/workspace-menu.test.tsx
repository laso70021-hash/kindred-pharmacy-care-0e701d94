import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WorkspaceNavigation } from "@/components/workspace/WorkspaceNavigation";
import { WORKSPACE_ICONS } from "@/components/workspace/workspace-icons";
import {
  accessibleWorkspaceTab,
  arrangeWorkspaceNavigation,
  workspaceStartTab,
} from "@/lib/workspace-navigation";
afterEach(cleanup);
const items = arrangeWorkspaceNavigation(
  ["settings", "inventory", "pos", "overview", "orders", "expenses", "reports"].map((id) => ({
    id,
    s: "old",
    label: id,
    Icon: WORKSPACE_ICONS[id]!,
  })),
);
it("pins POS and dashboard, follows the shared group order and preserves granted destinations", () => {
  expect(items.map((n) => n.id)).toEqual([
    "pos",
    "overview",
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
    "Inventory Workspace",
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
    expect(screen.getByRole("button", { name: "Inventory Workspace" })).toHaveAttribute(
      "aria-expanded",
      "true",
    ),
  );
  expect(screen.queryByRole("button", { name: "orders" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sales" }));
  fireEvent.click(screen.getByRole("button", { name: "orders" }));
  expect(navigate).toHaveBeenCalledWith("orders");
  fireEvent.click(screen.getByRole("button", { name: "Inventory Workspace" }));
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
