import type { Workspace } from "./pharmacy-types";

export interface BusinessAccess {
  permissions: string[];
  branch_permissions: Record<string, string[]>;
  organization_access: boolean;
  profile_id?: string;
  profile_name: string;
  membership_id?: string;
  revision: string;
}

/** Mirrors a caller-owned database snapshot. SQL remains authoritative. */
export function hasPermission(
  ws: Workspace,
  permission: string,
  branch: string | null = ws.active_branch_id ?? null,
  write = false,
): boolean {
  if (ws.business_type === "supplier" && permission.startsWith("prescriptions.")) return false;
  if (write && ws.role !== "admin" && !["trial", "active"].includes(ws.status)) return false;
  if (ws.role === "owner" || ws.role === "admin") return true;
  if (!ws.access) return false;
  const ids = ws.assigned_branch_ids;
  if (
    branch
      ? ids !== null && (!ids || !ids.includes(branch))
      : !ws.access.organization_access || !!ids?.length
  )
    return false;
  const permissions =
    branch && ws.access.branch_permissions[branch]
      ? ws.access.branch_permissions[branch]
      : ws.access.permissions;
  // Pharmacy financial/history reads share SQL's reconciliation gate. A profile
  // checkbox alone must not advertise a module the server will reject.
  if (
    ws.business_type === "pharmacy" &&
    ["sales.history", "reports.finance", "reports.view"].includes(permission)
  ) {
    const reconciliation =
      permissions.includes("reports.finance") &&
      (permissions.includes("shifts.finance") ||
        (ws.role === "manager" && permissions.includes("shifts.manage")));
    if (!reconciliation) return false;
  }
  return permissions.includes(permission);
}

export function canAdjustShiftTime(ws: Workspace, branch: string | null): boolean {
  return ws.role !== "admin" && hasPermission(ws, "shifts.manage", branch, true);
}

export function hasAnyPermission(ws: Workspace, permission: string): boolean {
  if (ws.business_type === "supplier" && permission.startsWith("prescriptions.")) return false;
  if (hasPermission(ws, permission, null)) return true;
  if (ws.assigned_branch_ids?.length)
    return ws.assigned_branch_ids.some((id) => hasPermission(ws, permission, id));
  return (
    ws.access?.permissions.includes(permission) ?? (ws.role === "owner" || ws.role === "admin")
  );
}

export interface AccessProfile {
  id: string;
  name: string;
  code: string;
  legacy_role: string;
  permissions: string[];
  is_default: boolean;
  updated_at: string;
}

/** Core Covlo access follows membership/branch scope, never an owner-managed AI permission. */
export function hasCovloAccess(ws: Workspace): boolean {
  if (ws.role === "owner" || ws.role === "admin") return true;
  if (!ws.access) return false;
  const branch = ws.active_branch_id ?? null;
  const ids = ws.assigned_branch_ids;
  return branch
    ? ids === null || !!ids?.includes(branch)
    : ws.access.organization_access && !ids?.length;
}
