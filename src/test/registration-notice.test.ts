import { describe, expect, it, vi } from 'vitest';
import { notifyAdminsOfRegistration } from '@/lib/registration-notice.server';

function database(business: object | undefined, admins: { email: string }[]) {
  const tx = vi.fn((strings: TemplateStringsArray) => {
    const sql = strings.join('?');
    if (sql.includes('from public.pharmacies')) return Promise.resolve(business ? [business] : []);
    if (sql.includes('admin_email_allowlist')) return Promise.resolve(admins);
    return Promise.resolve([]);
  });
  return { begin: (run: (t: typeof tx) => unknown) => run(tx) } as never;
}
const pending = { id: 'b1', name: 'Test Pharmacy', updated_at: '2026-12-14T10:00:00Z' };

describe('registration admin notice', () => {
  it('emails every admin with a review link', async () => {
    const send = vi.fn().mockResolvedValue({});
    await notifyAdminsOfRegistration(database(pending, [{ email: 'a@x.tz' }, { email: 'b@x.tz' }]), send, 'https://afyadawa.co.tz', 'u1');
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]![2]).toContain('https://afyadawa.co.tz/admin');
  });
  it('sends nothing without a pending registration', async () => {
    const send = vi.fn();
    await notifyAdminsOfRegistration(database(undefined, [{ email: 'a@x.tz' }]), send, 'https://afyadawa.co.tz', 'u1');
    expect(send).not.toHaveBeenCalled();
  });
  it('never fails signup when delivery fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = vi.fn().mockRejectedValue(new Error('down'));
    await expect(notifyAdminsOfRegistration(database(pending, [{ email: 'a@x.tz' }]), send, 'https://afyadawa.co.tz', 'u1')).resolves.toBeUndefined();
  });
});
