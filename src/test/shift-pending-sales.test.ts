import { describe, expect, it } from "vitest";
import { pendingShiftSales } from "@/lib/shift-pending-sales";
import type { OfflineOperation } from "@/lib/offline-store";
const shift = {
  id: "current",
  pharmacy_id: "tenant",
  branch_id: "branch",
  started_at: "2026-12-01T06:00:00Z",
  ended_at: null,
};
const sale = (patch: Partial<OfflineOperation> = {}): OfflineOperation => ({
  id: "sale",
  userId: "cashier",
  pharmacyId: "tenant",
  branchId: "branch",
  kind: "sale",
  payload: {},
  capturedAt: "2026-12-01T07:00:00Z",
  summary: "Sale",
  status: "pending",
  attempts: 0,
  ...patch,
});
describe("current shift pending sale guard", () => {
  it("does not block on a server-confirmed rollback, but keeps ambiguous review states blocked", () => {
    expect(
      pendingShiftSales(
        [
          sale({
            id: "rejected",
            status: "review",
            rejectionCode: "PST01",
            confirmedRejected: true,
          }),
          sale({ id: "unknown", status: "review", rejectionCode: "P0001" }),
          sale({ id: "network", status: "pending" }),
        ],
        "cashier",
        shift,
      ).map((row) => row.id),
    ).toEqual(["unknown", "network"]);
  });
  it("uses exact captured shift identity even if the device clock was wrong", () => {
    expect(
      pendingShiftSales(
        [
          sale({ shiftId: "current", capturedAt: "2026-11-30T01:00:00Z" }),
          sale({ id: "old", shiftId: "previous" }),
        ],
        "cashier",
        shift,
      ).map((x) => x.id),
    ).toEqual(["sale"]);
  });
  it("scopes legacy sales by actor, tenant, branch and shift interval", () => {
    const rows = [
      sale(),
      sale({ id: "old", capturedAt: "2026-11-30T07:00:00Z" }),
      sale({ id: "branch", branchId: "other" }),
      sale({ id: "tenant", pharmacyId: "other" }),
      sale({ id: "user", userId: "other" }),
      sale({ id: "acknowledged", status: "synced" }),
      sale({ id: "cancelled", status: "cancelled" }),
    ];
    expect(pendingShiftSales(rows, "cashier", shift).map((x) => x.id)).toEqual(["sale"]);
  });
  it("keeps uncertain dates and rejected/syncing sales blocked, including organization shifts", () => {
    expect(
      pendingShiftSales(
        [
          sale({ capturedAt: "invalid", status: "review" }),
          sale({ id: "sync", status: "syncing" }),
        ],
        "cashier",
        shift,
      ),
    ).toHaveLength(2);
    expect(
      pendingShiftSales([sale({ branchId: "other" })], "cashier", { ...shift, branch_id: null }),
    ).toHaveLength(1);
  });
});
