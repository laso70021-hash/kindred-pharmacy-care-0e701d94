// Explicit reconciliation into an empty native namespace. Existing production
// provider accounts, replicas and continuity data are never overwritten.
import postgres from "postgres";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { gunzipSync } from "node:zlib";
import { digest } from "./production-reconciliation.mjs";
const q = (v) => '"' + v.replaceAll('"', '""') + '"';
const manifest = JSON.parse(await readFile("tmp/production-cutover-manifest.json.local", "utf8"));
const raw = await readFile(manifest.path);
if (digest(raw) !== manifest.backupSha256) throw Error("Backup checksum mismatch");
const capture = JSON.parse(gunzipSync(raw));
const native = JSON.parse(await readFile("tmp/production-schema-manifest.json.local", "utf8"));
const sql = await readFile(
  "cloudhike/migrations/production/0001_native_baseline.generated.sql",
  "utf8",
);
if (digest(sql) !== capture.schemaHash || native.sqlSha256 !== capture.schemaHash)
  throw Error("Schema checksum mismatch");
const files = JSON.parse(await readFile("tmp/production-verified-file-links.json.local", "utf8"));
if (!files.verified || files.backupSha256 !== manifest.backupSha256)
  throw Error("Verified production files required");
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
if (
  ![service.DIRECT_URL, service.DATABASE_URL].includes(process.env.CLOUDHIKE_DIRECT_URL) ||
  process.env.CLOUDHIKE_DIRECT_URL === process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL
)
  throw Error("Distinct verified production target required");
const prod = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false, onnotice() {} });
const dev = postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL, {
  max: 1,
  prepare: false,
  onnotice() {},
});
const dryRun = !process.argv.includes("--apply"),
  rollback = Error("VERIFIED_DRY_RUN");
if (!dryRun) {
  const rehearsal = JSON.parse(await readFile("tmp/production-cutover-dry-run.json.local", "utf8"));
  const remote = JSON.parse(await readFile("tmp/production-remote-backup.json.local", "utf8"));
  if (
    rehearsal.backupSha256 !== manifest.backupSha256 ||
    !rehearsal.dryRun ||
    remote.backupSha256 !== manifest.backupSha256 ||
    !remote.verified ||
    remote.anonymousStatus !== 403
  )
    throw Error("Matching successful dry run and private verified backup required");
}
const rowDigest = (rows) => digest(rows.map(digest).sort());
const report = {
  backupSha256: manifest.backupSha256,
  schemaSha256: capture.schemaHash,
  dryRun,
  tables: 0,
  records: 0,
  files: files.links.length,
  existingProductionRecordsOverwritten: 0,
};
async function rows(tx, schema, name) {
  return (
    await tx.unsafe("select to_jsonb(t)::text row from " + q(schema) + "." + q(name) + " t")
  ).map((r) => JSON.parse(r.row));
}
async function snapshots(tx, tables) {
  return Object.fromEntries(
    (
      await tx.unsafe(
        tables
          .map(
            ([schema, name, key]) =>
              "select '" +
              key +
              "'::text name,coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb)::text rows from " +
              q(schema) +
              "." +
              q(name) +
              " t",
          )
          .join(" UNION ALL "),
      )
    ).map((r) => [r.name, JSON.parse(r.rows)]),
  );
}
try {
  await dev.begin("isolation level repeatable read", async (dt) => {
    await dt`set local idle_in_transaction_session_timeout='0'`;
    await dt`select set_config('afyadawa.rpc_definer','on',true)`;
    if (
      (
        await dt`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0]?.runtime_environment !== "development"
    )
      throw Error("Operational source mismatch");
    const opTables = Object.keys(capture.operationalHashes ?? {});
    if (!opTables.length) throw Error("Operational freshness evidence required");
    await dt.unsafe(
      "LOCK TABLE " +
        opTables.map((n) => n.split(".").map(q).join(".")).join(",") +
        " IN SHARE MODE",
    );
    const currentOperational = await snapshots(
      dt,
      opTables.map((table) => [...table.split("."), table]),
    );
    for (const table of opTables) {
      if (rowDigest(currentOperational[table]) !== capture.operationalHashes[table])
        throw Error("Operational data changed; rebuild reconciliation: " + table);
    }
    await prod.begin("isolation level repeatable read", async (tx) => {
      await tx`set local idle_in_transaction_session_timeout='0'`;
      await tx`set local statement_timeout='5min'`;
      await tx`select pg_advisory_xact_lock(hashtext('afyadawa-production-native-cutover'))`;
      const [empty] = await tx`select count(*)::int n from pg_tables where schemaname='public'`;
      if (empty.n !== 0 || (await tx`select to_regnamespace('afyadawa_primary') as n`)[0].n)
        throw Error("Native destination must be empty; refusing overwrite or repeat import");
      const sources = Object.keys(capture.source);
      await tx.unsafe(
        "LOCK TABLE " +
          sources.map((n) => "supabase_mirror." + q(n.split(".")[1])).join(",") +
          ",supabase_mirror_auth.users,afyadawa_mirror.control IN SHARE MODE",
      );
      const [control] =
        await tx`select completed_at,pending_events,captured_at,schema_version from afyadawa_mirror.control where singleton`;
      if (digest(JSON.parse(JSON.stringify(control))) !== digest(capture.control))
        throw Error("Production replica capture changed; rebuild plan");
      const currentSource = await snapshots(
        tx,
        sources.map((table) => ["supabase_mirror", table.split(".")[1], table]),
      );
      for (const table of sources) {
        if (rowDigest(currentSource[table]) !== rowDigest(capture.source[table]))
          throw Error("Production replica changed: " + table);
      }
      if (
        rowDigest(await rows(tx, "supabase_mirror_auth", "users")) !==
        rowDigest(capture.sourceUsers)
      )
        throw Error("Production accounts changed");
      await tx.unsafe(sql).simple();
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      await tx`create table afyadawa_primary.production_cutovers (backup_sha256 text primary key,schema_sha256 text not null,source_lineage jsonb not null,evidence jsonb not null,created_at timestamptz not null default clock_timestamp())`;
      await tx`revoke all on afyadawa_primary.production_cutovers from public`;
      const foreignKeys = native.constraints.filter((c) => c.type === "f");
      await tx
        .unsafe(
          foreignKeys
            .map((c) => {
              const t = native.tables.find((t) => t.oid === c.table_oid);
              return (
                "ALTER TABLE " +
                q(t.schema) +
                "." +
                q(t.name) +
                " ALTER CONSTRAINT " +
                q(c.name) +
                " DEFERRABLE INITIALLY DEFERRED;"
              );
            })
            .join("\n"),
        )
        .simple();
      // Disable business triggers only on the new tables, never RLS or provider tables.
      await tx
        .unsafe(
          native.tables
            .map((t) => "ALTER TABLE " + q(t.schema) + "." + q(t.name) + " DISABLE TRIGGER USER;")
            .join("\n"),
        )
        .simple();
      const data = { ...capture.target, "afyadawa_primary.file_links": files.links };
      for (const [table, records] of Object.entries(data)) {
        const [s, n] = table.split("."),
          t = native.tables.find((t) => t.schema === s && t.name === n);
        if (!t) throw Error("Unrecognized target table: " + table);
        if (!records.length) continue;
        const allowed = native.columns.filter((c) => c.table_oid === t.oid).map((c) => c.name);
        const columns = allowed.filter((k) => records.some((r) => Object.hasOwn(r, k)));
        for (let offset = 0; offset < records.length; offset += 1000) {
          const batch = records.slice(offset, offset + 1000);
          // Missing fields retain SQL defaults; present fields (including null) remain exact.
          const groups = new Map();
          for (const r of batch) {
            const keys = columns.filter((k) => Object.hasOwn(r, k));
            const key = keys.join(",");
            if (!groups.has(key)) groups.set(key, { keys, rows: [] });
            groups.get(key).rows.push(r);
          }
          for (const { keys, rows: group } of groups.values()) {
            const names = keys.map(q).join(",");
            await tx.unsafe(
              "INSERT INTO " +
                q(s) +
                "." +
                q(n) +
                " (" +
                names +
                ") OVERRIDING SYSTEM VALUE SELECT " +
                names +
                " FROM jsonb_populate_recordset(NULL::" +
                q(s) +
                "." +
                q(n) +
                ",$1::text::jsonb)",
              [JSON.stringify(group)],
            );
          }
        }
        const loaded = await rows(tx, s, n);
        if (loaded.length !== records.length) throw Error("Count verification failed: " + table);
        // Compare on both sides through PostgreSQL types to normalize timestamps/numerics.
        for (let offset = 0; offset < records.length; offset += 1000) {
          const batch = records.slice(offset, offset + 1000);
          const [check] = await tx.unsafe(
            "SELECT count(*)::int n FROM jsonb_populate_recordset(NULL::" +
              q(s) +
              "." +
              q(n) +
              ",$1::text::jsonb) expected WHERE NOT EXISTS (SELECT 1 FROM " +
              q(s) +
              "." +
              q(n) +
              " actual WHERE " +
              columns
                .map((k) => "actual." + q(k) + " IS NOT DISTINCT FROM expected." + q(k))
                .join(" AND ") +
              ")",
            [JSON.stringify(batch)],
          );
          if (check.n) throw Error("Record read-back failed: " + table);
        }
        report.tables++;
        report.records += records.length;
        console.log("Verified " + table + ": " + records.length);
      }
      await tx`select setval('afyadawa_private.shipping_barcode_sequence',greatest(700000000000,coalesce((select max(left(shipping->>'barcode',12)::bigint)+1 from public.business_documents where shipping->>'barcode' ~ '^[0-9]{13}$'),700000000000)),false)`;
      await tx`set constraints all immediate`;
      await tx
        .unsafe(
          foreignKeys
            .map((c) => {
              const t = native.tables.find((t) => t.oid === c.table_oid);
              const match = c.definition.match(/DEFERRABLE(?: INITIALLY (?:DEFERRED|IMMEDIATE))?$/);
              return (
                "ALTER TABLE " +
                q(t.schema) +
                "." +
                q(t.name) +
                " ALTER CONSTRAINT " +
                q(c.name) +
                " " +
                (match?.[0] ?? "NOT DEFERRABLE") +
                ";"
              );
            })
            .join("\n"),
        )
        .simple();
      await tx
        .unsafe(
          native.tables
            .map((t) => "ALTER TABLE " + q(t.schema) + "." + q(t.name) + " ENABLE TRIGGER USER;")
            .join("\n"),
        )
        .simple();
      await tx`insert into afyadawa_primary.source_metadata(singleton,document) values(true,${tx.json(native.config)})`;
      await tx`insert into afyadawa_primary.workspace_state(singleton,runtime_environment,operational_ready) values(true,'production',false)`;
      await tx`insert into afyadawa_primary.migration_state(singleton,source_project,source_manifest_sha256,source_fenced_at,source_snapshot_at,expected_accounts,copied_accounts) values(true,${process.env.CLOUDHIKE_SOURCE_PROJECT_ID},${manifest.backupSha256},${capture.fencedAt},${capture.snapshotAt},${capture.sourceUsers.length},${capture.target["afyadawa_primary.credentials"].length})`;
      await tx`insert into afyadawa_primary.production_cutovers(backup_sha256,schema_sha256,source_lineage,evidence) values(${manifest.backupSha256},${capture.schemaHash},${tx.json(native.lineage)},${tx.json({ ...report, mode: "preparing", inheritedSchemaLineage: true, sourceMigrationsReplayed: false })})`;
      if (dryRun) throw rollback;
    });
  });
} catch (e) {
  if (e !== rollback) throw e;
} finally {
  await prod.end({ timeout: 1 });
  await dev.end({ timeout: 1 });
}
await writeFile(
  "tmp/production-cutover-" + (dryRun ? "dry-run" : "applied") + ".json.local",
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report));
