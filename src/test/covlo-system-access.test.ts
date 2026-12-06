import { describe, expect, it } from 'vitest';
import { hasCovloAccess, hasPermission } from '@/lib/access';
import { canUsePlanFeature } from '@/lib/plan-features';
import type { Workspace } from '@/lib/pharmacy-types';
const staff = (role: string) => ({ role, business_type: 'pharmacy', status: 'active', assigned_branch_ids: ['branch-a'], active_branch_id: 'branch-a', access: { permissions: [], branch_permissions: { 'branch-a': [] }, organization_access: false } }) as unknown as Workspace;
describe('Covlo as a core system feature', () => {
  it.each(['cashier','pharmacist','accountant','inventory_manager','delivery_rider','manager'])('includes %s without granting any business-data permission', role => {
    const ws = staff(role);
    expect(hasCovloAccess(ws)).toBe(true);
    expect(hasPermission(ws, 'reports.finance')).toBe(false);
    expect(hasPermission(ws, 'inventory.view')).toBe(false);
    expect(hasPermission(ws, 'ai.use')).toBe(false);
  });
  it('retains branch and membership boundaries', () => {
    expect(hasCovloAccess({ ...staff('cashier'), active_branch_id: 'branch-b' })).toBe(false);
    expect(hasCovloAccess({ ...staff('cashier'), active_branch_id: null })).toBe(false);
    const { access: _access, ...unverified } = staff('cashier');
    expect(hasCovloAccess(unverified)).toBe(false);
  });
  it('includes core chat on active/trial plans while preserving specialized flags and expiry', () => {
    for (const status of ['active','trial'] as const) {
      expect(canUsePlanFeature({ has_ai_insights: false }, 'covlo', status)).toBe(true);
      expect(canUsePlanFeature({ has_ai_insights: false }, 'ai', status)).toBe(false);
      expect(canUsePlanFeature({}, 'forecasting', status)).toBe(false);
    }
    for (const status of ['expired','suspended','pending','rejected'] as const) expect(canUsePlanFeature({}, 'covlo', status)).toBe(false);
  });
});
