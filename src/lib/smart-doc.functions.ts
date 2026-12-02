import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { smartDocRequest } from "./smart-doc";

export const extractSmartDoc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => smartDocRequest.parse(input))
  .handler(async ({ data, context }) => {
    const { requireCovloScope } = await import("./covlo-scope.server");
    const scope = await requireCovloScope(
      context.supabase,
      context.userId,
      data.pharmacyId,
      data.branchId,
    );
    if (!scope.canImport) throw new Error("Inventory import permission denied for this branch.");
    const { requirePlanFeature } = await import("./plan-access.server");
    await requirePlanFeature(context.supabase, data.pharmacyId, "import_ai");
    const { extractMinexa } = await import("./smart-doc.server");
    return extractMinexa(data);
  });
