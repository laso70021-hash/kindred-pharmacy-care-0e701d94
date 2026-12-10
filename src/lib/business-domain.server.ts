import type postgres from "postgres";
import { randomBytes } from "node:crypto";
import { businessOrigin } from "./business-domain";
import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { sessionHash, type PrimaryActor } from "./primary-session.server";

export function businessDomains(db: postgres.Sql, domain: string) {
  async function lookup<T>(run: (tx: postgres.TransactionSql) => Promise<T>) {
    return db.begin(async (tx) => {
      // Authentication directory reads are server-only and bounded to a validated
      // hostname / verified actor. Never inherit another request's claim settings.
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      return run(tx);
    });
  }
  async function resolve(slug: string) {
    businessOrigin(slug, domain);
    const [row] = await lookup(
      (tx) =>
        tx`select id,business_subdomain from public.pharmacies where business_subdomain=${slug}`,
    );
    if (!row) throw new CloudhikeAuthError(404, "BUSINESS_ADDRESS_NOT_FOUND");
    return { id: String(row["id"]), slug: String(row["business_subdomain"]) };
  }
  async function authorize(actor: Pick<PrimaryActor, "id">, slug: string) {
    const business = await resolve(slug);
    const [allowed] = await lookup(
      (tx) =>
        tx`select exists(select 1 from public.pharmacies p where p.id=${business.id} and (p.owner_id=${actor.id} or exists(select 1 from public.pharmacy_memberships m where m.pharmacy_id=p.id and m.user_id=${actor.id} and m.is_active is not false and m.employment_status is distinct from 'inactive') or exists(select 1 from public.user_roles r where r.user_id=${actor.id} and r.role='super_admin'))) allowed`,
    );
    if (!allowed?.["allowed"]) throw new CloudhikeAuthError(403, "BUSINESS_ADDRESS_ACCESS_DENIED");
    return business;
  }
  return {
    resolve,
    authorize,
    async transfer(actor: PrimaryActor, token: string, slug: string, binding: string) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(binding))
        throw new CloudhikeAuthError(400, "INVALID_BUSINESS_LOGIN");
      const business = await authorize(actor, slug),
        value = randomBytes(32).toString("base64url");
      await db.begin(async (tx) => {
        // Serialize issuance per session and keep bounded outstanding grants.
        await tx`select token_hash from afyadawa_primary.sessions where token_hash=${sessionHash(token)} for update`;
        await tx`delete from afyadawa_primary.business_login_transfers where session_hash=${sessionHash(token)} or expires_at<clock_timestamp()`;
        await tx`insert into afyadawa_primary.business_login_transfers(token_hash,session_hash,pharmacy_id,binding_hash,expires_at) values(${sessionHash(value)},${sessionHash(token)},${business.id},${sessionHash(binding)},clock_timestamp()+interval '60 seconds')`;
      });
      return {
        url: businessOrigin(slug, domain) + "/auth#business_login=" + value + "&state=" + binding,
      };
    },
    async consume(value: string, slug: string, binding: string) {
      if (!/^[A-Za-z0-9_-]{43}$/.test(value))
        throw new CloudhikeAuthError(401, "INVALID_BUSINESS_LOGIN");
      const business = await resolve(slug);
      const [grant] =
        await db`update afyadawa_primary.business_login_transfers t set consumed_at=clock_timestamp() from afyadawa_primary.sessions s,afyadawa_primary.credentials c
    where t.token_hash=${sessionHash(value)} and t.binding_hash=${sessionHash(binding)} and t.pharmacy_id=${business.id} and t.consumed_at is null and t.expires_at>clock_timestamp()
    and s.token_hash=t.session_hash and s.revoked_at is null and s.expires_at>clock_timestamp() and s.last_seen_at>clock_timestamp()-interval '30 minutes'
    and c.user_id=s.user_id and c.security_version=s.security_version returning s.user_id,s.security_version`;
      if (!grant) throw new CloudhikeAuthError(401, "INVALID_BUSINESS_LOGIN");
      return { id: String(grant["user_id"]), version: String(grant["security_version"]) };
    },
  };
}
