import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const deleteRecordedExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) =>
    z.object({ id: z.string().uuid(), confirmation: z.literal("DELETE") }).parse(value),
  )
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase.rpc as any)("delete_expense_record", {
      _id: data.id,
      _confirmation: data.confirmation,
    });
    if (error) throw new Error(error.message);
    return { deleted: true };
  });
