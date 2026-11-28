import { sendAppEmail } from './resend.server';
import { hours, workedSeconds } from './shifts';
import type { Shift } from './shifts';

export async function processShiftReports(shiftId?: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const db = supabaseAdmin as any;
  const { data, error } = await db.rpc('claim_shift_reports', { _shift: shiftId ?? null });
  if (error) throw new Error(error.message);
  let sent = 0, failed = 0;
  for (const delivery of data ?? []) {
    const s = delivery.payload.shift as Shift;
    const summary = delivery.payload.summary;
    const label = delivery.revision > 1 || delivery.payload.correction ? 'Corrected shift report' : delivery.payload.administrative ? 'Administrative shift closure' : 'Shift sales report';
    const lines = [label, delivery.business, `Employee: ${delivery.employee || 'Unresolved employee — review required'}`,
      `Branch: ${delivery.branch || 'Historical branch not assigned'}`, `Shift: ${s.id}`, `Start: ${s.started_at}`, `End: ${s.ended_at}`,
      `Recorded worked hours: ${hours(workedSeconds(s))}`, `Planned hours: ${s.scheduled_minutes / 60}`, `Approved extension minutes: ${s.extended_minutes}`,
      `Review: ${s.review_status || 'none'}`, `Review note: ${s.review_note || '—'}`,
      ...Object.entries(summary).map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)];
    try {
      await sendAppEmail(delivery.recipient, `${label} · ${delivery.business}`, lines.join('\n'), `shift-report-${delivery.id}`);
      const { error: saveError } = await db.from('shift_report_deliveries').update({ status: 'sent', sent_at: new Date().toISOString(), lease_until: null, last_error: null }).eq('id', delivery.id).eq('status', 'sending');
      if (saveError) throw saveError;
      sent++;
    } catch (err) {
      failed++;
      // Preserve the lease for ambiguous failures; retry with the same Resend idempotency key.
      await db.from('shift_report_deliveries').update({ ...(delivery.attempts >= 7 ? {status:'uncertain'} : {}), last_error: err instanceof Error ? err.message.slice(0, 400) : 'Delivery failed', next_attempt_at: new Date(Date.now() + 10 * 60_000).toISOString() }).eq('id', delivery.id);
    }
  }
  return { sent, failed };
}
