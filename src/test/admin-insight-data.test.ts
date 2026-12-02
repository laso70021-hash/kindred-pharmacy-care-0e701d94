import { afterEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  queries: [] as { table: string; calls: unknown[][] }[],
  failStock: false,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query = { table, calls: [] as unknown[][] };
      state.queries.push(query);
      const chain: Record<string, unknown> = {};
      for (const method of ["select", "eq", "neq", "in", "gt", "order", "range", "delete", "update"])
        chain[method] = (...args: unknown[]) => {
          query.calls.push([method, ...args]);
          return chain;
        };
      chain["then"] = (
        resolve: (value: unknown) => unknown,
        reject: (value: unknown) => unknown,
      ) => {
        let data: unknown[] = [];
        let count: number | null = null;
        let error: unknown = null;
        if (table === "ai_recommendations")
          count = query.calls.some((call) => call[0] === "in") ? 3 : 2;
        if (table === "covlo_document_reviews")
          data = [{ id: "review", created_at: "2026-12-01T10:00:00Z" }];
        if (table === "sale_items") data = [{ product_id: "sales" }];
        if (table === "purchase_order_items") data = [{ product_id: "purchase" }];
        if (table === "inventory_batches") {
          data = [{ product_id: "stock" }];
          if (state.failStock) error = { message: "Stock check unavailable" };
        }
        if (table === "products") data = [{ id: "free" }];
        return Promise.resolve({ data, count, error }).then(resolve, reject);
      };
      return chain;
    },
  },
}));
import { PharmacyService, WorkspaceService } from "@/lib/pharmacy-service";
afterEach(() => {
  state.queries = [];
  state.failStock = false;
});
describe("Recorded admin insight data", () => {
  it("includes pending expiry and safety recommendations, with independent restock counts", async () => {
    expect(await PharmacyService.getPendingRecommendationCounts()).toEqual({
      safety: 3,
      restock: 2,
    });
    expect(state.queries[0]?.calls).toContainEqual(["in", "category", ["safety", "expiry"]]);
    expect(
      state.queries.every((query) =>
        query.calls.some(
          (call) => call[0] === "eq" && call[1] === "status" && call[2] === "pending",
        ),
      ),
    ).toBe(true);
  });
  it("loads only processed document metadata, without retrieving OCR text or patient contents", async () => {
    expect(await PharmacyService.getRecordedOCRDocuments()).toEqual([
      { id: "review", createdAt: "2026-12-01T10:00:00Z" },
    ]);
    expect(state.queries[0]?.calls).toContainEqual(["select", "id,created_at"]);
    expect(state.queries[0]?.calls).toContainEqual(["neq", "chunks", "{}"]);
  });
});
describe("Product retention reasons and reversible deactivation", () => {
  it("explains stock/history restrictions per product and never attempts to delete those rows", async () => {
    const result = await WorkspaceService.deleteProducts("tenant", [
      "stock",
      "sales",
      "purchase",
      "free",
      "denied",
      "stock",
    ]);
    expect(result).toMatchObject({ deleted: 1, kept: 4 });
    expect(result.keptProducts.find((row) => row.id === "stock")?.reasons[0]).toContain(
      "expired stock",
    );
    expect(result.keptProducts.find((row) => row.id === "sales")?.reasons).toEqual([
      "Recorded sales history",
    ]);
    expect(result.keptProducts.find((row) => row.id === "purchase")?.reasons).toEqual([
      "Recorded purchase-order history",
    ]);
    expect(result.keptProducts.find((row) => row.id === "denied")?.reasons[0]).toContain(
      "access or linked-record",
    );
    const deletion = state.queries.find((query) => query.table === "products");
    expect(deletion?.calls).toContainEqual(["in", "id", ["free", "denied"]]);
    expect(deletion?.calls).toContainEqual(["eq", "pharmacy_id", "tenant"]);
  });
  it("does not delete anything when stock checks fail", async () => {
    state.failStock = true;
    await expect(WorkspaceService.deleteProducts("tenant", ["stock"])).rejects.toThrow(
      "Stock check unavailable",
    );
    expect(state.queries.some((query) => query.table === "products")).toBe(false);
  });
  it("deactivation changes only status under tenant RLS and counts actual affected rows", async () => {
    expect(await WorkspaceService.deactivateProducts("tenant", ["free", "denied", "free"])).toEqual(
      { deactivated: 1, kept: 1 },
    );
    expect(state.queries).toHaveLength(1);
    expect(state.queries[0]?.calls).toContainEqual(["update", { is_active: false }]);
    expect(state.queries[0]?.calls).toContainEqual(["eq", "pharmacy_id", "tenant"]);
    expect(state.queries[0]?.calls.some((call) => call[0] === "delete")).toBe(false);
  });
});
