import type postgres from "postgres";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import {
  identityVersion,
  sealIdentity,
  type ContinuityIdentity,
} from "./continuity-identity.server";
import { sessionHash, type PrimaryActor } from "./primary-session.server";

type Invitation = {
  id: string;
  pharmacy_id: string;
  email: string;
  full_name: string | null;
  business_name: string;
  issued_by: string;
};
export function nativeStaffInvitations(config: {
  db: postgres.Sql;
  project: string;
  identityKey: string;
  lookupKey: string;
  origin: string;
  send: (email: string, subject: string, text: string, key: string) => Promise<unknown>;
}) {
  const { db } = config;
  const validateDelegation=async(tx:postgres.TransactionSql,inviteId:string)=>{
    const [decision]=await tx`with invitation as (select i.*,r.permissions from pharmacy_invites i join pharmacy_access_roles r on r.id=i.access_role_id and r.pharmacy_id=i.pharmacy_id where i.id=${inviteId}),
      scopes as (select i.*,b.id checked_branch from invitation i join branches b on b.pharmacy_id=i.pharmacy_id and b.is_active where case when cardinality(i.branch_ids)>0 then b.id=any(i.branch_ids) when i.branch_id is not null then b.id=i.branch_id else true end),
      grants as (select s.pharmacy_id,s.checked_branch,code from scopes s cross join lateral unnest(case when s.branch_permissions ? s.checked_branch::text then array(select jsonb_array_elements_text(s.branch_permissions->s.checked_branch::text)) else s.permissions end) code)
      select exists(select 1 from invitation) and (exists(select 1 from invitation i where is_platform_admin() or is_pharmacy_owner(i.pharmacy_id)) or (
       exists(select 1 from scopes)
       and not exists(select 1 from invitation i where coalesce(cardinality(i.branch_ids),0)=0 and i.branch_id is null and not can_access_branch(i.pharmacy_id,null))
       and not exists(select 1 from scopes where not can_access_branch(pharmacy_id,checked_branch))
       and not exists(select 1 from grants where not has_business_permission(pharmacy_id,checked_branch,code,false))
       and not exists(select 1 from invitation i where i.organization_access and (not can_access_branch(i.pharmacy_id,null) or exists(select 1 from unnest(i.permissions) code where not has_business_permission(i.pharmacy_id,null,code,false))))
      )) allowed`;
    if(!decision?.['allowed'])throw new Error('This invitation grants access beyond the inviter’s current permissions. Ask the owner to review the role and locations.');
  };
  const actorContext = async (tx: postgres.TransactionSql, actor: PrimaryActor) => {
    await tx`select set_config('request.jwt.claim.sub',${actor.id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claims',${JSON.stringify({ sub: actor.id, role: "authenticated", email: actor.email })},true),set_config('afyadawa.rpc_definer','off',true)`;
  };
  const read = async (
    tx: postgres.TransactionSql,
    token: string,
    lock = false,
  ): Promise<Invitation> => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token))
      throw new Error("Invitation link is invalid or expired. Ask the owner to resend it.");
    // The bearer value is never stored; joins also check the live invitation.
    const rows = await tx.unsafe<Invitation[]>(
      `select i.id,i.pharmacy_id,i.email,i.full_name,p.name business_name,t.issued_by from afyadawa_primary.staff_invitation_tokens t join public.pharmacy_invites i on i.id=t.invite_id join public.pharmacies p on p.id=i.pharmacy_id where t.token_hash=$1 and t.consumed_at is null and t.expires_at>clock_timestamp() and i.status='pending' ${lock ? "for update of t,i" : ""}`,
      [sessionHash(token)],
    );
    if (!rows[0])
      throw new Error("Invitation link is invalid or expired. Ask the owner to resend it.");
    const row = rows[0];
    await tx`select set_config('request.jwt.claim.sub',${row.issued_by},true)`;
    const [access] =
      await tx`select has_business_permission(${row.pharmacy_id},null,'staff.invite',true) allowed`;
    if (!access?.["allowed"])
      throw new Error(
        "The inviter no longer has permission. Ask the business owner to resend the invitation.",
      );
    await validateDelegation(tx,row.id);
    return row;
  };
  return {
    async send(actor: PrimaryActor, inviteId: string) {
      const token = randomBytes(32).toString("base64url"),
        digest = sessionHash(token);
      const invitation = await db.begin(async (tx) => {
        await actorContext(tx, actor);
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const [i] =
          await tx`select i.*,p.name business_name,p.business_type from pharmacy_invites i join pharmacies p on p.id=i.pharmacy_id where i.id=${inviteId} for update of i`;
        if (!i || i["status"] !== "pending")
          throw new Error("Pending employee invitation required.");
        await tx`select require_business_permission(${i["pharmacy_id"]},null,'staff.invite',true)`;
        await validateDelegation(tx,inviteId);
        await tx`update afyadawa_primary.staff_invitation_tokens set consumed_at=clock_timestamp() where invite_id=${inviteId} and consumed_at is null`;
        await tx`insert into afyadawa_primary.staff_invitation_tokens(token_hash,invite_id,issued_by) values(${digest},${inviteId},${actor.id})`;
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        await tx`insert into audit_logs(pharmacy_id,user_id,action,entity,entity_id) values(${i["pharmacy_id"]},${actor.id},'invitation_link_issued','pharmacy_invite',${inviteId})`;
        return i;
      });
      try {
        await config.send(
          String(invitation["email"]),
          "Join your supplier team — Afyadawa",
          `You are invited to ${invitation["business_name"]}. Open this verification link to set your own password and join the assigned team: ${config.origin}/auth#staff-invite=${token}\nThe link expires in 48 hours. Existing accounts keep their current password.`,
          `native-staff-invite:${digest}`,
        );
      } catch (e) {
        await db`update afyadawa_primary.staff_invitation_tokens set consumed_at=clock_timestamp() where token_hash=${digest}`;
        throw e;
      }
      return { sent: true };
    },
    async inspect(token: string) {
      return db.begin(async (tx) => {
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const i = await read(tx, token);
        const [existing] =
          await tx`select id from auth.users where lower(email)=lower(${i.email}) limit 1`;
        return { business: i.business_name, email: i.email, existing: !!existing };
      });
    },
    async accept(token: string, password: string) {
      if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72)
        throw new Error(
          "Use a password of at least 12 characters and no more than 72 UTF-8 bytes.",
        );
      // Hash before taking row locks. No generated password is sent by an owner.
      const passwordHash = await hash(password, 12);
      return db.begin(async (tx) => {
        await tx`select set_config('afyadawa.rpc_definer','on',true)`;
        const i = await read(tx, token, true),
          email = i.email.trim().toLowerCase();
        await tx`select pg_advisory_xact_lock(hashtextextended(${email},0))`;
        const [existing] = await tx`select id from auth.users where lower(email)=${email} limit 1`;
        if (existing)
          throw new Error(
            "This account already exists. Sign in with its existing password and accept the invitation from your account.",
          );
        const id = randomUUID(),
          now = new Date().toISOString();
        // Native auth.users is the minimal FK identity projection, not a
        // CloudHike Auth credential store. Never add passwords or global roles.
        await tx`insert into auth.users(id,email,email_confirmed_at,created_at,updated_at) values(${id},${email},${now},${now},${now})`;
        await tx`insert into profiles(id,email,full_name) values(${id},${email},${i.full_name??''})`;
        await tx`insert into account_onboarding(user_id,password_required) values(${id},false)`;
        const identity: ContinuityIdentity = {
          id,
          email,
          passwordHash,
          confirmed: true,
          bannedUntil: null,
          deleted: false,
          anonymous: false,
          sso: false,
          mfa: false,
          passwordRequired: false,
          updatedAt: now,
        };
        const envelope = sealIdentity(identity, config.project, config.identityKey, "primary"),
          version = identityVersion(identity),
          lookup = createHmac("sha256", config.lookupKey).update(email).digest("hex");
        await tx`insert into afyadawa_primary.credentials(user_id,email_lookup,envelope,security_version) values(${id},${lookup},${tx.json(envelope)},${version})`;
        await actorContext(tx, { id, email, version, method: "password" });
        const [accepted] = await tx`select accept_invitation(${i.id}) business_id`;
        await tx`update afyadawa_primary.staff_invitation_tokens set consumed_at=clock_timestamp() where token_hash=${sessionHash(token)}`;
        await tx`insert into afyadawa_primary.auth_audit(user_id,action,result) values(${id},'staff-invitation-accepted','allowed')`;
        return { email, businessId: String(accepted?.["business_id"]) };
      });
    },
  };
}
