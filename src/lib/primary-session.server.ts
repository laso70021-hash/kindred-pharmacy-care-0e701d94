import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type postgres from "postgres";
import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { identityVersion, openIdentity, type IdentityEnvelope } from "./continuity-identity.server";
import { createPrimaryPasswordVerifier } from "./primary-password.server";

export const sessionHash = (value: string) => createHash("sha256").update(value).digest("hex");
const randomToken = () => randomBytes(32).toString("base64url");
const validToken = (s: string) => /^[A-Za-z0-9_-]{43}$/.test(s);
export const secretEqual = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(sessionHash(a), "hex"), Buffer.from(sessionHash(b), "hex"));
type Credential = { user_id: string; envelope: IdentityEnvelope; security_version: string };
export type PrimaryActor = {
  id: string;
  email: string;
  version: string;
  method: "password" | "google";
  /** Server-only proof used to serialize data requests against logout. */
  sessionTokenHash?: string;
};
export interface PrimarySessionConfig {
  db: postgres.Sql;
  project: string;
  identityKey: string;
  lookupKey: string;
  isActive: () => Promise<boolean>;
}

export function createPrimarySessions(config: PrimarySessionConfig) {
  const { db } = config;
  if (!/^[a-f0-9]{64}$/i.test(config.lookupKey)) throw new Error("Invalid primary lookup key");
  const lookup = (value: string) =>
    createHmac("sha256", config.lookupKey).update(value).digest("hex");
  const csrfFor = (token: string) =>
    createHmac("sha256", config.lookupKey)
      .update("csrf:" + token)
      .digest("base64url");
  async function active() {
    if (!(await config.isActive())) throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
  }
  async function audit(
    action: string,
    result: "allowed" | "denied",
    user: string | null,
    reason: string | null = null,
  ) {
    await db`INSERT INTO afyadawa_primary.auth_audit(user_id,action,result,reason) VALUES(${user},${action},${result},${reason})`;
  }
  async function consume(keys: string[]) {
    // Increment every bucket before denying; throwing inside this transaction would undo limits.
    const limits = new Map(keys.map((key) => [lookup(key), key.startsWith("ip:") ? 50 : 10]));
    const rows = await db`INSERT INTO afyadawa_primary.login_limits(key_hash,window_start,attempts)
          SELECT key_hash,clock_timestamp(),1 FROM unnest(${[...limits.keys()].sort()}::text[]) AS keys(key_hash) ORDER BY key_hash
          ON CONFLICT(key_hash) DO UPDATE SET
          window_start=CASE WHEN afyadawa_primary.login_limits.window_start < clock_timestamp()-interval '15 minutes' THEN clock_timestamp() ELSE afyadawa_primary.login_limits.window_start END,
          attempts=CASE WHEN afyadawa_primary.login_limits.window_start < clock_timestamp()-interval '15 minutes' THEN 1 ELSE afyadawa_primary.login_limits.attempts+1 END RETURNING key_hash,attempts`;
    return (
      rows.length === limits.size && rows.every((r) => r["attempts"] <= limits.get(r["key_hash"])!)
    );
  }
  async function credential(userId: string) {
    const [row] = await db<
      Credential[]
    >`SELECT user_id,envelope,security_version FROM afyadawa_primary.credentials WHERE user_id=${userId}`;
    if (!row) throw new CloudhikeAuthError(401, "AUTH_REJECTED");
    return validateCredential(row);
  }
  function validateCredential(row: Credential) {
    const identity = openIdentity(
      row.envelope,
      config.project,
      row.user_id,
      config.identityKey,
      "primary",
    );
    if (
      identityVersion(identity) !== row.security_version ||
      !identity.confirmed ||
      identity.deleted ||
      identity.anonymous ||
      identity.mfa ||
      identity.passwordRequired ||
      (identity.bannedUntil !== null &&
        (!Number.isFinite(Date.parse(identity.bannedUntil)) ||
          Date.parse(identity.bannedUntil) > Date.now()))
    )
      throw new CloudhikeAuthError(401, "AUTH_REJECTED");
    return { identity, row };
  }
  async function issue(userId: string, version: string, method: "password" | "google") {
    // Re-read account and lock its credential version against concurrent revocation.
    await active();
    const token = randomToken(),
      csrf = csrfFor(token);
    const issued = await db.begin(async (tx) => {
      const [r] =
        await tx`SELECT user_id,envelope,security_version FROM afyadawa_primary.credentials WHERE user_id=${userId} FOR UPDATE`;
      if (!r || r["security_version"] !== version)
        throw new CloudhikeAuthError(401, "AUTH_REJECTED");
      const credential = validateCredential(r as Credential);
      // One database timestamp keeps a fresh login within the twelve-hour
      // constraint even when the application and database clocks differ.
      const [created] = await tx`WITH stamp AS MATERIALIZED (SELECT clock_timestamp() AS t),
        created AS (INSERT INTO afyadawa_primary.sessions(token_hash,user_id,security_version,csrf_hash,method,created_at,last_seen_at,expires_at)
        SELECT ${sessionHash(token)},${userId},${version},${sessionHash(csrf)},${method},t,t,t+interval '12 hours' FROM stamp
        RETURNING user_id,expires_at),
        audit AS (INSERT INTO afyadawa_primary.auth_audit(user_id,action,result)
          SELECT user_id,${method + "-login"},'allowed' FROM created)
        SELECT expires_at FROM created`;
      return {email:credential.identity.email,expiresAt:new Date(created!["expires_at"]).toISOString()};
    });
    return {
      token,
      csrf,
      expiresAt: issued.expiresAt,
      user: { id: userId, email: issued.email },
    };
  }
  return {
    lookup,
    audit,
    csrfFor,
    // Server-only: callers must first redeem a one-use email token or verify
    // the authenticated actor's password change. Never accept browser user IDs.
    verifiedLink: (userId: string, version: string) => issue(userId, version, "password"),
    async password(email: string, password: string, clientAddress: string) {
      const verify = createPrimaryPasswordVerifier({
        ...config,
        store: {
          isActive: config.isActive,
          consumeAttempt: (normalized) => consume(["email:" + normalized, "ip:" + clientAddress]),
          load: async (normalized) => {
            const [r] = await db<
              Credential[]
            >`SELECT user_id,envelope,security_version FROM afyadawa_primary.credentials WHERE email_lookup=${lookup(normalized)}`;
            return r
              ? { userId: r.user_id, envelope: r.envelope, version: r["security_version"] }
              : null;
          },
        },
      });
      try {
        const verified = await verify(email, password);
        return await issue(verified.appUserId, verified.credentialVersion, "password");
      } catch (error) {
        await audit(
          "password-login",
          "denied",
          null,
          error instanceof CloudhikeAuthError ? error.code : "AUTH_UNAVAILABLE",
        );
        throw error;
      }
    },
    async google(subject: string) {
      await active();
      const [mapping] =
        await db`SELECT user_id FROM afyadawa_primary.google_identities WHERE subject=${subject}`;
      if (!mapping) {
        await audit("google-login", "denied", null, "GOOGLE_ACCOUNT_NOT_MIGRATED");
        throw new CloudhikeAuthError(403, "GOOGLE_ACCOUNT_NOT_MIGRATED");
      }
      const c = await credential(mapping["user_id"]);
      return issue(c.identity.id, c.row.security_version, "google");
    },
    async authenticate(token: string | null, csrf?: string): Promise<PrimaryActor> {
      await active();
      if (!token || !validToken(token)) throw new CloudhikeAuthError(401, "INVALID_SESSION");
      const [s] = await db`SELECT s.user_id,s.security_version,s.csrf_hash,s.method,c.envelope,
          c.security_version AS credential_security_version
        FROM afyadawa_primary.sessions s JOIN afyadawa_primary.credentials c ON c.user_id=s.user_id
        WHERE s.token_hash=${sessionHash(token)} AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
        AND s.last_seen_at>clock_timestamp()-interval '30 minutes'`;
      if (!s) throw new CloudhikeAuthError(401, "INVALID_SESSION");
      if (
        csrf !== undefined &&
        (!validToken(csrf) || !secretEqual(s["csrf_hash"], sessionHash(csrf)))
      )
        throw new CloudhikeAuthError(403, "CSRF_REJECTED");
      const c = validateCredential({
        user_id: s["user_id"],
        envelope: s["envelope"],
        security_version: s["credential_security_version"],
      });
      if (s["security_version"] !== c.row.security_version)
        throw new CloudhikeAuthError(401, "SESSION_REVOKED");
      await db`UPDATE afyadawa_primary.sessions SET last_seen_at=clock_timestamp() WHERE token_hash=${sessionHash(token)} AND revoked_at IS NULL`;
      return {
        id: c.identity.id,
        email: c.identity.email,
        version: c.row.security_version,
        method: s["method"],
        sessionTokenHash: sessionHash(token),
      };
    },
    async logout(token: string, csrf: string, global = false) {
      const actor = await this.authenticate(token, csrf);
      await db.begin(async (tx) => {
        // Lock sessions before shifts: accepted data requests finish first; queued
        // requests must recheck revocation before they can resume or sell.
        const locked = await tx`SELECT token_hash FROM afyadawa_primary.sessions
          WHERE user_id=${actor.id} AND revoked_at IS NULL
          AND (${global} OR token_hash=${sessionHash(token)})
          ORDER BY token_hash FOR UPDATE`;
        if (!locked.some((s) => s["token_hash"] === sessionHash(token)))
          throw new CloudhikeAuthError(401, "INVALID_SESSION");
        // The authenticated identity is the only target; no browser-supplied
        // business/user IDs or client timestamps are accepted by the helper.
        await tx`SELECT set_config('request.jwt.claim.sub',${actor.id},true),
          set_config('request.jwt.claim.role','authenticated',true),
          set_config('request.jwt.claims',${JSON.stringify({sub:actor.id,role:'authenticated'})},true)`;
        await tx`SELECT afyadawa_auth_impl.pause_own_shift_for_logout()`;
        await tx`UPDATE afyadawa_primary.sessions SET revoked_at=clock_timestamp()
          WHERE user_id=${actor.id} AND revoked_at IS NULL
          AND (${global} OR token_hash=${sessionHash(token)})`;
        await tx`INSERT INTO afyadawa_primary.auth_audit(user_id,action,result)
          VALUES(${actor.id},'logout','allowed')`;
      });
    },
  };
}
