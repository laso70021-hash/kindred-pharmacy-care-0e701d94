import { z } from "zod";

export const dashboardInsightSchema = z
  .object({
    cards: z
      .array(
        z
          .object({
            category: z.enum(["stock", "payments", "margin", "staff", "orders"]),
            title: z.string().min(1).max(160),
            detail: z.string().min(1).max(500),
            action: z.enum(["inventory", "orders", "payments", "staff", "restock", "reports"]),
            actionLabel: z.string().min(1).max(70),
          })
          .strict(),
      )
      .min(1)
      .max(4),
  })
  .strict();
export type DashboardInsight = z.infer<typeof dashboardInsightSchema>["cards"][number];
