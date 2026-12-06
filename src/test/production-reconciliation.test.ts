import { describe, it, expect } from "vitest";
// Migration tooling is intentionally independent of browser bundles.
// @ts-expect-error Node migration module has no browser declaration.
import { reconcileRows } from "../../scripts/production-reconciliation.mjs";
describe("lossless production reconciliation", () => {
  it("retains production-only and operational-only records and unrelated fields", () => {
    const r = reconcileRows({
      table: "public.products",
      keys: ["id"],
      source: [
        { id: "a", name: "original", extra: "preserve" },
        { id: "b", name: "production" },
      ],
      operational: [
        { id: "a", name: "reviewed" },
        { id: "c", name: "new" },
      ],
    });
    expect(r.rows).toEqual([
      { id: "a", name: "reviewed", extra: "preserve" },
      { id: "b", name: "production" },
      { id: "c", name: "new" },
    ]);
    expect(r.changes[0]).toMatchObject({
      action: "reconcile-current-operational-version",
      fields: ["name"],
    });
  });
  it("does not resurrect the explicitly removed demo order or linked stock", () => {
    const removedOrder = { id: "deleted-order", number: "WO-DEMO" };
    expect(
      reconcileRows({
        table: "public.wholesale_orders",
        keys: ["id"],
        source: [{ id: "deleted-order", order_number: "WO-DEMO" }],
        operational: [],
        removedOrder,
      }).rows,
    ).toEqual([]);
    expect(
      reconcileRows({
        table: "public.stock_movements",
        keys: ["id"],
        source: [
          { id: "move", reference_id: "deleted-order" },
          { id: "real", reference_id: "real-order" },
        ],
        operational: [],
        removedOrder,
      }).rows,
    ).toEqual([{ id: "real", reference_id: "real-order" }]);
  });
  it("excludes only explicitly identified demo products, preserving unrelated stock", () => {
    expect(
      reconcileRows({
        table: "public.products",
        keys: ["id"],
        source: [{ id: "demo" }, { id: "real" }],
        operational: [],
        removedIds: ["demo"],
      }).rows,
    ).toEqual([{ id: "real" }]);
  });
  it("does not regrant a superseded global role", () => {
    const r = reconcileRows({
      table: "public.user_roles",
      keys: ["id"],
      source: [{ id: "revoked", role: "super_admin" }],
      operational: [{ id: "current", role: "pharmacy_owner" }],
    });
    expect(r.rows).toEqual([{ id: "current", role: "pharmacy_owner" }]);
  });
  it("refuses ambiguous keyless merges and reappearing deleted operational data", () => {
    expect(() => reconcileRows({ table: "x", keys: [], source: [], operational: [] })).toThrow(
      "Primary keys",
    );
    expect(() =>
      reconcileRows({
        table: "public.products",
        keys: ["id"],
        source: [],
        operational: [{ id: "demo" }],
        removedIds: ["demo"],
      }),
    ).toThrow("reappeared");
  });
});
