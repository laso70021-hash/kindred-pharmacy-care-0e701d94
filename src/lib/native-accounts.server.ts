import type postgres from 'postgres';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import { identityVersion, openIdentity, sealIdentity, type ContinuityIdentity } from './continuity-identity.server';
import { NEW_PASSWORD_MIN_LENGTH, NEW_PASSWORD_MAX_LENGTH, newPasswordError } from './password-policy';
import type { PrimaryActor } from './primary-session.server';
import { notifyAdminsOfRegistration } from './registration-notice.server';
export class NativeAccountError extends Error { readonly status = 400; }

export function nativeAccounts(config: { db: postgres.Sql; project: string; identityKey: string; lookupKey: string; origin: string; send: (to: string, subject: string, text: string, key: string, html?: string, options?: { replyTo?: string; recipientName?: string }) => Promise<unknown> }) {
 const { db } = config;
 const digest = (s: string) => createHash('sha256').update(s).digest('hex');
 const lookup = (s: string) => createHmac('sha256', config.lookupKey).update(s.trim().toLowerCase()).digest('hex');
 const emailSchema = z.string().trim().toLowerCase().email().max(320);
 const passwordSchema = z.string().min(NEW_PASSWORD_MIN_LENGTH).max(NEW_PASSWORD_MAX_LENGTH).refine(value=>newPasswordError(value)===null,'Password is too long. Use fewer characters.');
 const envelope = (identity: ContinuityIdentity) => sealIdentity(identity, config.project, config.identityKey, 'primary');
 const open = (r: { user_id: string; envelope: Parameters<typeof openIdentity>[0] }) => openIdentity(r.envelope, config.project, r.user_id, config.identityKey, 'primary');
 const claim = async (tx: postgres.TransactionSql, actor?: PrimaryActor) => {
  await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claim.sub',${actor?.id ?? ''},true)`;
 };
 const limit = async (email: string, kind: string, cap=5) => {
  const [r] = await db`insert into afyadawa_primary.login_limits(key_hash,window_start,attempts) values(${lookup(kind+':'+email)},clock_timestamp(),1) on conflict(key_hash) do update set window_start=case when afyadawa_primary.login_limits.window_start<clock_timestamp()-interval '15 minutes' then clock_timestamp() else afyadawa_primary.login_limits.window_start end,attempts=case when afyadawa_primary.login_limits.window_start<clock_timestamp()-interval '15 minutes' then 1 else afyadawa_primary.login_limits.attempts+1 end returning attempts`;
  if (Number(r?.['attempts']) > cap) throw new NativeAccountError('Too many account requests. Try again in 15 minutes.');
 };
 const token = async (tx: postgres.TransactionSql, user: string, purpose: 'verify'|'reset'|'invite') => {
  const value = randomBytes(32).toString('base64url');
  await tx`insert into afyadawa_primary.email_tokens(token_hash,user_id,purpose,expires_at) values(${digest(value)},${user},${purpose},clock_timestamp()+interval '1 hour')`;
  return value;
 };
 const create = async (tx: postgres.TransactionSql, input: { email: string; password: string; fullName: string; setup: boolean }) => {
  const id = randomUUID();
  const identity: ContinuityIdentity = { id, email: input.email, passwordHash: await hash(input.password,12), confirmed: false, bannedUntil: null, deleted: false, anonymous: false, sso: false, mfa: false, passwordRequired: input.setup, updatedAt: new Date().toISOString() };
  await tx`insert into auth.users(id,email,created_at,updated_at) values(${id},${input.email},now(),now())`;
  await tx`insert into public.profiles(id,email,full_name) values(${id},${input.email},${input.fullName})`;
  await tx`insert into afyadawa_primary.credentials(user_id,email_lookup,envelope,security_version) values(${id},${lookup(input.email)},${tx.json(envelope(identity))},${identityVersion(identity)})`;
  return identity;
 };
 const ensureRegistration = async (tx: postgres.TransactionSql, userId: string, registration?: unknown) => {
  if (!registration || typeof registration !== 'object' || Array.isArray(registration)) return false;
  const [saved] = await tx`select id,status::text status from public.pharmacies where owner_id=${userId} order by created_at desc limit 1 for update`;
  // A previous attempt may have created an unverified account but failed before
  // its application was stored. Retrying signup should finish that same account.
  if (!saved || saved['status'] === 'rejected') {
   await tx`select set_config('request.jwt.claim.sub',${userId},true)`;
   await tx`select public.create_registration(${userId},${tx.json(registration as postgres.JSONValue)})`;
   return true;
  }
  return false;
 };
 const verified = async (tx: postgres.TransactionSql, identity: ContinuityIdentity) => {
  identity.confirmed = true; identity.updatedAt = new Date().toISOString();
  await tx`update auth.users set email_confirmed_at=coalesce(email_confirmed_at,now()),updated_at=now() where id=${identity.id}`;
  // Server-owned allowlist only, after proof of mailbox ownership. No roles from metadata.
  await tx`insert into public.user_roles(user_id,role) select ${identity.id},'super_admin'::public.user_role where exists(select 1 from public.admin_email_allowlist where lower(email)=lower(${identity.email})) on conflict do nothing`;
 };
 const save = async (tx: postgres.TransactionSql, identity: ContinuityIdentity) => {
  const version = identityVersion(identity);
  await tx`update afyadawa_primary.credentials set envelope=${tx.json(envelope(identity))},security_version=${version} where user_id=${identity.id}`;
  await tx`update afyadawa_primary.sessions set revoked_at=now() where user_id=${identity.id} and revoked_at is null`;
  await tx`update afyadawa_primary.email_tokens set consumed_at=now() where user_id=${identity.id} and consumed_at is null`;
  return { id: identity.id, version, email: identity.email };
 };
 return {
  async signUp(input: { email: string; password: string; fullName: string; registration?: unknown }) {
   const email = emailSchema.parse(input.email), password = passwordSchema.parse(input.password);
   const fullName = z.string().trim().min(1).max(120).parse(input.fullName || email.split('@')[0]);
   await limit(email,'signup');
   await limit('deployment','signup-total',100);
   const result = await db.begin(async tx => {
    await claim(tx); await tx`select pg_advisory_xact_lock(hashtextextended(${lookup(email)},0))`;
    const [existing] = await tx`select user_id,envelope from afyadawa_primary.credentials where email_lookup=${lookup(email)} for update`;
    if (existing) {
      const identity=open(existing as Parameters<typeof open>[0]);
      if(identity.confirmed||identity.deleted||identity.passwordRequired||identity.mfa)return null;
      const submitted = await ensureRegistration(tx, existing['user_id'], input.registration);
      return {id:identity.id,token:await token(tx,identity.id,'verify'),submitted};
    }
    const identity = await create(tx,{email,password,fullName,setup:false});
    const submitted = await ensureRegistration(tx, identity.id, input.registration);
    return { id: identity.id, token: await token(tx,identity.id,'verify'), submitted };
   });
   // Signup is unauthenticated until the user verifies their email. Pass the
   // name collected here so the email renderer doesn't attempt a session-bound
   // profile read before the account has a session.
   if (result) {
    // Before the verification send, so a failure there cannot hide the application from admins.
    if (result.submitted) await notifyAdminsOfRegistration(db, config.send, config.origin, result.id);
    try {
     await config.send(email,'Verify your Afyadawa account',`Verify your email: ${config.origin}/auth#native_verify=${result.token}`,'native-verify:'+digest(result.token), undefined, { recipientName: fullName });
    } catch {
     throw new NativeAccountError('Your account was saved, but the verification email could not be sent. Submit again to retry delivery.');
    }
   }
   return { user: result ? {id:result.id,email} : null, session: null };
  },
  async googleSignUp(input: { subject: string; email: string; fullName: string; registration: unknown; managed: boolean; userId?: string }) {
   const email = emailSchema.parse(input.email),
    subject = z.string().min(1).max(256).parse(input.subject),
    fullName = z.string().trim().min(1).max(120).parse(input.fullName),
    registration = z.record(z.string(), z.unknown()).parse(input.registration);
   const userId = input.managed
    ? z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).parse(input.userId)
    : randomUUID();
   await limit(email, 'google-signup');
   await limit('deployment', 'google-signup-total', 100);
   await db.begin(async tx => {
    await claim(tx);
    await tx`select pg_advisory_xact_lock(hashtextextended(${lookup(email)},0))`;
    const [linked] = await tx`select user_id from afyadawa_primary.google_identities where subject=${subject} for update`;
    const [existingId] = await tx`select user_id from afyadawa_primary.credentials where user_id=${userId} for update`;
    const [existingEmail] = await tx`select user_id from afyadawa_primary.credentials where email_lookup=${lookup(email)} for update`;
    if (linked || existingId || existingEmail)
      throw new NativeAccountError('This Google account or email already has an Afyadawa account. Sign in with that account or use Forgot password; accounts are never joined by matching email alone.');
    if (input.managed) {
      const [providerUser] = await tx`select id from auth.users where id=${userId} and lower(email)=${email} and email_confirmed_at is not null`;
      if (!providerUser) throw new NativeAccountError('Google could not verify this account. Please try again.');
    } else {
      const [providerUser] = await tx`select id from auth.users where lower(email)=${email} for update`;
      if (providerUser) throw new NativeAccountError('This email already has an account. Sign in with that account or use Forgot password.');
      await tx`insert into auth.users(id,email,email_confirmed_at,created_at,updated_at) values(${userId},${email},now(),now(),now())`;
    }
    const identity: ContinuityIdentity = {
      id: userId, email, passwordHash: await hash(randomBytes(32).toString('base64url'), 12),
      confirmed: true, bannedUntil: null, deleted: false, anonymous: false, sso: true,
      mfa: false, passwordRequired: false, updatedAt: new Date().toISOString(),
    };
    await tx`insert into public.profiles(id,email,full_name) values(${userId},${email},${fullName})
      on conflict(id) do update set email=excluded.email,full_name=excluded.full_name`;
    await tx`insert into afyadawa_primary.credentials(user_id,email_lookup,envelope,security_version)
      values(${userId},${lookup(email)},${tx.json(envelope(identity))},${identityVersion(identity)})`;
    await tx`insert into afyadawa_primary.google_identities(subject,user_id) values(${subject},${userId})`;
    await tx`select set_config('request.jwt.claim.sub',${userId},true)`;
    await tx`select public.create_registration(${userId},${tx.json(registration as postgres.JSONValue)})`;
    await verified(tx, identity);
    await tx`insert into afyadawa_primary.auth_audit(user_id,action,result) values(${userId},'google-signup','allowed')`;
   });
   await notifyAdminsOfRegistration(db, config.send, config.origin, userId);
   return { user: { id: userId, email } };
  },
  async requestReset(rawEmail: string) {
   const email=emailSchema.parse(rawEmail); await limit(email,'reset');await limit('deployment','reset-total',100);
   const result=await db.begin(async tx=>{
    const [r]=await tx`select c.user_id,c.envelope,p.full_name from afyadawa_primary.credentials c left join public.profiles p on p.id=c.user_id where c.email_lookup=${lookup(email)}`;
    if(!r)return null;const identity=open(r as Parameters<typeof open>[0]);
    if(!identity.confirmed||identity.deleted||identity.mfa)return null;
    const profileName = typeof r['full_name'] === 'string' ? r['full_name'].trim() : '';
    return { token: await token(tx,identity.id,'reset'), recipientName: profileName || email.split('@')[0]! };
   });
   if(result)await config.send(email,'Reset your Afyadawa password',`Choose a new password: ${config.origin}/reset-password#native_reset=${result.token}`,'native-reset:'+digest(result.token), undefined, { recipientName: result.recipientName });
   return {sent:true}; // Same response for unknown/unconfirmed accounts.
  },
  async redeem(value: string, password?: string) {
   if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new NativeAccountError('Invalid or expired account link.');
   if(password!==undefined)passwordSchema.parse(password);
   return db.begin(async tx=>{
    await claim(tx);
    const [t]=await tx`select * from afyadawa_primary.email_tokens where token_hash=${digest(value)} for update`;
    if(!t||t['consumed_at']||new Date(t['expires_at'] as string).getTime()<=Date.now())throw new NativeAccountError('This account link is invalid, expired or already used.');
    if((t['purpose']==='verify')!==(password===undefined))throw new NativeAccountError('Use this account link for its original purpose.');
    const [r]=await tx`select user_id,envelope from afyadawa_primary.credentials where user_id=${t['user_id']} for update`;
    if(!r)throw new NativeAccountError('Account is unavailable.');const identity=open(r as Parameters<typeof open>[0]);
    if(identity.deleted||identity.mfa||identity.bannedUntil&&Date.parse(identity.bannedUntil)>Date.now())throw new NativeAccountError('Account is unavailable.');
    if(password!==undefined){
      identity.passwordHash=await hash(password,12);identity.passwordRequired=false;
      await tx`update public.account_onboarding set password_required=false where user_id=${identity.id}`;
      // Mailbox proof and a new password complete recovery. Clear this account's
      // old failures, while retaining deployment/IP and recovery-request limits.
      await tx`delete from afyadawa_primary.login_limits where key_hash=${lookup('email:'+identity.email)}`;
    }
    await verified(tx,identity);
    await tx`update afyadawa_primary.email_tokens set consumed_at=now() where token_hash=${digest(value)}`;
    return save(tx,identity);
   });
  },
  async updatePassword(actor: PrimaryActor, userId: string, password: string, temporary=false) {
   passwordSchema.parse(password);
   return db.begin(async tx=>{
    await claim(tx,actor);
    if(actor.id!==userId){
     const [allowed]=await tx`select public.is_platform_admin() allowed,exists(select 1 from public.user_roles where user_id=${userId} and role='super_admin') target_admin`;
     if(!allowed?.['allowed']||allowed['target_admin'])throw new NativeAccountError('Administrator access required; administrator accounts cannot be reset here.');
    }
    const [r]=await tx`select user_id,envelope from afyadawa_primary.credentials where user_id=${userId} for update`;
    if(!r)throw new NativeAccountError('Account not found.');const identity=open(r as Parameters<typeof open>[0]);
    identity.passwordHash=await hash(password,12);identity.passwordRequired=temporary;identity.updatedAt=new Date().toISOString();
    await tx`update public.account_onboarding set password_required=${temporary} where user_id=${userId}`;
    return save(tx,identity);
   });
  },
  async invitation(actor: PrimaryActor, rawEmail: string, redirect: string) {
   const email=emailSchema.parse(rawEmail);
   if(new URL(redirect).origin!==config.origin)throw new NativeAccountError('Invitation must return to this application.');
   return db.begin(async tx=>{
    await claim(tx,actor);
    const [allowed]=await tx`select public.is_platform_admin() or exists(select 1 from public.pharmacies p where public.has_business_permission(p.id,null,'staff.invite',true) or public.has_business_permission(p.id,null,'customers.manage',true) or public.has_business_permission(p.id,null,'suppliers.manage',true)) allowed`;
    if(!allowed?.['allowed'])throw new NativeAccountError('Current account invitation permission required.');
    await tx`select pg_advisory_xact_lock(hashtextextended(${lookup(email)},0))`;
    const [existing]=await tx`select user_id,envelope from afyadawa_primary.credentials where email_lookup=${lookup(email)} for update`;
    const identity=existing?open(existing as Parameters<typeof open>[0]):await create(tx,{email,password:randomBytes(32).toString('base64url'),fullName:email.split('@')[0]!,setup:true});
    if(existing&&!identity.passwordRequired)throw new NativeAccountError('This email already has an account.');
    const value=await token(tx,identity.id,'invite');
    return {user:{id:identity.id,email},properties:{action_link:config.origin+'/set-password#native_setup='+value}};
   });
  },
  async deleteAccount(actor: PrimaryActor, userId: string) {
   return db.begin(async tx=>{
    await claim(tx,actor);
    const [guard]=await tx`select public.is_platform_admin() allowed,exists(select 1 from public.user_roles where user_id=${userId} and role='super_admin') protected,exists(select 1 from public.pharmacies where owner_id=${userId}) or exists(select 1 from public.pharmacy_memberships where user_id=${userId}) or exists(select 1 from public.sales where cashier_id=${userId}) or exists(select 1 from public.audit_logs where user_id=${userId}) history`;
    if(!guard?.['allowed']||guard['protected']||guard['history']||actor.id===userId)throw new NativeAccountError('This account has protected access or operational history. Remove workspace access instead.');
    await tx`delete from afyadawa_primary.sessions where user_id=${userId}`;
    await tx`delete from afyadawa_primary.credentials where user_id=${userId}`;
    await tx`delete from public.profiles where id=${userId}`;
    await tx`delete from auth.users where id=${userId}`;
   });
  },
 };
}

