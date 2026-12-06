import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCloudHikeAuth } from "@/lib/cloudhike-auth-middleware";

export const getDashboardInsights = createServerFn({ method: "POST" })
  .middleware([requireCloudHikeAuth])
  .inputValidator((value: unknown) =>
    z
      .object({
        pharmacyId: z.string().uuid(),
        branchId: z.string().uuid().nullable(),
        day: z.iso.date(),
        span: z.enum(["day", "week", "month"]),
      })
      .strict()
      .parse(value),
  )
  .handler(async ({ data, context }) => {
    const { generateDashboardInsights } = await import("./dashboard-insights.server");
    return generateDashboardInsights(context.cloudhike, context.userId, data);
  });
