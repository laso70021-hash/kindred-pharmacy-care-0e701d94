import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Called only after the close RPC commits. Email failure never rolls back a shift. */
export const deliverShiftReport = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ shiftId: z.string().uuid() }).parse(value))
  .handler(async ({ data, context }) => {
    const { data: shift, error } = await context.supabase.from('employee_shifts').select('id,ended_at,user_id,pharmacy_id').eq('id', data.shiftId).maybeSingle();
    if (error || !shift?.ended_at) throw new Error('Closed, authorized shift required');
    const { data: user } = await context.supabase.auth.getUser();
    const { data: owner } = await context.supabase.rpc('is_pharmacy_owner', { _pharmacy_id: shift.pharmacy_id });
    if (shift.user_id !== user.user?.id && !owner) throw new Error('Only the employee or owner may deliver this report');
    const { processShiftReports } = await import('./shift-email.server');
    return processShiftReports(shift.id);
  });
