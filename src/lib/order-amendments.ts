import { z } from "zod";

export const orderAmendmentSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  buyer_pharmacy_id: z.string().uuid(),
  supplier_id: z.string().uuid(),
  branch_id: z.string().uuid(),
  base_revision: z.number().int(),
  status: z.enum(["pending", "accepted", "rejected", "withdrawn"]),
  note: z.string(),
  review_note: z.string().nullable(),
  created_at: z.string(),
  reviewed_at: z.string().nullable(),
  items: z.array(
    z.object({
      product_id: z.string().uuid(),
      product_name: z.string(),
      quantity: z.coerce.number().int().positive(),
      unit_price: z.coerce.number(),
      total_price: z.coerce.number(),
    }),
  ),
});
export type OrderAmendment = z.infer<typeof orderAmendmentSchema>;
export type OrderAmendmentLine = { product_id: string; quantity: number };
export const canAmendOrder = (status: string) => ["quote_requested", "quoted"].includes(status);
