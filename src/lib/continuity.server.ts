import { retryPrimarySignIn } from "./primary-sign-in";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { compare } from "bcryptjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type postgres from "postgres";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cloudhikePool, ensureMetadata } from "./cloudhike-mirror.server";
import migration from "../../supabase/migrations/cloudhike/0003_continuity.sql?raw";
import {
  authServiceUnavailable,
  identitySnapshotFresh,
  identityVersion,
  openIdentity,
  passwordIdentityAllowed,
  sealIdentity,
  type ContinuityIdentity,
  type IdentityEnvelope,
} from "./continuity-identity.server";
import {
  continuitySaleInput,
  newOperationBackend,
  type ContinuityCatalogue,
  type ContinuitySaleInput,
} from "./continuity";

const SCHEMA = "afyadawa_continuity";
const source = supabaseAdmin as unknown as SupabaseClient;
const runtime = globalThis as typeof globalThis & { continuityInit?: Promise<void> };
const MAX_IDENTITY_AGE = 4 * 60 * 60_000;
const COOKIE = "afyadawa_continuity";
type Tx = postgres.TransactionSql;
type SessionUser = { id: string; email: string };
type Operation = {
  id: string;
  user_id: string;
  pharmacy_id: string;
  branch_id: string;
  payload: ContinuitySaleInput["payload"];
  captured_at: Date;
  backend: "supabase" | "cloudhike";
  state: string;
  result: Record<string, unknown> | null;
  certificate_id: string | null;
  allocations: unknown;
  settled_at: Date | null;
};
type Certificate = {
  id: string;
  user_id: string;
  pharmacy_id: string;
  branch_id: string;
  shift_id: string | null;
  issued_at: string;
  valid_until: string;
  can_discount: boolean;
  business: string;
  branch: string;
  branch_code: string;
  closed: boolean;
};
type Reservation = {
  id: string;
  batch_id: string;
  pharmacy_id: string;
  branch_id: string;
  product_id: string;
  quantity: number;
  unit_price: string | number;
  unit_cost: string | number | null;
  product_name: string;
  expiry_date: string;
  created_at: string;
};

export const continuityConfigured = () => process.env["CLOUDHIKE_CONTINUITY_ENABLED"] === "1";
function key() {
  const value = process.env["CLOUDHIKE_IDENTITY_KEY"];
  if (!value) throw new Error("Continuity identity key is missing");
  return value;
}
function project() {
  const value = process.env["SUPABASE_PROJECT_ID"]!;
  if (
    !/^[a-z0-9]{20}$/.test(value) ||
    new URL(process.env["SUPABASE_URL"]!).hostname !== `${value}.supabase.co`
  )
    throw new Error("Unexpected continuity source project");
  return value;
}
function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export class ContinuityError extends Error {
  constructor(
    message: string,
    public status = 503,
    public code = "",
  ) {
    super(message);
  }
}

export async function ensureContinuity() {
  if (runtime.continuityInit) return runtime.continuityInit;
  const pending = (async () => {
    await ensureMetadata();
    await cloudhikePool().begin(async (sql) => {
      // Serialize cold starts on different server instances as well as hot reloads.
      await sql.unsafe("SELECT pg_advisory_xact_lock(834272983)");
      const prior = await sql.unsafe(
        "SELECT 1 FROM afyadawa_mirror.applied_migrations WHERE name='0003_continuity'",
      );
      if (!prior.length) {
        await sql.unsafe(migration).simple();
        await sql.unsafe(
          "INSERT INTO afyadawa_mirror.applied_migrations(name) VALUES('0003_continuity')",
        );
      }
    });
  })();
  runtime.continuityInit = pending;
  try {
    await pending;
  } catch (error) {
    delete runtime.continuityInit;
    throw error;
  }
}

async function rpc(name: string, args: Record<string, unknown> = {}, timeout = 12_000) {
  const response = await source.rpc(name, args).abortSignal(AbortSignal.timeout(timeout));
  if (response.error)
    throw Object.assign(new Error(response.error.message), {
      code: response.error.code,
      status: response.status,
    });
  return response.data;
}
function sourceOutage(error: unknown) {
  const e = error as { code?: string; status?: number; name?: string };
  return (
    authServiceUnavailable(error) ||
    /^(?:PGRST00[0-3]|08[0-9A-Z]{3}|53300|57P0[123])$/.test(e?.code ?? "")
  );
}
export async function sourceAvailable() {
  try {
    await rpc("continuity_health", {}, 3000);
    return true;
  } catch (error) {
    if (sourceOutage(error)) return false;
    throw new ContinuityError(
      "Continuity configuration could not be verified. Checkout remains pending.",
    );
  }
}

export function cookieHeader(token: string, request: Request, clear = false) {
  return `${COOKIE}=${clear ? "" : token}; Path=/api/continuity; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : 8 * 3600}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
function cookieToken(request: Request) {
  const value = request.headers
    .get("cookie")
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

async function storedIdentity(userId: string) {
  const rows = await cloudhikePool().unsafe<
    {
      user_id: string;
      email: string;
      envelope: IdentityEnvelope;
      version: string;
      captured_at: Date;
    }[]
  >(`SELECT * FROM ${SCHEMA}.identities WHERE user_id=$1`, [userId]);
  return rows[0];
}
async function mintSession(userId: string) {
  const identity = await storedIdentity(userId);
  if (
    !identity ||
    !identitySnapshotFresh(identity.captured_at.toISOString(), MAX_IDENTITY_AGE, Date.now())
  )
    throw new ContinuityError(
      "This account has not been prepared for outage sign-in.",
      403,
      "42501",
    );
  const opened = openIdentity(identity.envelope, project(), userId, key());
  if (!passwordIdentityAllowed(opened, Date.now()))
    throw new ContinuityError(
      "This account needs Supabase sign-in to complete its security requirements.",
      403,
      "42501",
    );
  const token = randomBytes(32).toString("base64url");
  await cloudhikePool().unsafe(
    `INSERT INTO ${SCHEMA}.sessions(token_hash,user_id,identity_version,expires_at) VALUES($1,$2,$3,clock_timestamp()+interval '8 hours')`,
    [digest(token), userId, identity.version],
  );
  return token;
}
async function cookieUser(request: Request): Promise<SessionUser | null> {
  const token = cookieToken(request);
  if (!token) return null;
  await ensureContinuity();
  const rows = await cloudhikePool().unsafe<
    { user_id: string; email: string; envelope: IdentityEnvelope; captured_at: Date }[]
  >(
    `SELECT i.* FROM ${SCHEMA}.sessions s JOIN ${SCHEMA}.identities i ON i.user_id=s.user_id AND i.version=s.identity_version
     WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()`,
    [digest(token)],
  );
  const row = rows[0];
  if (!row || !identitySnapshotFresh(row.captured_at.toISOString(), MAX_IDENTITY_AGE, Date.now()))
    return null;
  if (
    !passwordIdentityAllowed(openIdentity(row.envelope, project(), row.user_id, key()), Date.now())
  )
    return null;
  return { id: row.user_id, email: row.email };
}
export async function authenticateContinuity(request: Request): Promise<SessionUser> {
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    try {
      const response = await fetch(`${process.env["SUPABASE_URL"]}/auth/v1/user`, {
        headers: {
          apikey:
            process.env["SUPABASE_PUBLISHABLE_KEY"] ||
            process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
            process.env["SUPABASE_ANON_KEY"]!,
          Authorization: authorization,
        },
        signal: AbortSignal.timeout(4000),
      });
      if (response.ok) {
        const value = await response.json();
        return { id: value.id, email: value.email ?? "" };
      }
      if (response.status < 500) {
        const saved = await cookieUser(request);
        if (saved) return saved;
        throw new ContinuityError("Sign in again.", 401, "42501");
      }
    } catch (error) {
      if (error instanceof ContinuityError) throw error;
      if (!sourceOutage(error)) throw error;
    }
  }
  const user = await cookieUser(request);
  if (!user) throw new ContinuityError("Sign in to continue.", 401, "42501");
  return user;
}

async function loginRate(email: string) {
  await cloudhikePool().begin(async (sql) => {
    for (const [bucket, limit] of [
      [`email:${digest(email)}`, 10],
      ["all-logins", 300],
    ] as const) {
      const rows = await sql.unsafe<{ hits: number }[]>(
        `INSERT INTO ${SCHEMA}.rate_limits(key,window_start,hits) VALUES($1,clock_timestamp(),1)
      ON CONFLICT(key) DO UPDATE SET window_start=CASE WHEN ${SCHEMA}.rate_limits.window_start<clock_timestamp()-interval '15 minutes' THEN clock_timestamp() ELSE ${SCHEMA}.rate_limits.window_start END,
      hits=CASE WHEN ${SCHEMA}.rate_limits.window_start<clock_timestamp()-interval '15 minutes' THEN 1 ELSE ${SCHEMA}.rate_limits.hits+1 END RETURNING hits`,
        [bucket],
      );
      if (rows[0]!.hits > limit)
        throw new ContinuityError("Too many sign-in attempts. Try again later.", 429);
    }
  });
}
export async function continuityLogin(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 320 || password.length > 1024 || !normalized || !password)
    throw new ContinuityError("Email and password are required.", 400);
  // Always try the existing provider first. Wrong passwords and MFA/rate-limit
  // denials never enter the standby password verification path.
  const url = process.env["SUPABASE_URL"]!;
  const publicKey =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_ANON_KEY"]!;
  const auth = createClient(url, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20000) }),
    },
  });
  let outage = false;
  try {
    const result = await retryPrimarySignIn(() =>
      auth.auth.signInWithPassword({ email: normalized, password }),
    );
    if (!result.error) {
      // Healthy sign-in must not wait for or create a standby session. Outage preparation
      // is performed by the authenticated bootstrap after the normal session is installed.
      if (continuityConfigured())
        try {
          if (!(await sourceAvailable())) {
            await ensureContinuity();
            return {
              mode: "cloudhike",
              token: await mintSession(result.data.user.id),
              session: result.data.session,
            };
          }
        } catch {
          /* A backup/configuration failure must not reject a valid primary session. */
        }
      return { mode: "supabase", session: result.data.session };
    }
    outage = authServiceUnavailable(result.error);
    if (!outage)
      throw new ContinuityError(
        result.error.message,
        result.error.status === 429 ? 429 : 401,
        "42501",
      );
  } catch (error) {
    if (error instanceof ContinuityError) throw error;
    outage = sourceOutage(error);
    if (!outage) throw error;
  }
  if (!outage || !continuityConfigured())
    throw new ContinuityError("Sign-in provider is temporarily unavailable.");
  await ensureContinuity();
  await loginRate(normalized);
  const loadIdentity = () =>
    cloudhikePool().unsafe<{ user_id: string; envelope: IdentityEnvelope; captured_at: Date }[]>(
      `SELECT * FROM ${SCHEMA}.identities WHERE email=$1`,
      [normalized],
    );
  let row = (await loadIdentity())[0];
  // Auth and the Data API can fail independently. Refresh stale security records
  // from the authoritative service-only export when available; never extend a
  // stale snapshot's timestamp or remove its eligibility restrictions.
  if (!row || !identitySnapshotFresh(row.captured_at.toISOString(), MAX_IDENTITY_AGE, Date.now())) {
    try {
      await seedIdentities(15000);
    } catch {
      /* Keep the last verified copy, which may still be unusable. */
    }
    row = (await loadIdentity())[0];
  }
  const identity = row ? openIdentity(row.envelope, project(), row.user_id, key()) : null;
  // A fixed valid bcrypt verifier equalizes password work for unknown accounts.
  const dummy = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
  const valid = await compare(
    password,
    identity && passwordIdentityAllowed(identity, Date.now()) ? identity.passwordHash : dummy,
  );
  if (
    !row ||
    !identity ||
    !valid ||
    !passwordIdentityAllowed(identity, Date.now()) ||
    !identitySnapshotFresh(row.captured_at.toISOString(), MAX_IDENTITY_AGE, Date.now())
  )
    throw new ContinuityError(
      "The primary sign-in service is temporarily unavailable and backup sign-in could not be verified. Please try again shortly. Your account has not been changed.",
      503,
      "AUTH_PRIMARY_UNAVAILABLE",
    );
  return { mode: "cloudhike", token: await mintSession(row.user_id) };
}

async function seedIdentities(timeoutMs = 8000) {
  const snapshot = (await rpc("cloudhike_continuity_identities", {}, timeoutMs)) as {
    version: number;
    capturedAt: string;
    users: ContinuityIdentity[];
  };
  if (snapshot.version !== 1 || !Array.isArray(snapshot.users))
    throw new Error("Invalid identity snapshot");
  const eligible = snapshot.users.filter((u) => passwordIdentityAllowed(u, Date.now()));
  const encrypted = eligible
    .filter((u) => eligible.filter((other) => other.email === u.email).length === 1)
    .map((u) => ({
      user_id: u.id,
      email: u.email,
      envelope: sealIdentity(u, project(), key()),
      version: identityVersion(u),
      captured_at: snapshot.capturedAt,
    }));
  await cloudhikePool().begin(async (sql) => {
    // Concurrent login/recovery exports must never overwrite a newer security snapshot.
    const locked = await sql.unsafe<{ newer: boolean }[]>(
      `SELECT identities_at IS NOT NULL AND identities_at >= $1::timestamptz AS newer FROM ${SCHEMA}.control WHERE singleton FOR UPDATE`,
      [snapshot.capturedAt],
    );
    if (locked[0]?.newer) return;
    await sql.unsafe(`DELETE FROM ${SCHEMA}.identities WHERE NOT(user_id=ANY($1::uuid[]))`, [
      encrypted.map((u) => u.user_id),
    ]);
    if (encrypted.length)
      await sql.unsafe(
        `INSERT INTO ${SCHEMA}.identities SELECT * FROM jsonb_populate_recordset(NULL::${SCHEMA}.identities,$1::text::jsonb)
    ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,envelope=excluded.envelope,version=excluded.version,captured_at=excluded.captured_at`,
        [JSON.stringify(encrypted)],
      );
    await sql.unsafe(
      `DELETE FROM ${SCHEMA}.sessions s USING ${SCHEMA}.identities i WHERE s.user_id=i.user_id AND s.identity_version<>i.version`,
    );
    await sql.unsafe(`DELETE FROM ${SCHEMA}.sessions WHERE expires_at<clock_timestamp()`);
    await sql.unsafe(
      `DELETE FROM ${SCHEMA}.rate_limits WHERE window_start<clock_timestamp()-interval '24 hours'`,
    );
    await sql.unsafe(`UPDATE ${SCHEMA}.control SET identities_at=$1 WHERE singleton`, [
      snapshot.capturedAt,
    ]);
  });
}

function sourceArgs(op: Operation) {
  return {
    _user: op.user_id,
    _id: op.id,
    _pharmacy: op.pharmacy_id,
    _branch: op.branch_id,
    _payload: op.payload,
    _captured_at: op.captured_at.toISOString(),
  };
}
async function submitSource(sql: Tx, op: Operation) {
  try {
    const receipt = await rpc("continuity_source_sale", sourceArgs(op));
    const rejected = receipt.status === "rejected";
    await sql.unsafe(
      `UPDATE ${SCHEMA}.operations SET state=$2,result=$3::text::jsonb,settled_at=clock_timestamp() WHERE id=$1`,
      [op.id, rejected ? "rejected" : "confirmed", JSON.stringify(receipt)],
    );
    return receipt;
  } catch (error) {
    // Only a source-persisted rejection is definitive. A transport or raw SQL
    // error cannot prove that an earlier attempt with this UUID did not commit.
    throw new ContinuityError(
      "Supabase confirmation is pending. This sale will be retried with the same ID; it will not be repeated on CloudHike.",
    );
  }
}

export async function routeContinuitySale(user: SessionUser, raw: unknown) {
  if (!continuityConfigured()) throw new ContinuityError("Continuity checkout is not configured.");
  const input = continuitySaleInput.parse(raw);
  await ensureContinuity();
  if (input.actorId !== user.id)
    throw new ContinuityError("Sign back into the account that recorded this sale.", 403, "42501");
  const available = await sourceAvailable();
  // Persist routing BEFORE attempting either provider. Even a lost HTTP response
  // cannot change the assigned backend on a later retry.
  await cloudhikePool().unsafe(
    `INSERT INTO ${SCHEMA}.operations(id,user_id,pharmacy_id,branch_id,payload,captured_at,backend)
   VALUES($1,$2,$3,$4,$5::text::jsonb,$6,$7) ON CONFLICT DO NOTHING`,
    [
      input.id,
      user.id,
      input.pharmacyId,
      input.branchId,
      JSON.stringify(input.payload),
      input.capturedAt,
      newOperationBackend(input.id, available),
    ],
  );
  return cloudhikePool().begin(async (sql) => {
    const rows = await sql.unsafe<Operation[]>(
      `SELECT * FROM ${SCHEMA}.operations WHERE id=$1 FOR UPDATE`,
      [input.id],
    );
    const op = rows[0]!;
    const matching = await sql.unsafe(
      `SELECT 1 FROM ${SCHEMA}.operations WHERE id=$1 AND user_id=$2 AND pharmacy_id=$3 AND branch_id=$4 AND payload=$5::text::jsonb AND captured_at=$6`,
      [
        input.id,
        user.id,
        input.pharmacyId,
        input.branchId,
        JSON.stringify(input.payload),
        input.capturedAt,
      ],
    );
    if (!matching.length)
      throw new ContinuityError("Sale identity or request mismatch.", 409, "42501");
    if (op.state !== "pending") return op.result;
    if (op.backend === "supabase") return submitSource(sql, op);
    try {
      const result = await sql.savepoint(
        async (inner) =>
          (
            await inner.unsafe<{ receipt: Record<string, unknown> }[]>(
              `SELECT ${SCHEMA}.commit_reserved_sale($1,$2) AS receipt`,
              [op.id, user.id],
            )
          )[0]!.receipt,
      );
      return result;
    } catch (error) {
      const err = error as { code?: string; message: string };
      if (err.code === "PST04") throw new ContinuityError(err.message);
      if (!err.code) throw error;
      const receipt = {
        status: "rejected",
        code: err.code,
        message: err.message,
        synced_at: new Date().toISOString(),
      };
      await sql.unsafe(
        `UPDATE ${SCHEMA}.operations SET state='rejected',result=$2::text::jsonb WHERE id=$1`,
        [op.id, JSON.stringify(receipt)],
      );
      return receipt;
    }
  });
}

async function reconcileOperations() {
  const pending = await cloudhikePool().unsafe<Operation[]>(
    `SELECT * FROM ${SCHEMA}.operations WHERE (backend='cloudhike' AND state='confirmed' AND settled_at IS NULL) OR (backend='supabase' AND state='pending') ORDER BY created_at LIMIT 500`,
  );
  for (const op of pending) {
    if (op.backend === "supabase") {
      await cloudhikePool().begin(async (sql) => {
        const locked = await sql.unsafe<Operation[]>(
          `SELECT * FROM ${SCHEMA}.operations WHERE id=$1 AND state='pending' FOR UPDATE`,
          [op.id],
        );
        if (locked[0]) await submitSource(sql, locked[0]);
      });
    } else {
      const receipt = await rpc("continuity_settle", {
        ...sourceArgs(op),
        _certificate: op.certificate_id,
        _allocations: op.allocations,
      });
      if (receipt.status === "rejected")
        throw new Error("Committed outage sale was not reconciled");
      await cloudhikePool().unsafe(
        `UPDATE ${SCHEMA}.operations SET settled_at=clock_timestamp(),result=result||'{"reconciled":true}'::jsonb WHERE id=$1`,
        [op.id],
      );
    }
  }
}

/** Freeze committed local allocations before freeing their source reservations. */
async function releaseStock(lease: string, verified?: Pick<Reservation, "id" | "quantity">[]) {
  await cloudhikePool().begin(async (sql) => {
    const lock = await sql.unsafe(
      `SELECT singleton FROM ${SCHEMA}.control WHERE singleton AND lease=$1 AND lease_until>clock_timestamp() FOR UPDATE`,
      [lease],
    );
    if (!lock.length) throw new ContinuityError("Recovery lease expired; retry safely.");
    await sql.unsafe(`UPDATE ${SCHEMA}.control SET pool_ready=false WHERE singleton`);
    const outstanding = await sql.unsafe(
      `SELECT 1 FROM ${SCHEMA}.operations WHERE backend='cloudhike' AND state='confirmed' AND settled_at IS NULL LIMIT 1`,
    );
    if (outstanding.length) throw new ContinuityError("Outage sales are still being reconciled.");
    const stock = await sql.unsafe<{ id: string; quantity: number }[]>(
      `SELECT id,remaining AS quantity FROM ${SCHEMA}.stock WHERE remaining>0 ORDER BY id FOR UPDATE`,
    );
    const certs = await sql.unsafe<{ id: string }[]>(
      `SELECT id FROM ${SCHEMA}.certificates WHERE NOT closed ORDER BY id FOR UPDATE`,
    );
    const lines = verified ? verified.map((r) => ({ id: r.id, quantity: r.quantity })) : stock;
    if (lines.length || certs.length)
      await sql.unsafe(
        `INSERT INTO ${SCHEMA}.releases(id,lines,certificates) VALUES($1,$2::text::jsonb,$3::uuid[])`,
        [randomUUID(), JSON.stringify(lines), certs.map((c) => c.id)],
      );
    await sql.unsafe(`UPDATE ${SCHEMA}.stock SET remaining=0 WHERE id=ANY($1::uuid[])`, [
      lines.map((r) => r.id),
    ]);
    await sql.unsafe(`UPDATE ${SCHEMA}.certificates SET closed=true WHERE NOT closed`);
  });
  await flushReleases();
}
async function flushReleases() {
  const releases = await cloudhikePool().unsafe<
    { id: string; lines: unknown; certificates: string[] }[]
  >(`SELECT * FROM ${SCHEMA}.releases WHERE NOT completed ORDER BY id`);
  for (const release of releases) {
    await rpc("continuity_release", {
      _id: release.id,
      _lines: release.lines,
      _certificates: release.certificates,
    });
    await cloudhikePool().unsafe(`DELETE FROM ${SCHEMA}.releases WHERE id=$1`, [release.id]);
  }
}

async function installPool(
  snapshot: {
    enabled: boolean;
    reservations: Reservation[];
    certificates: Certificate[];
  },
  lease: string,
) {
  if (!snapshot.enabled) return;
  await cloudhikePool().begin(async (sql) => {
    const lock = await sql.unsafe(
      `SELECT singleton FROM ${SCHEMA}.control WHERE singleton AND lease=$1 AND lease_until>clock_timestamp() FOR UPDATE`,
      [lease],
    );
    if (!lock.length) throw new ContinuityError("Recovery lease expired; retry safely.");
    await sql.unsafe(`DELETE FROM ${SCHEMA}.stock WHERE remaining=0`);
    await sql.unsafe(
      `DELETE FROM ${SCHEMA}.certificates c WHERE closed AND NOT EXISTS(SELECT 1 FROM ${SCHEMA}.operations o WHERE o.certificate_id=c.id)`,
    );
    if (snapshot.reservations.length)
      await sql.unsafe(
        `INSERT INTO ${SCHEMA}.stock SELECT * FROM jsonb_populate_recordset(NULL::${SCHEMA}.stock,$1::text::jsonb) ON CONFLICT(id) DO NOTHING`,
        [
          JSON.stringify(
            snapshot.reservations.map(({ quantity, ...r }) => ({ ...r, remaining: quantity })),
          ),
        ],
      );
    if (snapshot.certificates.length)
      await sql.unsafe(
        `INSERT INTO ${SCHEMA}.certificates SELECT * FROM jsonb_populate_recordset(NULL::${SCHEMA}.certificates,$1::text::jsonb) ON CONFLICT(id) DO NOTHING`,
        [JSON.stringify(snapshot.certificates)],
      );
    await sql.unsafe(
      `UPDATE ${SCHEMA}.control SET enabled=true,pool_ready=true,last_recovery_at=clock_timestamp(),last_source_ok=clock_timestamp() WHERE singleton`,
    );
  });
}

export async function recoverContinuity(
  options: { pauseUser?: string; pauseBranch?: string } = {},
) {
  if (!continuityConfigured()) return { enabled: false };
  await ensureContinuity();
  if (!(await sourceAvailable())) return { enabled: true, backend: "cloudhike" };
  if (options.pauseUser && options.pauseBranch)
    await rpc("continuity_pause_user", {
      _user: options.pauseUser,
      _branch: options.pauseBranch,
      _paused: true,
    });
  const lease = randomUUID();
  const acquired = await cloudhikePool().unsafe(
    `UPDATE ${SCHEMA}.control SET lease=$1,lease_until=clock_timestamp()+interval '10 minutes' WHERE singleton AND (lease_until IS NULL OR lease_until<clock_timestamp()) RETURNING singleton`,
    [lease],
  );
  if (!acquired.length) throw new ContinuityError("Recovery is already running. Retry shortly.");
  let canThaw = false;
  try {
    canThaw = await cloudhikePool().begin(async (sql) => {
      const rows = await sql.unsafe<{ pool_ready: boolean }[]>(
        `SELECT pool_ready FROM ${SCHEMA}.control WHERE singleton AND lease=$1 AND lease_until>clock_timestamp() FOR UPDATE`,
        [lease],
      );
      if (!rows[0]) throw new ContinuityError("Recovery lease expired.");
      await sql.unsafe(`UPDATE ${SCHEMA}.control SET pool_ready=false WHERE singleton`);
      return rows[0].pool_ready;
    });
    await reconcileOperations();
    const outstanding = await cloudhikePool().unsafe(
      `SELECT 1 FROM ${SCHEMA}.operations WHERE backend='cloudhike' AND state='confirmed' AND settled_at IS NULL LIMIT 1`,
    );
    if (outstanding.length)
      throw new ContinuityError(
        "More outage sales are waiting for reconciliation. The next run will continue.",
      );
    canThaw = false;
    await flushReleases();
    await cloudhikePool().unsafe(`UPDATE ${SCHEMA}.certificates SET closed=true WHERE NOT closed`);
    await rpc("continuity_close_certificates");
    await seedIdentities();
    const known = await cloudhikePool().unsafe<{ id: string }[]>(
      `SELECT id FROM ${SCHEMA}.stock WHERE remaining>0`,
    );
    let snapshot = await rpc(
      "continuity_prepare_delta",
      { _known: known.map((r) => r.id) },
      30_000,
    );
    if (snapshot.rotate) {
      await releaseStock(lease, snapshot.release);
      const remaining = await cloudhikePool().unsafe<{ id: string }[]>(
        `SELECT id FROM ${SCHEMA}.stock WHERE remaining>0`,
      );
      snapshot = await rpc(
        "continuity_prepare_delta",
        { _known: remaining.map((r) => r.id) },
        30_000,
      );
      if (snapshot.rotate)
        throw new ContinuityError(
          "Inventory changed during preparation. The next automatic run will retry.",
        );
    }
    await installPool(snapshot, lease);
    return { enabled: true, backend: "supabase", recovered: true };
  } catch (error) {
    if (canThaw)
      await cloudhikePool().unsafe(
        `UPDATE ${SCHEMA}.control SET pool_ready=true WHERE singleton AND lease=$1 AND lease_until>clock_timestamp() AND NOT EXISTS(SELECT 1 FROM ${SCHEMA}.releases WHERE NOT completed)`,
        [lease],
      );
    throw error;
  } finally {
    await cloudhikePool().unsafe(
      `UPDATE ${SCHEMA}.control SET lease=NULL,lease_until=NULL WHERE singleton AND lease=$1`,
      [lease],
    );
  }
}

export async function bootstrapContinuity(user: SessionUser, branch?: string, activate = false) {
  if (!continuityConfigured()) return { enabled: false };
  await ensureContinuity();
  if (activate && branch && (await sourceAvailable()))
    await rpc("continuity_pause_user", { _user: user.id, _branch: branch, _paused: false });
  const current = await cloudhikePool().unsafe<{ last_recovery_at: Date | null }[]>(
    `SELECT last_recovery_at FROM ${SCHEMA}.control WHERE singleton`,
  );
  const certificates = await cloudhikePool().unsafe(
    `SELECT 1 FROM ${SCHEMA}.certificates WHERE user_id=$1 AND ($2::uuid IS NULL OR branch_id=$2) AND NOT closed AND valid_until>clock_timestamp() LIMIT 1`,
    [user.id, branch ?? null],
  );
  if (
    !certificates.length ||
    !current[0]?.last_recovery_at ||
    Date.now() - current[0].last_recovery_at.getTime() > 60_000
  )
    await recoverContinuity();
  return { enabled: true, token: await mintSession(user.id) };
}

export async function continuityCatalogue(
  user: SessionUser,
  branchId?: string,
): Promise<ContinuityCatalogue> {
  await ensureContinuity();
  const available = await sourceAvailable();
  const certs = await cloudhikePool().unsafe<Certificate[]>(
    `SELECT DISTINCT ON(branch_id) * FROM ${SCHEMA}.certificates WHERE user_id=$1 AND NOT closed AND valid_until>clock_timestamp() ORDER BY branch_id,issued_at DESC`,
    [user.id],
  );
  const live = available
    ? ((await rpc("continuity_source_context", { _user: user.id })) as {
        isAdministrator: boolean;
        branches: ContinuityCatalogue["branches"];
      })
    : null;
  const branches =
    live?.branches ??
    certs.map((c) => ({
      id: c.branch_id,
      pharmacyId: c.pharmacy_id,
      business: c.business,
      name: c.branch,
      canDiscount: c.can_discount,
    }));
  const chosen = branchId ? branches.find((b) => b.id === branchId) : branches[0];
  let products: ContinuityCatalogue["products"] = [];
  if (chosen) {
    if (available) {
      const all = await rpc("continuity_source_catalogue", {
        _user: user.id,
        _pharmacy: chosen.pharmacyId,
        _branch: chosen.id,
      });
      products = all;
    } else {
      const rows = await cloudhikePool().unsafe<
        { id: string; name: string; price: string; quantity: string }[]
      >(
        `SELECT product_id AS id,product_name AS name,unit_price::text AS price,sum(remaining)::text AS quantity FROM ${SCHEMA}.stock
      WHERE branch_id=$1 AND remaining>0 AND expiry_date>=(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date GROUP BY product_id,product_name,unit_price ORDER BY product_name,unit_price`,
        [chosen.id],
      );
      // Mixed historical prices cannot be combined into one product line.
      products = rows
        .filter((r, idx) => rows.findIndex((x) => x.id === r.id) === idx)
        .map((r) => ({ ...r, price: Number(r.price), quantity: Number(r.quantity) }));
    }
  }
  const counts = await cloudhikePool().unsafe<{ n: number }[]>(
    `SELECT count(*)::int n FROM ${SCHEMA}.operations WHERE user_id=$1 AND backend='cloudhike' AND state='confirmed' AND settled_at IS NULL`,
    [user.id],
  );
  return {
    backend: available ? "supabase" : "cloudhike",
    isAdministrator: live?.isAdministrator === true,
    user,
    branches,
    products,
    pendingRecovery: counts[0]!.n,
  };
}

export async function logoutContinuity(request: Request, global = false) {
  const token = cookieToken(request);
  if (token && continuityConfigured()) {
    await ensureContinuity();
    await cloudhikePool().unsafe(
      global
        ? `DELETE FROM ${SCHEMA}.sessions WHERE user_id=(SELECT user_id FROM ${SCHEMA}.sessions WHERE token_hash=$1)`
        : `DELETE FROM ${SCHEMA}.sessions WHERE token_hash=$1`,
      [digest(token)],
    );
  }
}

export async function continuityReadiness() {
  if (!continuityConfigured()) return { enabled: false, ready: false };
  await ensureContinuity();
  const rows = await cloudhikePool()
    .unsafe(`SELECT c.enabled,c.pool_ready,c.identities_at,c.last_recovery_at,
  (SELECT count(*)::int FROM ${SCHEMA}.identities) identities,
  (SELECT count(*)::int FROM ${SCHEMA}.certificates WHERE NOT closed AND valid_until>clock_timestamp()) certificates,
  (SELECT coalesce(sum(remaining),0)::text FROM ${SCHEMA}.stock WHERE expiry_date>=(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date) reserved_units,
  (SELECT count(*)::int FROM ${SCHEMA}.operations WHERE backend='cloudhike' AND state='confirmed' AND settled_at IS NULL) awaiting_reconciliation,
  (SELECT count(*)::int FROM ${SCHEMA}.operations WHERE backend='supabase' AND state='pending') awaiting_source_confirmation
  FROM ${SCHEMA}.control c WHERE singleton`);
  const row = rows[0];
  return { ...row, ready: !!row?.["enabled"] && !!row?.["pool_ready"], identityMaxAgeHours: 4 };
}

export async function closeContinuityShift(user: SessionUser, shiftId?: string) {
  if (!continuityConfigured()) return { enabled: false };
  const context = (await rpc("continuity_close_context", {
    _actor: user.id,
    _shift: shiftId ?? null,
  })) as { userId: string; branchId: string | null } | null;
  return recoverContinuity(
    context?.branchId ? { pauseUser: context.userId, pauseBranch: context.branchId } : {},
  );
}

export async function continuityStatus() {
  if (!continuityConfigured()) return { enabled: false, backend: "supabase" };
  const available = await sourceAvailable();
  let authAvailable = false;
  try {
    authAvailable = (
      await fetch(`${process.env["SUPABASE_URL"]}/auth/v1/health`, {
        headers: {
          apikey:
            process.env["SUPABASE_PUBLISHABLE_KEY"] ||
            process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]!,
        },
        signal: AbortSignal.timeout(3000),
      })
    ).ok;
  } catch {
    /* The standby cookie remains independent of Auth availability. */
  }
  return {
    enabled: true,
    backend: available ? "supabase" : "cloudhike",
    requiresContinuityUI: !available || !authAvailable,
  };
}
