import { describe, expect, it } from 'vitest';
import { operationalReportEmail, type OperationalEmailInput } from '@/lib/operational-email-template';
const base: OperationalEmailInput = { businessId: 'test-business', business: '<Test Pharmacy>', frequency: 'daily', period: { start: '2026-11-28T21:00:00Z', end: '2026-11-29T21:00:00Z' }, insights: 'No activity recorded. <script>unsafe</script>', sales: { count: 0, total: 0 }, stock: { currentUnits: 0, expiredUnits: 0, expiringWithin30Days: 0 } };
describe('operational email templates', () => {
  it('renders all three frequencies with safe HTML and business-specific links', () => {
    for (const frequency of ['daily', 'weekly', 'monthly'] as const) {
      const email = operationalReportEmail({ ...base, frequency });
      expect(email.html).toContain('&#60;Test Pharmacy&#62;');
      expect(email.html).not.toContain('<script>');
      expect(email.html).toContain('src="https://www.afyadawa.co.tz/brand/afyadawa_logo_white.png?v=b04f8089268bba3e"');
      expect(email.html).toContain('pharmacy?id=test-business');
      expect(email.html).toContain('01. Financial Performance');
      expect(email.html).toContain('05. Recommended Actions');
      expect(email.text).toContain('TZS 0.00');
      expect(email.text).toContain('not confirmation');
    }
  });
  it('distinguishes unavailable figures from recorded zeros and labels tests', () => {
    const email = operationalReportEmail({ ...base, sales: undefined, test: true });
    expect(email.text).toContain('Total Sales Revenue: N/A');
    expect(email.subject).toContain('[TEST]');
    expect(email.html).toContain('synthetic QA figures');
  });
});
