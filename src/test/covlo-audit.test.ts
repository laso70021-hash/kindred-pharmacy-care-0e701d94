import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
import {
  admitCovloRequest,
  covloTokenReservation,
  finalizeCovloRequest,
  recordUncertainCovloRequest,
} from "@/lib/covlo-audit.server";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("OPENROUTER_API_KEY", "test-key");
});
describe("server-owned Covlo usage", () => {
  it("uses only the authenticated actor/scope and fails closed for exhausted quota", async () => {
    db.rpc.mockResolvedValueOnce({
      data: [{ audit_id: null, admitted: false, reason: "monthly_quota_exceeded" }],
      error: null,
    });
    await expect(admitCovloRequest("actor", "business", "branch", "thread", 100)).rejects.toThrow(
      "monthly AI allowance",
    );
    expect(db.rpc).toHaveBeenCalledWith(
      "admit_covlo_request",
      expect.objectContaining({
        _actor_user_id: "actor",
        _pharmacy_id: "business",
        _branch_id: "branch",
        _thread_id: "thread",
      }),
    );
    db.rpc.mockResolvedValueOnce({ data: null, error: { message: "unavailable" } });
    await expect(admitCovloRequest("actor", "business", null, "thread", 100)).rejects.toThrow(
      "authorize AI usage",
    );
  });
  it("reconciles confirmed usage and deduplicates tool names", async () => {
    db.rpc.mockResolvedValue({ error: null });
    await finalizeCovloRequest("audit", { promptTokens: 10, completionTokens: 20 }, [
      "read_business_facts",
      "read_business_facts",
    ]);
    expect(db.rpc).toHaveBeenCalledWith(
      "finalize_covlo_request",
      expect.objectContaining({
        _total_tokens: 30,
        _status: "completed",
        _tool_names: ["read_business_facts"],
      }),
    );
  });
  it("retains reservations for uncertain outcomes instead of releasing possibly consumed quota", async () => {
    const q: any = {
      update: vi.fn(() => q),
      eq: vi.fn(() => q),
      then: (resolve: (v: unknown) => void) => resolve({ error: null }),
    };
    db.from.mockReturnValue(q);
    await recordUncertainCovloRequest("audit", ["medicine_reference"]);
    expect(q.update).toHaveBeenCalledWith({ tool_names: ["medicine_reference"] });
    expect(db.rpc).not.toHaveBeenCalled();
    expect(covloTokenReservation({ revenue: 100 }, [], "summary")).toBeGreaterThan(80000);
  });
});
