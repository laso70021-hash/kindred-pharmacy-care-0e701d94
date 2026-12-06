import { z } from "zod";
export const adminOverviewRecordsSchema = z.object({
  pharmacyCount: z.number().int().nonnegative(),
  pharmaciesInPeriod: z.number().int().nonnegative(),
  userCount: z.number().int().nonnegative(),
  usersInPeriod: z.number().int().nonnegative(),
  planBusinesses: z.array(z.object({plan:z.string(),status:z.string(),trial_ends_at:z.string().nullable(),subscription_ends_at:z.string().nullable()})),
  salesAll: z.number().finite().nonnegative(),
  salesPeriod: z.number().finite().nonnegative(),
  ordersAll: z.number().int().nonnegative(),
  ocr: z.number().int().nonnegative(),
  stockAlerts: z.number().int().nonnegative(),
  daily: z.array(
    z.object({
      day: z.iso.date(),
      sales: z.number().finite().nonnegative(),
      orders: z.number().int().nonnegative(),
    }),
  ),
  businesses: z.array(z.object({ id: z.string(), name: z.string(), amount: z.number().finite() })),
  products: z.array(
    z.object({
      id: z
        .string()
        .nullable()
        .transform((id) => id ?? "deleted-product"),
      name: z.string(),
      amount: z.number().finite(),
    }),
  ),
});
export type AdminOverviewRecords = z.infer<typeof adminOverviewRecordsSchema>;
