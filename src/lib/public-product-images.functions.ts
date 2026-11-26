import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const input = z.object({
  products: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(160),
        strength: z.string().max(60).optional(),
        dosage_form: z.string().max(60).optional(),
      }),
    )
    .min(1)
    .max(5),
});
const usage = new Map<string, { count: number; until: number }>();
export const detectPublicProductImages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => input.parse(value))
  .handler(async ({ data, context }) => {
    const now = Date.now();
    for (const [key, value] of usage) if (value.until < now) usage.delete(key);
    const current = usage.get(context.userId) ?? { count: 0, until: now + 60000 };
    if (current.count + data.products.length > 120)
      return data.products.map(() => ({
        image: null,
        error: "Image detection is paused briefly to respect the source limit.",
        retryAfterMs: Math.max(1000, current.until - now),
      }));
    current.count += data.products.length;
    usage.set(context.userId, current);
    const { findPublicProductImage } = await import("./public-product-images.server");
    return Promise.all(
      data.products.map(async (product) => {
        try {
          return { image: await findPublicProductImage(product), error: null, retryAfterMs: 0 };
        } catch {
          return {
            image: null,
            error: "Public image search is temporarily unavailable. Retry later.",
            retryAfterMs: 0,
          };
        }
      }),
    );
  });
