import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/access";
import { can } from "@/lib/workspace";
import type { Workspace } from "@/lib/pharmacy-types";
const ws: Workspace = {
  id: "tenant",
  name: "Test",
  business_type: "pharmacy",
  city: null,
  role: "manager",
  assigned_branch_ids: ["pongwe"],
  active_branch_id: "pongwe",
  status: "active",
  plan_name: "Plan",
  plan_slug: "plan",
  limits: { max_branches: 3, max_employees: 10 },
  trial_ends_at: null,
  subscription_ends_at: null,
  access: {
    permissions: ["inventory.view", "sales.create", "reports.organization"],
    branch_permissions: {},
    organization_access: false,
    profile_name: "Custom reception",
    revision: "1",
  },
};
describe("configured access", () => {
  it("shares supplier POS permissions while retaining branch restrictions", () => {
    const supplier = { ...ws, business_type: "supplier" as const };
    expect(hasPermission(supplier, "sales.create")).toBe(true);
    expect(hasPermission({ ...supplier, active_branch_id: "other" }, "sales.create")).toBe(false);
    expect(hasPermission(supplier, "prescriptions.create")).toBe(false);
  });
  it("does not infer document import from upload or analysis", () => {
    const analyst = {
      ...ws,
      access: {
        ...ws.access!,
        permissions: ["documents.view", "documents.upload", "documents.analyze"],
      },
    };
    expect(hasPermission(analyst, "documents.analyze")).toBe(true);
    expect(hasPermission(analyst, "documents.import")).toBe(false);
    expect(hasPermission(analyst, "documents.delete")).toBe(false);
  });
  it("a familiar manager role name gives no unassigned ability", () => {
    expect(can(ws, "manageStaff", "active")).toBe(false);
    expect(can(ws, "manageStock", "active")).toBe(false);
    expect(hasPermission(ws, "inventory.adjust")).toBe(false);
  });
  it("uses explicit permissions for actions", () => {
    expect(can(ws, "sell", "active")).toBe(true);
    expect(hasPermission(ws, "inventory.view")).toBe(true);
  });
  it("rejects a manipulated active branch", () => {
    expect(hasPermission({ ...ws, active_branch_id: "hq" }, "sales.create")).toBe(false);
  });
  it("branch overrides replace the profile permissions for that branch", () => {
    expect(
      hasPermission(
        { ...ws, access: { ...ws.access!, branch_permissions: { pongwe: ["inventory.view"] } } },
        "sales.create",
      ),
    ).toBe(false);
  });
  it("a branch assignment and a named organization grant do not imply organization access", () => {
    expect(hasPermission(ws, "reports.organization", null)).toBe(false);
  });
  it("organization access requires an explicit all-branch assignment and grant", () => {
    expect(
      hasPermission(
        { ...ws, assigned_branch_ids: null, access: { ...ws.access!, organization_access: true } },
        "reports.organization",
        null,
      ),
    ).toBe(true);
  });
  it("expiry leaves reads available but rejects writes", () => {
    const expired = { ...ws, status: "expired" as const };
    expect(hasPermission(expired, "inventory.view")).toBe(true);
    expect(hasPermission(expired, "sales.create", "pongwe", true)).toBe(false);
  });
  it("a missing access snapshot fails closed", () => {
    const { access, ...missing } = ws;
    expect(hasPermission(missing, "inventory.view")).toBe(false);
  });
});
