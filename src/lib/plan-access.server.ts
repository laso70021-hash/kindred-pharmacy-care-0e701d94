import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
import { effectiveStatus } from "./billing";
import { canUsePlanFeature, PLAN_FEATURES, type PlanFeature } from "./plan-features";
import { enterpriseEnabled, type EnterpriseConfiguration } from "./enterprise-elite";
import { FEATURE_COLUMNS, type PlanFeatureFlags } from "./plan-features";

/** Called only inside authenticated handlers, with the caller's RLS client. */
export async function requirePlanFeature(
  sb: CloudHikeClient<Database>,
  pharmacyId: string,
  feature: PlanFeature,
) {
  if (feature !== "delivery" && feature !== "covlo") {
    const { data: allowed, error } = await (sb.rpc as any)("has_any_business_permission", {
      _pharmacy: pharmacyId,
      _permission: "ai.use",
      _write: true,
    });
    if (error || !allowed)
      throw new Error("AI assistance is not included in your assigned permissions.");
  }
  const { data: business, error } = await sb
    .from("pharmacies")
    .select("plan_id,status,trial_ends_at,subscription_ends_at")
    .eq("id", pharmacyId)
    .maybeSingle();
  if (error || !business) throw new Error("Business not found or not accessible.");
  const { data: admin, error: adminError } = await sb.rpc("is_platform_admin");
  if (adminError) throw new Error("Could not verify access.");
  const { data: plan, error: planError } = business.plan_id
    ? await sb
        .from("subscription_plans")
        .select(
          "has_ai_insights,has_prescription_stt_ttt,has_advanced_ai_forecasting,has_bulk_import_ocr,has_delivery_management",
        )
        .eq("id", business.plan_id)
        .maybeSingle()
    : { data: null, error: null };
  if (planError) throw new Error("Could not verify your plan.");
  const { data: configuration, error: enterpriseError } = await sb.rpc("enterprise_configuration", {
    _business: pharmacyId,
  });
  if (enterpriseError) throw new Error("Could not verify your business services.");
  const enterprise = configuration as unknown as EnterpriseConfiguration | null;
  const effectivePlan: PlanFeatureFlags = { ...(plan ?? {}) };
  for (const key of ["ai", "forecasting", "import_ai", "delivery"] as const)
    if (enterpriseEnabled(enterprise, key)) effectivePlan[FEATURE_COLUMNS[key]] = true;
  if (
    !canUsePlanFeature(
      effectivePlan,
      feature,
      effectiveStatus({ ...business, status: business.status ?? "pending" }),
      admin === true,
    )
  )
    throw new Error(
      `${PLAN_FEATURES[feature]} requires an eligible plan and a current trial or paid subscription. Ask the business owner to upgrade or renew.`,
    );
  return effectivePlan;
}
