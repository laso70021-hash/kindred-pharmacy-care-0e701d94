import { sendAppEmail } from './cloudhike-email.server';
import { shiftReportEmail } from './shift-email-template';
import { BRAND } from './brand';
import type { Shift } from './shifts';
import type { CloudHikeClient } from '@/lib/cloudhike-client.types';

export async function processShiftReports(shiftId?: string) {
  const { cloudhikeAdmin } = await import('@/lib/cloudhike-server-client.server');
  const db = cloudhikeAdmin as CloudHikeClient;
  const { data, error } = await db.rpc('claim_shift_reports', { _shift: shiftId ?? null });
  if (error) throw new Error(error.message);
  let sent = 0, failed = 0;
  for (const delivery of data ?? []) {
    const s = delivery.payload.shift as Shift;
    const summary = delivery.payload.summary;
    const label = delivery.revision > 1 || delivery.payload.correction ? 'Corrected shift report' : delivery.payload.administrative ? 'Administrative shift closure' : 'Shift sales report';
    try {
      const required = ['sales_count','gross','discounts','net','cash','mobile','card','bank','other','refunds','paid_outs','drops','opening_cash','expected_cash'];
      if (!summary || required.some(key => typeof summary[key] !== 'number' || !Number.isFinite(summary[key]))) throw new Error('Shift report financial data is incomplete; review required');
      if (!s.ended_at || !s.pharmacy_id) throw new Error('A closed shift and business are required for the report');
      const { data: business, error: businessError } = await db.from('pharmacies').select('settings').eq('id', delivery.pharmacy_id ?? s.pharmacy_id).single();
      if (businessError) throw businessError;
      const message = shiftReportEmail({ shift: s, summary, business: delivery.business, employee: delivery.employee, branch: delivery.branch, label,
        timezone: business?.settings?.shifts?.timezone || 'Africa/Dar_es_Salaam', origin: process.env['APP_ORIGIN'] || BRAND.website });
      await sendAppEmail(delivery.recipient, `${label} · ${delivery.business}`, message.text, `shift-report-${delivery.id}`, message.html, { standaloneHtml: true });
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
