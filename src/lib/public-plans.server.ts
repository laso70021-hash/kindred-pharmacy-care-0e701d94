import type postgres from "postgres";
import { primaryRuntime } from "./primary-runtime.server";

/** Published catalogue only: no caller-provided SQL, fields, tenant data or writes. */
export async function readPublicPlans(db: postgres.Sql) {
  return db.begin("read only", async (tx) => {
    await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
    return tx`select id,slug,name,price_tzs_monthly,price_tzs_annual,max_branches,max_employees,
      has_ai_insights,has_prescription_stt_ttt,has_advanced_ai_forecasting,has_bulk_import_ocr,
      has_delivery_management,support_tier,features,display_order
      from public.subscription_plans where is_active=true order by display_order,id`;
  });
}

export async function handlePublicPlans(request: Request) {
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const runtime = primaryRuntime(request);
    if (!(await runtime.isActive())) throw Error("Catalogue is not ready");
    return Response.json({ data: await readPublicPlans(runtime.db), error: null }, { headers });
  } catch {
    return Response.json(
      {
        data: null,
        error: {
          message: "Plans could not be loaded. Please try again.",
          code: "PUBLIC_PLANS_UNAVAILABLE",
        },
      },
      { status: 503, headers },
    );
  }
}
