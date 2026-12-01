import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readSmartMemory, forgetSmartMemory } from "@/lib/smart-import-memory.server";
import { SMART_MEMORY_TITLE } from "@/lib/smart-import-transforms";
function database(responses: unknown[]) {
  const queries: { table: string; calls: unknown[][] }[] = [];
  const from = vi.fn((table: string) => {
    const query = { table, calls: [] as unknown[][] };
    queries.push(query);
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "limit", "delete"])
      chain[method] = (...args: unknown[]) => {
        query.calls.push([method, ...args]);
        return chain;
      };
    chain["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve(responses.shift()).then(resolve);
    return chain;
  });
  return { client: { from } as unknown as SupabaseClient, queries };
}
describe("Persistent memory repository isolation", () => {
  it("scopes both history queries to user, business and branch and ignores malformed messages", async () => {
    const id = "00000000-0000-4000-8000-000000000003";
    const rule = {
      id,
      task: "Trim description",
      operations: [],
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    const db = database([
      { data: [{ id: "thread" }], error: null },
      {
        data: [
          { id, content: JSON.stringify(rule) },
          { id: "other", content: "malformed" },
        ],
        error: null,
      },
    ]);
    expect(await readSmartMemory(db.client, "user", "business", "branch")).toEqual([rule]);
    for (const query of db.queries)
      for (const [key, value] of [
        ["user_id", "user"],
        ["pharmacy_id", "business"],
        ["branch_id", "branch"],
      ])
        expect(query.calls).toContainEqual(["eq", key, value]);
    expect(db.queries[0]?.calls).toContainEqual(["eq", "title", SMART_MEMORY_TITLE]);
  });
  it("refuses deletion of arbitrary chat messages outside the validated memory set", async () => {
    const db = database([{ data: [], error: null }]);
    await expect(
      forgetSmartMemory(db.client, "user", "business", "branch", "unrelated-chat-message"),
    ).rejects.toThrow("not found");
    expect(db.queries).toHaveLength(1);
  });
});
