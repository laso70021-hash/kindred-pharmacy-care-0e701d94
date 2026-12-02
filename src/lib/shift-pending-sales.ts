import type { OfflineOperation } from "./offline-store";
import type { Shift } from "./shifts";

/** Local closing guard only. Never erase queued transactions or infer financial totals. */
export function pendingShiftSales(
  operations: OfflineOperation[],
  userId: string,
  shift: Pick<Shift, "id" | "pharmacy_id" | "branch_id" | "started_at" | "ended_at">,
) {
  return operations.filter((operation) => {
    if (
      operation.kind !== "sale" ||
      operation.userId !== userId ||
      operation.pharmacyId !== shift.pharmacy_id ||
      !["pending", "syncing", "review"].includes(operation.status)
    )
      return false;
    // A structured SQL rejection rolls back the whole transaction. Keep it in the
    // outbox for correction/audit, but it is not an unconfirmed server sale.
    if (
      operation.status === "review" &&
      operation.confirmedRejected === true &&
      !operation.serverId
    )
      return false;
    if (operation.shiftId) return operation.shiftId === shift.id;
    if (shift.branch_id !== null && operation.branchId !== shift.branch_id) return false;
    const captured = Date.parse(operation.capturedAt),
      start = Date.parse(shift.started_at),
      end = shift.ended_at ? Date.parse(shift.ended_at) : Infinity;
    // Legacy entries have no shift identity. Unknown dates stay blocked for review.
    if (!Number.isFinite(captured) || !Number.isFinite(start)) return true;
    return captured >= start && captured <= end;
  });
}
