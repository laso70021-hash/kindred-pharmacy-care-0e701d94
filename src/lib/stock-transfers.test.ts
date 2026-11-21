import { describe, it, expect } from 'vitest';
import { transferCounts, canApproveTransfer, canReceiveTransfer, canRequestTransfer, shortfall } from './stock-transfers';

describe('stock transfers', () => {
  it('counts statuses for the metric cards', () => {
    const c = transferCounts([{ status: 'pending' }, { status: 'pending' }, { status: 'approved' }, { status: 'in_transit' }, { status: 'partially_received' }, { status: 'received' }]);
    expect(c).toMatchObject({ total: 6, pending: 2, awaitingDispatch: 1, inTransit: 1, completed: 2, discrepancies: 1 });
  });
  it('only owner/admin/manager approve', () => {
    expect(canApproveTransfer('manager')).toBe(true);
    expect(canApproveTransfer('cashier')).toBe(false);
    expect(canApproveTransfer('inventory_manager')).toBe(false);
  });
  it('cashier can request but not receive; riders cannot request', () => {
    expect(canRequestTransfer('cashier')).toBe(true);
    expect(canReceiveTransfer('cashier')).toBe(false);
    expect(canRequestTransfer('delivery_rider')).toBe(false);
  });
  it('shortfall is dispatched minus received minus damaged', () => {
    expect(shortfall(100, 90, 5)).toBe(5);
    expect(shortfall(10, 10, 0)).toBe(0);
  });
});
