import type { WorkspaceRole } from './workspace';
export const DASHBOARD_ROLES = [
  ['pharmacy_owner','Pharmacy Owner'],['supplier','Supplier Owner'],['manager','Manager'],['pharmacist','Pharmacist'],
  ['cashier','Cashier'],['accountant','Accountant'],['inventory_manager','Inventory Manager'],['delivery_rider','Delivery Rider'],
] as const;
export type DashboardRole = typeof DASHBOARD_ROLES[number][0];
export const canManageSubscription = (role?: string | null, permissions?: readonly string[]) => role === 'owner' ||
  (role === 'manager' && (!permissions || (permissions.includes('branches.manage') && permissions.includes('shifts.manage'))));
export const workspaceRoleForAssignment = (role: DashboardRole): WorkspaceRole => role === 'pharmacy_owner' || role === 'supplier' ? 'owner' : role;
export interface AdminRoleContext {
  id: string; name: string; business_type: 'pharmacy' | 'supplier'; owner_id: string | null; owner_name: string | null;
  current_role: string | null; profile_name: string | null; branch_ids: string[]; organization_access: boolean; active: boolean;
  branches: { id: string; name: string }[];
}
export interface BusinessRoleAssignment {
  userId: string; pharmacyId: string; role: DashboardRole; branchIds: string[]; organization: boolean; active: boolean;
  replacementOwnerId?: string; removePlatformAdmin: boolean;
}
export interface DashboardRoleStamp {
  roles: string[]; owned: string[];
  memberships: { business: string; role: string; active: boolean; employment: string | null; [key: string]: unknown }[];
}
export function preferredDashboardAfterChange(previous: DashboardRoleStamp, next: DashboardRoleStamp, currentId?: string | null): string | undefined {
  const allowed = new Set([...next.owned,...next.memberships.filter(m=>m.active&&m.employment!=='inactive').map(m=>m.business)]);
  if (currentId && allowed.has(currentId)) return currentId;
  const addedOwner=next.owned.find(id=>!previous.owned.includes(id));
  const changed=next.memberships.find(m=>allowed.has(m.business)&&JSON.stringify(m)!==JSON.stringify(previous.memberships.find(p=>p.business===m.business)));
  return addedOwner ?? changed?.business ?? next.owned[0] ?? [...allowed][0];
}
