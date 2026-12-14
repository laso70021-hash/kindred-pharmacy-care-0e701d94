import type postgres from 'postgres';

type Send = (to: string, subject: string, text: string, key: string) => Promise<unknown>;

/**
 * Emails platform admins about a newly submitted registration. Best effort: the
 * registration is already saved, so a delivery problem must never fail signup.
 */
export async function notifyAdminsOfRegistration(db: postgres.Sql, send: Send, origin: string, ownerId: string) {
  try {
    const { business, admins } = await db.begin(async tx => {
      await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claim.sub','',true)`;
      const [business] = await tx`select id,name,owner_name,email,phone,city,updated_at from public.pharmacies where owner_id=${ownerId} and status='pending' order by created_at desc limit 1`;
      const admins = await tx`select lower(email) email from public.admin_email_allowlist
        union select lower(u.email) from auth.users u join public.user_roles r on r.user_id=u.id where r.role='super_admin'`;
      return { business, admins };
    });
    if (!business) return;
    if (!admins.length) {
      console.error('Registration notice not sent: no admin email is configured.');
      return;
    }
    const text = `A new business registration is waiting for approval.\n\nBusiness: ${business['name']}\nOwner: ${business['owner_name'] ?? '-'}\nEmail: ${business['email'] ?? '-'}\nPhone: ${business['phone'] ?? '-'}\nCity: ${business['city'] ?? '-'}\n\nReview it: ${origin}/admin`;
    const submitted = new Date(business['updated_at'] as string).getTime();
    const results = await Promise.allSettled(admins.map(admin =>
      send(String(admin['email']), 'New registration awaiting approval', text,
        `registration-notice:${business['id']}:${submitted}:${admin['email']}`)));
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed) console.error(`Registration notice failed for ${failed} of ${results.length} admin emails.`);
  } catch (error) {
    console.error('Registration notice failed.', (error as { code?: unknown }).code ?? 'unknown');
  }
}
