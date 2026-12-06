import type postgres from "postgres";
import type { PrimaryActor } from "./primary-session.server";
import { CloudhikeAuthError } from "./cloudhike-auth.server";

/** Uses the imported, unmodified business permission bodies. No role comes from
 * request JSON, profile metadata or an OAuth email. Every call re-evaluates SQL.
 */
export function createPrimaryPermissions(db: postgres.Sql) {
  async function asActor<T>(actor: PrimaryActor, run: (tx: postgres.TransactionSql) => Promise<T>) {
    return db.begin(async (tx) => {
      await tx`SELECT set_config('request.jwt.claim.sub',${actor.id},true),
        set_config('request.jwt.claim.role','authenticated',true),
        set_config('request.jwt.claims',${JSON.stringify({ sub: actor.id, role: "authenticated" })},true),
        set_config('afyadawa.rpc_definer','off',true)`;
      return run(tx);
    });
  }
  return {
    async bootstrap(actor: PrimaryActor) {
      return asActor(actor, async (tx) => {
        const [row] = await tx`SELECT
          (SELECT to_jsonb(p) FROM public.profiles p WHERE p.id=${actor.id}) AS profile,
          (SELECT coalesce(jsonb_agg(role),'[]'::jsonb) FROM public.user_roles WHERE user_id=${actor.id}) AS roles,
          (SELECT password_required FROM public.account_onboarding WHERE user_id=${actor.id}) AS password_required`;
        return row ?? { profile: null, roles: [], password_required: null };
      });
    },
    async overview(actor: PrimaryActor) {
      return asActor(actor, async (tx) => {
        const roles = await tx`SELECT role FROM public.user_roles WHERE user_id=${actor.id}`;
        const scopes =
          await tx`SELECT p.id,p.name,p.business_type,p.status,b.id AS branch_id,b.name AS branch_name,
          public.can_access_branch(p.id,b.id) AS allowed
          FROM public.pharmacies p JOIN public.branches b ON b.pharmacy_id=p.id
          WHERE public.can_access_branch(p.id,b.id) ORDER BY p.name,b.name`;
        return { roles: roles.map((r) => r["role"]), scopes };
      });
    },
    async check(
      actor: PrimaryActor,
      pharmacy: string,
      branch: string | null,
      permission: string,
      write: boolean,
    ) {
      if (
        !/^[a-f0-9-]{36}$/i.test(pharmacy) ||
        (branch !== null && !/^[a-f0-9-]{36}$/i.test(branch)) ||
        !/^[a-z][a-z0-9_.]{1,100}$/.test(permission)
      )
        throw new CloudhikeAuthError(400, "INVALID_PERMISSION_REQUEST");
      return asActor(actor, async (tx) => {
        const [r] =
          await tx`SELECT public.has_business_permission(${pharmacy}::uuid,${branch}::uuid,${permission},${write}) AS allowed`;
        await tx`INSERT INTO afyadawa_primary.auth_audit(user_id,action,result,reason)
          VALUES(${actor.id},'permission-check',${r?.["allowed"] ? "allowed" : "denied"},${JSON.stringify({ pharmacy, branch, permission, write })})`;
        return r?.["allowed"] === true;
      });
    },
  };
}
