import { it, expect } from "vitest";
import { requirePlanFeature } from "@/lib/plan-access.server";
import { emptyEnterprise } from "@/lib/enterprise-elite";
import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
function client(configuration: unknown, flags: Record<string, boolean> = {}, status = "active") {
  return {
    rpc: async (name: string) => ({
      data:
        name === "enterprise_configuration"
          ? configuration
          : name === "has_any_business_permission",
      error: null,
    }),
    from: (table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({
          data:
            table === "pharmacies"
              ? { plan_id: "plan", status, subscription_ends_at: "2099-01-01" }
              : flags,
          error: null,
        }),
      };
      return chain;
    },
  } as unknown as CloudHikeClient<Database>;
}
it("retains ordinary feature access for businesses without Enterprise", async () => {
  await expect(
    requirePlanFeature(client(null, { has_bulk_import_ocr: true }), "business", "import_ai"),
  ).resolves.toMatchObject({ has_bulk_import_ocr: true });
  await expect(requirePlanFeature(client(null), "business", "import_ai")).rejects.toThrow(
    "eligible plan",
  );
});
it("uses assigned active Enterprise features in authenticated AI handlers", async () => {
  const cfg = {
    ...emptyEnterprise("business"),
    active: true,
    features: ["import_ai", "forecasting"],
  };
  await expect(requirePlanFeature(client(cfg), "business", "import_ai")).resolves.toMatchObject({
    has_bulk_import_ocr: true,
    has_advanced_ai_forecasting: true,
  });
  await expect(
    requirePlanFeature(client({ ...cfg, active: false }), "business", "import_ai"),
  ).rejects.toThrow("eligible plan");
  await expect(
    requirePlanFeature(client(cfg, {}, "expired"), "business", "import_ai"),
  ).rejects.toThrow("current trial");
});
