import postgres from "postgres";
import { readFile, writeFile, rename } from "node:fs/promises";
import { parseEnv } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";
import { digest, reconcileRows, stable } from "./production-reconciliation.mjs";
import { openIdentity, identityVersion } from "../src/lib/continuity-identity.server.ts";

const q = (v) => '"' + v.replaceAll('"', '""') + '"';
const native = JSON.parse(await readFile("tmp/production-schema-manifest.json.local", "utf8"));
const removed = JSON.parse(await readFile("tmp/order-DC20F-removal-apply.json.local", "utf8"));
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
if (![service.DIRECT_URL, service.DATABASE_URL].includes(process.env.CLOUDHIKE_DIRECT_URL))
  throw Error("Verified CloudHike production target required");
if (process.env.CLOUDHIKE_DIRECT_URL === process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL)
  throw Error("Distinct environments required");
const prod = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false, onnotice() {} });
const dev = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 1,
  prepare: false,
  onnotice() {},
});
const keyFor = (t) =>
  native.constraints
    .find((c) => c.table_oid === t.oid && c.type === "p")
    ?.definition.match(/^PRIMARY KEY \((.*)\)$/)?.[1]
    .split(",")
    .map((x) => x.trim().replaceAll('"', "")) ?? [];
async function allRows(tx, tables) {
  const parts = tables.map(
    (t) =>
      `SELECT '${t.schema}.${t.name}'::text name,coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)::text rows FROM ${q(t.schema)}.${q(t.name)} t`,
  );
  const result = await tx.unsafe(parts.join(" UNION ALL "));
  return Object.fromEntries(result.map((r) => [r.name, JSON.parse(r.rows)]));
}
try {
  let source,
    operational,
    sourceUsers,
    mirrorFiles,
    mirrorStorage,
    identities,
    control,
    fencedAt,
    snapshotAt;
  await prod.begin("isolation level repeatable read", async (pt) => {
    const mirrorTables =
      await pt`select source_schema,name,primary_keys from afyadawa_mirror.tables where source_schema='public' order by name`;
    // Table locks fence the CloudHike snapshot during capture. No replica row is
    // modified; a changing/incomplete upstream capture makes this plan refuse.
    await pt.unsafe(
      "LOCK TABLE " +
        mirrorTables.map((t) => "supabase_mirror." + q(t.name)).join(",") +
        ",supabase_mirror_auth.users,afyadawa_mirror.control IN SHARE MODE",
    );
    [{ fencedAt }] = await pt`select clock_timestamp()::text as "fencedAt"`;
    [control] =
      await pt`select completed_at,pending_events,captured_at,schema_version from afyadawa_mirror.control where singleton`;
    if (!control.completed_at || Number(control.pending_events) !== 0)
      throw Error("Complete production replica required");
    source = await allRows(
      pt,
      mirrorTables.map((t) => ({ schema: "supabase_mirror", name: t.name })),
    );
    source = Object.fromEntries(
      Object.entries(source).map(([k, v]) => [k.replace(/^supabase_mirror\./, "public."), v]),
    );
    sourceUsers = (await pt`select to_jsonb(u)::text row from supabase_mirror_auth.users u`).map(
      (r) => JSON.parse(r.row),
    );
    identities =
      await pt`select user_id,envelope,version from afyadawa_continuity.identities order by user_id`;
    mirrorFiles = await pt`select * from afyadawa_mirror.files order by source_id`;
    mirrorStorage = await allRows(pt, [
      { schema: "supabase_mirror_storage", name: "buckets" },
      { schema: "supabase_mirror_storage", name: "objects" },
    ]);
    await dev.begin("isolation level repeatable read", async (dt) => {
      await dt`select set_config('afyadawa.rpc_definer','on',true)`;
      const [state] =
        await dt`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
      if (state.runtime_environment !== "development") throw Error("Operational source mismatch");
      const tables = native.tables.filter(
        (t) =>
          ["public", "afyadawa_private", "afyadawa_primary"].includes(t.schema) ||
          (t.schema === "auth" && t.name === "users"),
      );
      await dt.unsafe(
        "LOCK TABLE " +
          tables.map((t) => q(t.schema) + "." + q(t.name)).join(",") +
          " IN SHARE MODE",
      );
      operational = await allRows(dt, tables);
    });
    [{ snapshotAt }] = await pt`select clock_timestamp()::text as "snapshotAt"`;
  });
  const target = {},
    reconciliation = [];
  for (const t of native.tables.filter((t) => t.schema === "public")) {
    const name = t.schema + "." + t.name,
      sourceRows = source[name] ?? [],
      op = operational[name] ?? [];
    let ids = (removed.tables[name] ?? []).map((r) => r.id).filter(Boolean);
    if (name === "public.inventory_batches")
      ids = removed.batches
        .filter((r) => r.pharmacy_id === removed.order.buyer_pharmacy_id)
        .map((r) => r.id);
    const result = reconcileRows({
      table: name,
      source: sourceRows,
      operational: op,
      keys: keyFor(t),
      removedIds: ids,
      removedOrder: { id: removed.order.id, number: removed.order.order_number },
    });
    target[name] = result.rows;
    reconciliation.push({
      table: name,
      source: sourceRows.length,
      operational: op.length,
      target: result.rows.length,
      changes: result.changes,
    });
  }
  // Durable native records are reconciled separately from the production replica;
  // no development sessions, OAuth/reset tokens, limits or environment markers
  // are promoted, and no production schema or data is restored from a DB dump.
  for (const t of native.tables.filter((t) => t.schema === "afyadawa_private")) {
    if (/^(cloudhike_|continuity_)/.test(t.name) || t.name === "business_chat_presence") continue;
    target[t.schema + "." + t.name] = operational[t.schema + "." + t.name] ?? [];
  }
  const users = reconcileRows({
    table: "auth.users",
    keys: ["id"],
    source: sourceUsers,
    operational: operational["auth.users"] ?? [],
  });
  target["auth.users"] = users.rows;
  for (const name of ["credentials", "google_identities", "identity_links", "operation_keys"])
    target["afyadawa_primary." + name] = operational["afyadawa_primary." + name] ?? [];
  const accounts = new Map(users.rows.map((u) => [u.id, u]));
  for (const c of target["afyadawa_primary.credentials"]) {
    const identity = openIdentity(
      c.envelope,
      process.env.CLOUDHIKE_SOURCE_PROJECT_ID,
      c.user_id,
      process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,
      "primary",
    );
    // Password hashes live only inside the encrypted native credential envelope;
    // auth.users intentionally contains no password column.
    if (
      identityVersion(identity) !== c.security_version ||
      identity.email !== accounts.get(c.user_id)?.email
    )
      throw Error("Operational identity verification failed");
  }
  if (target["afyadawa_primary.credentials"].length !== accounts.size)
    throw Error("Every account requires a verified native credential");
  target["storage.buckets"] = (mirrorStorage["supabase_mirror_storage.buckets"] ?? []).map((r) => ({
    ...r,
    public: false,
  }));
  target["storage.objects"] = mirrorStorage["supabase_mirror_storage.objects"] ?? [];
  // An old worker lease must not authorize replay of a report in production.
  for (const r of target["public.ai_report_lock"] ?? []) {
    r.lease_until = "1970-01-01T00:00:00Z";
  }
  const fileLinks = operational["afyadawa_primary.file_links"] ?? [];
  const rowDigest = (rows) => digest(rows.map(digest).sort());
  const operationalHashes = Object.fromEntries(
    Object.entries(operational).map(([table, rows]) => [table, rowDigest(rows)]),
  );
  const capture = {
    version: 1,
    projectId: "8d809c8f-b170-4bad-a3e9-bdd6a330a550",
    fencedAt,
    snapshotAt,
    control,
    schemaHash: native.sqlSha256,
    operationalHashes,
    source,
    sourceUsers,
    identities,
    mirrorFiles,
    mirrorStorage,
    target,
    reconciliation,
    fileLinks,
  };
  const bytes = gzipSync(Buffer.from(JSON.stringify(capture)), { level: 9 });
  const path = "tmp/production-cutover-backup.json.gz.local",
    pending = path + ".pending";
  await writeFile(pending, bytes, { mode: 0o600 });
  if (digest(await readFile(pending)) !== digest(bytes))
    throw Error("Backup read-back verification failed");
  await rename(pending, path);
  const report = {
    path,
    backupSha256: digest(bytes),
    bytes: bytes.length,
    schemaHash: native.sqlSha256,
    sourceTables: Object.keys(source).length,
    sourceAccounts: sourceUsers.length,
    nativeAccounts: accounts.size,
    sourceRecords: Object.values(source).reduce((n, r) => n + r.length, 0),
    targetRecords: Object.values(target).reduce((n, r) => n + r.length, 0),
    verified: true,
    productionRowsWritten: 0,
    removedDemoExcluded: !(target["public.wholesale_orders"] ?? []).some(
      (r) => r.id === removed.order.id,
    ),
    reconciledTables: reconciliation
      .filter((t) => t.changes.length)
      .map((t) => ({
        table: t.table,
        source: t.source,
        target: t.target,
        changes: t.changes.length,
      })),
  };
  await writeFile("tmp/production-cutover-manifest.json.local", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  await prod.end({ timeout: 1 });
  await dev.end({ timeout: 1 });
}
