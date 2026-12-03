import { afterEach, describe, expect, it, vi } from "vitest";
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
vi.mock("@/lib/plan-access.server", () => ({ requirePlanFeature: async () => ({}) }));
import {
  prepareCovloVoice,
  speakCovloVoice,
  transcribeCovloVoice,
} from "@/lib/covlo-voice.functions";
import { startCovloDocument } from "@/lib/covlo-document.functions";
const asHandler = (fn: unknown) =>
  fn as (arg: { data: Record<string, unknown>; context: unknown }) => Promise<unknown>;
function context(allowed: boolean, branch = "branch-a") {
  const reads: string[] = [];
  const filters: [string, unknown][] = [];
  return {
    reads,
    filters,
    context: {
      userId: "user-a",
      supabase: {
        rpc: async (name: string) => ({
          data: name === "can_access_covlo_scope" ? allowed : false,
          error: null,
        }),
        from: (table: string) => {
          reads.push(table);
          const q: any = {
            select: () => q,
            eq: (name: string, value: unknown) => {
              filters.push([name, value]);
              return q;
            },
            maybeSingle: async () => ({
              error: null,
              data:
                table === "pharmacies"
                  ? {
                      id: "tenant-a",
                      name: "Business A",
                      owner_id: "owner-a",
                      business_type: "pharmacy",
                    }
                  : table === "pharmacy_memberships"
                    ? { role: "cashier", is_active: true, access_role_id: null }
                    : table === "covlo_threads"
                      ? { id: "thread-a", branch_id: branch }
                      : null,
            }),
          };
          return q;
        },
      },
    },
  };
}
afterEach(() => vi.unstubAllGlobals());
describe("voice and document backend authorization", () => {
  it.each([prepareCovloVoice, speakCovloVoice, transcribeCovloVoice, startCovloDocument])(
    "denies an inaccessible tenant/branch before any provider or private record read",
    async (fn) => {
      const state = context(false);
      const fetch = vi.fn();
      vi.stubGlobal("fetch", fetch);
      await expect(
        asHandler(fn)({
          data: {
            pharmacyId: "tenant-b",
            branchId: "foreign-branch",
            threadId: "thread-a",
            kind: "inventory",
          },
          context: state.context,
        }),
      ).rejects.toThrow(fn === startCovloDocument ? "Missing permission: documents.upload" : "access denied");
      expect(fetch).not.toHaveBeenCalled();
      expect(state.reads).toEqual([]);
    },
  );
  it("requires caller-owned, matching-branch threads before generating speech", async () => {
    const state = context(true, "branch-b");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(
      asHandler(speakCovloVoice)({
        data: {
          pharmacyId: "tenant-a",
          branchId: "branch-a",
          threadId: "thread-a",
          language: "sw",
        },
        context: state.context,
      }),
    ).rejects.toThrow("new voice conversation");
    expect(state.filters).toContainEqual(["user_id", "user-a"]);
    expect(state.filters).toContainEqual(["pharmacy_id", "tenant-a"]);
    expect(state.reads).not.toContain("covlo_messages");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not let basic Covlo access grant a cashier inventory import rights", async () => {
    const state = context(true);
    await expect(
      asHandler(startCovloDocument)({
        data: { pharmacyId: "tenant-a", branchId: "branch-a", kind: "inventory" },
        context: state.context,
      }),
    ).rejects.toThrow("Missing permission: documents.upload");
    expect(state.reads).not.toContain("covlo_threads");
  });
});
