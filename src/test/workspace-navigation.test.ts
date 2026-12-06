import { expect, it } from "vitest";
import { accessibleWorkspaceTab } from "@/lib/workspace-navigation";
import { hasPermission } from "@/lib/access";
import { STAFF_ROLES, resolveWorkspaceRole } from "@/lib/workspace";
import type { Workspace } from "@/lib/pharmacy-types";
it("opens an assigned module when the default dashboard was not granted", () => {
  expect(accessibleWorkspaceTab("overview", [{ id: "pos" }, { id: "shifts" }])).toBe("pos");
  expect(accessibleWorkspaceTab("shifts", [{ id: "pos" }, { id: "shifts" }])).toBe("shifts");
  expect(accessibleWorkspaceTab("settings", [{ id: "inventory" }])).toBe("inventory");
  expect(accessibleWorkspaceTab("overview", [])).toBeNull();
});
it("does not downgrade a platform administrator to an old tenant membership", () => {
  expect(resolveWorkspaceRole("actor", "owner", true, "manager")).toBe("admin");
  expect(resolveWorkspaceRole("actor", "actor", true, "manager")).toBe("owner");
  expect(resolveWorkspaceRole("actor", "owner", false, "cashier")).toBe("cashier");
  expect(resolveWorkspaceRole("actor", "owner", false, undefined)).toBeNull();
});
it.each(STAFF_ROLES)(
  "respects assigned branch, overrides and organization restrictions for $value",
  ({ value }) => {
    const ws: Workspace = {
      id: "business",
      name: "Business",
      city: null,
      role: value,
      status: "active",
      business_type: "pharmacy",
      plan_name: "Plan",
      plan_slug: "plan",
      limits: { max_branches: 3, max_employees: 10 },
      trial_ends_at: null,
      subscription_ends_at: null,
      assigned_branch_ids: ["assigned"],
      access: {
        profile_name: "Assigned profile",
        revision: "1",
        permissions: ["dashboard.view", "sales.pos"],
        branch_permissions: { assigned: ["inventory.view"] },
        organization_access: false,
      },
    };
    expect(hasPermission(ws, "inventory.view", "assigned")).toBe(true);
    expect(hasPermission(ws, "sales.pos", "assigned")).toBe(false);
    expect(hasPermission(ws, "inventory.view", "other")).toBe(false);
    expect(hasPermission(ws, "inventory.view", null)).toBe(false);
    const modules = ["overview", "inventory", "pos"]
      .filter((id) =>
        hasPermission(
          ws,
          { overview: "dashboard.view", inventory: "inventory.view", pos: "sales.pos" }[id]!,
          "assigned",
        ),
      )
      .map((id) => ({ id }));
    expect(accessibleWorkspaceTab("overview", modules)).toBe("inventory");
  },
);
