import { describe,it,expect } from 'vitest';
import { canManageSubscription,DASHBOARD_ROLES,workspaceRoleForAssignment,preferredDashboardAfterChange,type DashboardRoleStamp } from '@/lib/dashboard-roles';
import { homeFor } from '@/lib/role-home';
describe('dashboard assignments and billing actions',()=>{
 it('maps each assigned tenant role to its actual dashboard',()=>{
  const expected={pharmacy_owner:'business',supplier:'business',manager:'business',pharmacist:'pharmacist',cashier:'cashier',accountant:'accountant',inventory_manager:'inventory',delivery_rider:'rider'};
  for(const [role] of DASHBOARD_ROLES)expect(homeFor(workspaceRoleForAssignment(role))).toBe(expected[role]);
 });
 it('allows upgrade actions only for actual owners and managers',()=>{
  for(const role of ['cashier','pharmacist','inventory_manager','accountant','delivery_rider','admin','pharmacy_owner','supplier',undefined])expect(canManageSubscription(role)).toBe(false);
  expect(canManageSubscription('owner')).toBe(true);expect(canManageSubscription('manager')).toBe(true);
  expect(canManageSubscription('manager',['procurement.manage'])).toBe(false);
  expect(canManageSubscription('manager',['branches.manage','shifts.manage'])).toBe(true);
 });
 it('refreshes the assigned business without switching an unrelated authorized workspace',()=>{
  const before:DashboardRoleStamp={roles:[],owned:[],memberships:[{business:'a',role:'cashier',active:true,employment:'active'}]};
  const after:DashboardRoleStamp={roles:['pharmacy_owner'],owned:['b'],memberships:before.memberships};
  expect(preferredDashboardAfterChange(before,after)).toBe('b');
  expect(preferredDashboardAfterChange(before,after,'a')).toBe('a');
  expect(preferredDashboardAfterChange(after,{roles:[],owned:[],memberships:[{business:'b',role:'accountant',active:true,employment:'active'}]},'a')).toBe('b');
 });
});
