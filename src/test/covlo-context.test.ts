import { describe, it, expect } from "vitest";
import { loadCovloContext } from "@/lib/covlo-context.server";

describe("Covlo context permissions", () => {
  it("does not query business tables when none of the data permissions are granted", async () => {
    const reads: string[] = [];
    const sb = {
      rpc: async (name: string) => {
        reads.push(name);
        return { data: false, error: null };
      },
      from: () => {
        throw new Error("Unauthorized data read");
      },
    };
    const result = await loadCovloContext(sb as never, "tenant", "branch");
    expect(reads.every((n) => n === "has_business_permission")).toBe(true);
    expect(result.facts["sales"]).toBeUndefined();
    expect(result.facts["finance"]).toBeUndefined();
    expect(result.facts["inventory"]).toBeUndefined();
  });
  it("fails closed when permission lookup fails", async () => {
    const sb = { rpc: async () => ({ data: true, error: { message: "unavailable" } }) };
    await expect(loadCovloContext(sb as never, "tenant", null)).rejects.toThrow(
      "verify data permissions",
    );
  });
  it("does not read business-wide expenses or orders for a selected branch", async () => {
    const tables: string[] = [];
    const sb = {
      rpc: async (_: string, args: { _permission: string }) => ({
        data: ["reports.finance", "procurement.view", "prices.buying"].includes(args._permission),
        error: null,
      }),
      from: (table: string) => {
        tables.push(table);
        throw new Error("Scope broadened");
      },
    };
    const result = await loadCovloContext(sb as never, "tenant", "branch");
    expect(tables).toEqual([]);
    expect(result.facts["finance"]).toBeUndefined();
    expect(result.facts["orders"]).toBeUndefined();
  });
});
