import { z } from "zod";
export const orderStockSchema = z.object({
  order_id: z.string().uuid(),
  revision: z.number(),
  lines: z.array(
    z.object({
      product_id: z.string().uuid(),
      name: z.string(),
      sku: z.string(),
      unit: z.string(),
      requested: z.number().int(),
      available: z.number().int(),
      reserved: z.number().int(),
      shortfall: z.number().int(),
    }),
  ),
  branches: z.array(z.object({ id: z.string().uuid(), code: z.string(), name: z.string() })),
});
export type OrderStock = z.infer<typeof orderStockSchema>;
