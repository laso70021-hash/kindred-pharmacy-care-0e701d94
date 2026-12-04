// Explicit opt-in integration suite. Real SQL runs only in a private scratch
// schema; Supabase transport is simulated and no production sale is created.
// node --env-file=.env.local node_modules/vitest/vitest.mjs run src/test/continuity.integration.test.ts
// with CONTINUITY_INTEGRATION_TEST=1.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { hash } from "bcryptjs";

const mock = vi.hoisted(() => ({
  pool: null as unknown,
  down: true,
  invalidPassword: false,
  authDown: true,
  primaryUser: { id: "", email: "" },
  loseSourceAck: false,
  loseSettlementAck: false,
  sourceAccepted: new Map<string, unknown>(),
  settled: new Set<string>(),
  identity: null as unknown,
  prepared: { enabled: true, reservations: [] as unknown[], certificates: [] as unknown[] },
}));
vi.mock("@/lib/cloudhike-mirror.server", () => ({
  cloudhikePool: () => mock.pool,
  ensureMetadata: async () => {},
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: (name: string, args: Record<string, unknown>) => ({
      abortSignal: async () => {
        if (mock.down)
          return {
            data: null,
            error: { code: "PGRST002", message: "Fixture provider unavailable" },
            status: 503,
          };
        if (name === "continuity_health")
          return { data: new Date().toISOString(), error: null, status: 200 };
        if (name === "continuity_source_sale") {
          const id = String(args["_id"]);
          if (!mock.sourceAccepted.has(id))
            mock.sourceAccepted.set(id, {
              id: randomUUID(),
              synced_at: new Date().toISOString(),
              backend: "supabase",
            });
          if (mock.loseSourceAck) {
            mock.loseSourceAck = false;
            throw new TypeError("Fixture response lost after source commit");
          }
          return { data: mock.sourceAccepted.get(id), error: null, status: 200 };
        }
        if (name === "continuity_settle") {
          const id = String(args["_id"]);
          mock.settled.add(id);
          if (mock.loseSettlementAck) {
            mock.loseSettlementAck = false;
            throw new TypeError("Fixture settlement acknowledgement lost");
          }
          return { data: { id, synced_at: new Date().toISOString() }, error: null, status: 200 };
        }
        if (name === "continuity_release") return { data: null, error: null, status: 200 };
        if (name === "continuity_close_certificates")
          return { data: null, error: null, status: 200 };
        if (name === "cloudhike_continuity_identities")
          return {
            data: { version: 1, capturedAt: new Date().toISOString(), users: [mock.identity] },
            error: null,
            status: 200,
          };
        if (name === "continuity_prepare_delta")
          return {
            data: {
              ...mock.prepared,
              rotate: false,
              reservations: mock.prepared.reservations.filter(
                (row) => !((args["_known"] ?? []) as string[]).includes((row as { id: string }).id),
              ),
              certificates: mock.prepared.certificates.map((row) => ({
                ...(row as object),
                id: randomUUID(),
              })),
            },
            error: null,
            status: 200,
          };
        throw new Error("Unexpected fixture RPC");
      },
    }),
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: async () =>
        mock.invalidPassword
          ? {
              data: null,
              error: { status: 400, name: "AuthApiError", message: "Invalid login credentials" },
            }
          : !mock.authDown
            ? {
                data: {
                  user: mock.primaryUser,
                  session: { access_token: "fixture-access", refresh_token: "fixture-refresh" },
                },
                error: null,
              }
            : {
                data: null,
                error: {
                  status: 503,
                  name: "AuthRetryableFetchError",
                  message: "Fixture auth unavailable",
                },
              },
    },
  }),
}));

import {
  authenticateContinuity,
  continuityLogin,
  logoutContinuity,
  recoverContinuity,
  routeContinuitySale,
} from "@/lib/continuity.server";
import {
  identityVersion,
  sealIdentity,
  type ContinuityIdentity,
} from "@/lib/continuity-identity.server";
import { continuityOperationId, type ContinuitySaleInput } from "@/lib/continuity";

const enabled = process.env["CONTINUITY_INTEGRATION_TEST"] === "1";
if (enabled) vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
const schema = `afyadawa_continuity_test_${randomBytes(6).toString("hex")}`;
const user = { id: randomUUID(), email: "isolated-fixture@example.test" },
  pharmacy = randomUUID(),
  branch = randomUUID(),
  product = randomUUID();
const secret = "a1".repeat(32),
  project = "jegvtxmdxdpedqfptwiv",
  password = "isolated-fixture-password";
let db: ReturnType<typeof postgres>;
let identity: ContinuityIdentity;
function rewrite(sql: ReturnType<typeof postgres>) {
  return new Proxy(sql, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "unsafe")
        return (query: string, ...args: unknown[]) =>
          Reflect.apply(value, target, [
            query
              .replaceAll("afyadawa_mirror.applied_migrations", `${schema}.applied_migrations`)
              .replaceAll("afyadawa_continuity.", `${schema}.`),
            ...args,
          ]);
      if (prop === "begin" || prop === "savepoint")
        return (callback: (tx: ReturnType<typeof postgres>) => Promise<unknown>) =>
          Reflect.apply(value, target, [
            (tx: ReturnType<typeof postgres>) => callback(rewrite(tx)),
          ]);
      return value;
    },
  });
}
const sale = (): ContinuitySaleInput => ({
  id: continuityOperationId(),
  actorId: user.id,
  pharmacyId: pharmacy,
  branchId: branch,
  capturedAt: new Date().toISOString(),
  payload: {
    items: [{ product_id: product, name: "Isolated fixture", quantity: 1, unit_price: 100 }],
    method: "cash",
    discount: 0,
    reference: "",
  },
});

describe.skipIf(!enabled)("continuity service with isolated CloudHike SQL", () => {
  beforeAll(async () => {
    if (!/^afyadawa_continuity_test_[a-f0-9]{12}$/.test(schema))
      throw new Error("Unsafe scratch schema");
    db = postgres(process.env["CLOUDHIKE_DATABASE_URL"]!, {
      max: 2,
      prepare: false,
      connect_timeout: 15,
      onnotice: () => {},
    });
    const sql = await readFile("supabase/migrations/cloudhike/0003_continuity.sql", "utf8");
    await db.unsafe(sql.replaceAll("afyadawa_continuity", schema)).simple();
    await db
      .unsafe(
        `CREATE TABLE ${schema}.applied_migrations(name text PRIMARY KEY); INSERT INTO ${schema}.applied_migrations VALUES('0003_continuity')`,
      )
      .simple();
    mock.pool = rewrite(db);
    vi.stubEnv("CLOUDHIKE_CONTINUITY_ENABLED", "1");
    vi.stubEnv("CLOUDHIKE_IDENTITY_KEY", secret);
    vi.stubEnv("SUPABASE_PROJECT_ID", project);
    vi.stubEnv("SUPABASE_URL", `https://${project}.supabase.co`);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture-key");
    identity = {
      id: user.id,
      email: user.email,
      passwordHash: await hash(password, 4),
      confirmed: true,
      bannedUntil: null,
      deleted: false,
      anonymous: false,
      sso: false,
      mfa: false,
      passwordRequired: false,
      updatedAt: new Date().toISOString(),
    };
    mock.identity = identity;
    mock.primaryUser = user;
    await db.unsafe(
      `INSERT INTO ${schema}.identities VALUES($1,$2,$3::text::jsonb,$4,clock_timestamp())`,
      [
        user.id,
        user.email,
        JSON.stringify(sealIdentity(identity, project, secret)),
        identityVersion(identity),
      ],
    );
  }, 30_000);
  beforeEach(async () => {
    mock.identity = identity;
    mock.down = true;
    mock.authDown = true;
    mock.invalidPassword = false;
    mock.loseSourceAck = false;
    mock.loseSettlementAck = false;
    mock.sourceAccepted.clear();
    mock.settled.clear();
    await db
      .unsafe(
        `DELETE FROM ${schema}.operations;DELETE FROM ${schema}.stock;DELETE FROM ${schema}.certificates;DELETE FROM ${schema}.sessions;DELETE FROM ${schema}.rate_limits;DELETE FROM ${schema}.releases;
   UPDATE ${schema}.control SET enabled=true,pool_ready=true,lease=NULL,lease_until=NULL;
   UPDATE ${schema}.identities SET captured_at=clock_timestamp()`,
      )
      .simple();
    await db.unsafe(
      `INSERT INTO ${schema}.identities VALUES($1,$2,$3::text::jsonb,$4,clock_timestamp()) ON CONFLICT(user_id) DO UPDATE SET captured_at=excluded.captured_at,envelope=excluded.envelope,version=excluded.version`,
      [
        user.id,
        user.email,
        JSON.stringify(sealIdentity(identity, project, secret)),
        identityVersion(identity),
      ],
    );
    mock.prepared = {
      enabled: true,
      reservations: [
        {
          id: randomUUID(),
          batch_id: randomUUID(),
          pharmacy_id: pharmacy,
          branch_id: branch,
          product_id: product,
          quantity: 2,
          unit_price: "100.0000",
          unit_cost: "50.0000",
          product_name: "Isolated refreshed stock",
          expiry_date: "2099-01-01",
          created_at: new Date().toISOString(),
        },
      ],
      certificates: [
        {
          id: randomUUID(),
          user_id: user.id,
          pharmacy_id: pharmacy,
          branch_id: branch,
          shift_id: null,
          issued_at: new Date(Date.now() - 60000).toISOString(),
          valid_until: new Date(Date.now() + 3600000).toISOString(),
          can_discount: true,
          business: "Isolated business",
          branch: "Isolated branch",
          branch_code: "FIX",
          closed: false,
        },
      ],
    };
    await db.unsafe(
      `INSERT INTO ${schema}.certificates VALUES($1,$2,$3,$4,NULL,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',true,'Isolated business','Isolated branch','FIX',false)`,
      [randomUUID(), user.id, pharmacy, branch],
    );
    await db.unsafe(
      `INSERT INTO ${schema}.stock VALUES($1,$2,$3,$4,$5,5,100,50,'Isolated fixture','2099-01-01',clock_timestamp())`,
      [randomUUID(), randomUUID(), pharmacy, branch, product],
    );
  });
  afterAll(async () => {
    if (db) {
      await db.unsafe(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).simple();
      expect(
        (await db.unsafe("SELECT 1 FROM pg_namespace WHERE nspname=$1", [schema])).length,
      ).toBe(0);
      await db.end();
    }
    vi.unstubAllEnvs();
  }, 20_000);
  it("allows verified password sign-in during an Auth outage and revokes its own session on logout", async () => {
    const result = await continuityLogin(user.email, password);
    expect(result.mode).toBe("cloudhike");
    const request = new Request("https://example.test/api/continuity", {
      headers: { cookie: `afyadawa_continuity=${result.token}` },
    });
    expect(await authenticateContinuity(request)).toEqual(user);
    await logoutContinuity(request);
    await expect(authenticateContinuity(request)).rejects.toMatchObject({ status: 401 });
  });
  it("never bypasses a primary password rejection with a standby verifier", async () => {
    mock.invalidPassword = true;
    await expect(continuityLogin(user.email, password)).rejects.toMatchObject({ status: 401 });
    expect((await db.unsafe(`SELECT count(*)::int n FROM ${schema}.sessions`))[0]?.["n"]).toBe(0);
  });
  it("enters outage POS when Auth works but the Supabase Data API is down", async () => {
    mock.authDown = false;
    mock.down = true;
    const login = await continuityLogin(user.email, password);
    expect(login.mode).toBe("cloudhike");
    expect(login.token).toBeTruthy();
    expect(login.session?.access_token).toBe("fixture-access");
  });
  it("keeps healthy sign-in on Supabase", async () => {
    mock.authDown = false;
    mock.down = false;
    const login = await continuityLogin(user.email, password);
    expect(login.mode).toBe("supabase");
    expect(login.session?.access_token).toBe("fixture-access");
    expect((await db.unsafe(`SELECT count(*)::int n FROM ${schema}.sessions`))[0]?.["n"]).toBe(0);
  });
  it("refreshes a stale backup from authoritative data when only Auth is unavailable", async () => {
    mock.down = false;
    await db.unsafe(
      `UPDATE ${schema}.identities SET captured_at=clock_timestamp()-interval '5 hours'`,
    );
    const result = await continuityLogin(user.email, password);
    expect(result.mode).toBe("cloudhike");
    expect(result.token).toBeTruthy();
    expect(
      (
        await db.unsafe(
          `SELECT captured_at>clock_timestamp()-interval '1 minute' fresh FROM ${schema}.identities WHERE user_id=$1`,
          [user.id],
        )
      )[0]?.["fresh"],
    ).toBe(true);
  });
  it("does not restore backup access when the authoritative account requires MFA", async () => {
    mock.down = false;
    mock.identity = { ...identity, mfa: true };
    await db.unsafe(
      `UPDATE ${schema}.identities SET captured_at=clock_timestamp()-interval '5 hours'`,
    );
    await expect(continuityLogin(user.email, password)).rejects.toMatchObject({
      status: 503,
      code: "AUTH_PRIMARY_UNAVAILABLE",
    });
    expect((await db.unsafe(`SELECT count(*)::int n FROM ${schema}.sessions`))[0]?.["n"]).toBe(0);
  });
  it("rejects wrong passwords and stale standby identities", async () => {
    await expect(continuityLogin(user.email, "wrong-password")).rejects.toMatchObject({
      status: 503,
    });
    await db.unsafe(
      `UPDATE ${schema}.identities SET captured_at=clock_timestamp()-interval '5 hours'`,
    );
    await expect(continuityLogin(user.email, password)).rejects.toMatchObject({ status: 503 });
  });
  it("commits one outage sale and returns its original receipt on a lost-response retry", async () => {
    const input = sale();
    const first = await routeContinuitySale(user, input);
    const retry = await routeContinuitySale(user, input);
    expect(retry).toEqual(first);
    expect((await db.unsafe(`SELECT sum(remaining)::int n FROM ${schema}.stock`))[0]?.["n"]).toBe(
      4,
    );
    await expect(routeContinuitySale({ ...user, id: randomUUID() }, input)).rejects.toMatchObject({
      status: 403,
    });
  });
  it("never repeats an uncertain Supabase sale on CloudHike, then resolves it automatically", async () => {
    const input = sale();
    mock.down = false;
    mock.loseSourceAck = true;
    await expect(routeContinuitySale(user, input)).rejects.toMatchObject({ status: 503 });
    mock.down = true;
    await expect(routeContinuitySale(user, input)).rejects.toMatchObject({ status: 503 });
    expect((await db.unsafe(`SELECT sum(remaining)::int n FROM ${schema}.stock`))[0]?.["n"]).toBe(
      5,
    );
    expect(
      (await db.unsafe(`SELECT backend FROM ${schema}.operations WHERE id=$1`, [input.id]))[0]?.[
        "backend"
      ],
    ).toBe("supabase");
    mock.down = false;
    const receipt = await routeContinuitySale(user, input);
    expect(receipt?.["backend"]).toBe("supabase");
    expect(mock.sourceAccepted.size).toBe(1);
  });
  it("keeps pre-gateway UUIDs assigned to Supabase even during an outage", async () => {
    const input = { ...sale(), id: randomUUID() };
    await expect(routeContinuitySale(user, input)).rejects.toMatchObject({ status: 503 });
    expect(
      (await db.unsafe(`SELECT backend FROM ${schema}.operations WHERE id=$1`, [input.id]))[0]?.[
        "backend"
      ],
    ).toBe("supabase");
  });
  it("reconciles an outage sale once after a lost settlement acknowledgement", async () => {
    const input = sale();
    await routeContinuitySale(user, input);
    mock.down = false;
    mock.loseSettlementAck = true;
    await expect(recoverContinuity()).rejects.toThrow();
    await recoverContinuity();
    expect(mock.settled.size).toBe(1);
    expect((await db.unsafe(`SELECT sum(remaining)::int n FROM ${schema}.stock`))[0]?.["n"]).toBe(
      6,
    );
    expect(
      (
        await db.unsafe(
          `SELECT settled_at IS NOT NULL AS done,result->>'reconciled' reconciled FROM ${schema}.operations WHERE id=$1`,
          [input.id],
        )
      )[0],
    ).toMatchObject({ done: true, reconciled: "true" });
  });
  it("revokes standby sessions when the primary account enables MFA", async () => {
    const login = await continuityLogin(user.email, password);
    mock.down = false;
    mock.identity = { ...identity, mfa: true };
    await recoverContinuity();
    const request = new Request("https://example.test/api/continuity", {
      headers: { cookie: `afyadawa_continuity=${login.token}` },
    });
    await expect(authenticateContinuity(request)).rejects.toMatchObject({ status: 401 });
  });
});
