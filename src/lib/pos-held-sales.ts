import { z } from "zod";

export const heldSalesSchema = z
  .array(
    z
      .object({
        id: z.string().uuid(),
        at: z.string(),
        lines: z
          .array(z.object({ id: z.string().uuid(), qty: z.number().int().positive().max(999999) }))
          .max(500),
      })
      .strict(),
  )
  .max(20);
export type HeldSale = z.infer<typeof heldSalesSchema>[number];
/** A held cart contains identifiers/quantities only. Current prices and stock are rechecked on resume. */
export function resumeHeldLines(
  lines: HeldSale["lines"],
  products: { id: string; stock: number; is_active: boolean }[],
) {
  const catalogue = new Map(products.map((p) => [p.id, p]));
  return lines.flatMap((line) => {
    const p = catalogue.get(line.id);
    const qty = p?.is_active ? Math.min(line.qty, Math.max(0, Math.floor(p.stock))) : 0;
    return qty ? [{ id: line.id, qty }] : [];
  });
}
