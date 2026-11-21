// Branch-to-branch stock transfers. All stock changes happen in SQL functions
// (request/review/dispatch/receive_stock_transfer); this file only shapes data for the UI.
export type TransferStatus = 'pending' | 'approved' | 'in_transit' | 'received' | 'partially_received' | 'rejected' | 'cancelled';
export type TransferRole = 'owner' | 'admin' | 'manager' | 'pharmacist' | 'cashier' | 'accountant' | 'inventory_manager' | 'delivery_rider';

export const TRANSFER_STATUS: Record<TransferStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending approval', cls: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved · awaiting dispatch', cls: 'bg-indigo-50 text-indigo-700' },
  in_transit: { label: 'In transit', cls: 'bg-sky-50 text-sky-700' },
  received: { label: 'Received', cls: 'bg-emerald-50 text-emerald-700' },
  partially_received: { label: 'Received with discrepancy', cls: 'bg-orange-50 text-orange-700' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500' },
};

export const canRequestTransfer = (r: TransferRole) => r !== 'delivery_rider';
export const canApproveTransfer = (r: TransferRole) => r === 'owner' || r === 'admin' || r === 'manager';
export const canDispatchTransfer = (r: TransferRole) => canApproveTransfer(r) || r === 'inventory_manager';
export const canReceiveTransfer = (r: TransferRole) => canDispatchTransfer(r) || r === 'pharmacist';

export interface TransferCounts { total: number; pending: number; awaitingDispatch: number; inTransit: number; completed: number; discrepancies: number; rejected: number }
export function transferCounts(list: { status: TransferStatus }[]): TransferCounts {
  const n = (s: TransferStatus[]) => list.filter((t) => s.includes(t.status)).length;
  return { total: list.length, pending: n(['pending']), awaitingDispatch: n(['approved']), inTransit: n(['in_transit']),
    completed: n(['received', 'partially_received']), discrepancies: n(['partially_received']), rejected: n(['rejected', 'cancelled']) };
}

/** Units still missing after receipt: dispatched − received − damaged (never negative). */
export function shortfall(dispatched: number, received: number, damaged: number): number {
  return Math.max(0, dispatched - received - damaged);
}
