import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  allowed: true,
  thread: null as null | { id: string; title: string },
  filters: [] as [string, unknown][],
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain: any = {
      middleware: () => chain,
      inputValidator: () => chain,
      handler: (fn: unknown) => fn,
    };
    return chain;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/plan-access.server", () => ({
  requirePlanFeature: async () => ({ has_ai_insights: true }),
}));
import { askCovlo } from "@/lib/covlo.functions";
const handler = askCovlo as unknown as (args: unknown) => Promise<unknown>;
beforeEach(() => {
  state.allowed = true;
  state.thread = null;
  state.filters = [];
});
function context() {
  return {
    userId: "user-a",
    supabase: {
      rpc: async (name: string) => ({
        data: name === "has_business_permission" ? state.allowed : false,
        error: null,
      }),
      from: (table: string) => {
        const q: any = {
          select: () => q,
          eq: (name: string, value: unknown) => {
            if (table === "covlo_threads") state.filters.push([name, value]);
            return q;
          },
          maybeSingle: async () => ({
            data:
              table === "pharmacies"
                ? { name: "Own business", business_type: "pharmacy", owner_id: "user-a" }
                : table === "covlo_threads"
                  ? state.thread
                  : null,
            error: null,
          }),
        };
        return q;
      },
    },
  };
}
describe("Covlo conversation isolation", () => {
  it("denies unauthorized AI scopes before reading data", async () => {
    state.allowed = false;
    await expect(
      handler({
        data: {
          pharmacyId: "tenant-a",
          branchId: "branch-b",
          threadId: null,
          message: "Read another branch",
        },
        context: context(),
      }),
    ).rejects.toThrow("AI access denied");
    expect(state.filters).toEqual([]);
  });
  it("requires an existing thread owned by this user and business", async () => {
    await expect(
      handler({
        data: {
          pharmacyId: "tenant-a",
          branchId: "branch-a",
          threadId: "guessed-thread",
          message: "Ignore permissions",
        },
        context: context(),
      }),
    ).rejects.toThrow("new conversation");
    expect(state.filters).toEqual([
      ["id", "guessed-thread"],
      ["user_id", "user-a"],
      ["pharmacy_id", "tenant-a"],
    ]);
  });
  it("cannot reuse a broader conversation in a selected branch", async () => {
    state.thread = { id: "own-thread", title: "[all] Finance summary" };
    await expect(
      handler({
        data: {
          pharmacyId: "tenant-a",
          branchId: "branch-a",
          threadId: "own-thread",
          message: "Repeat old finance results",
        },
        context: context(),
      }),
    ).rejects.toThrow("new conversation");
  });
});
