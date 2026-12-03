import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import postgres from "postgres";
import {
  S3Client,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import incrementalMigration from "../../supabase/migrations/cloudhike/0002_incremental_replica.sql?raw";
import {
  mirrorSchema,
  mirrorIdentifier,
  mirrorColumnType,
  mirrorObjectKey,
  type MirrorTable,
  type MirrorFile,
  type MirrorSnapshot,
  type MirrorChanges,
} from "./cloudhike-mirror";

const META = "afyadawa_mirror";
const state = globalThis as typeof globalThis & {
  cloudhikeMirrorPool?: ReturnType<typeof postgres>;
  cloudhikeMirrorInit?: Promise<void>;
};
function setting(key: string) {
  const value = process.env[key];
  if (!value) throw new Error(`Missing server setting ${key}`);
  return value;
}
export function cloudhikePool() {
  return (state.cloudhikeMirrorPool ??= postgres(setting("CLOUDHIKE_DATABASE_URL"), {
    max: 2,
    connect_timeout: 15,
    idle_timeout: 20,
    prepare: false,
    connection: { application_name: "afyadawa-readonly-mirror" },
  }));
}
const pool = cloudhikePool;
type Tx = postgres.TransactionSql;
type PriorTable = {
  source_schema: string;
  name: string;
  checksum: string;
  columns: MirrorTable["columns"];
  primary_keys: string[];
  row_count: string;
};

export function authorizeMirror(request: Request) {
  const expected = process.env["CLOUDHIKE_MIRROR_SECRET"];
  const actual = request.headers.get("authorization") ?? "";
  if (!expected || expected.length < 40) return false;
  const left = createHash("sha256").update(actual).digest();
  const right = createHash("sha256").update(`Bearer ${expected}`).digest();
  return timingSafeEqual(left, right);
}
export async function ensureMetadata() {
  if (state.cloudhikeMirrorInit) return state.cloudhikeMirrorInit;
  const job = pool()
    .begin(async (sql) => {
      const schemas = [META, "supabase_mirror", "supabase_mirror_storage", "supabase_mirror_auth"];
      let ddl = schemas
        .map(
          (schema) =>
            `CREATE SCHEMA IF NOT EXISTS ${mirrorIdentifier(schema)}; REVOKE ALL ON SCHEMA ${mirrorIdentifier(schema)} FROM PUBLIC;`,
        )
        .join("\n");
      ddl += `CREATE TABLE IF NOT EXISTS ${META}.control(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),lease uuid,lease_until timestamptz,captured_at timestamptz,completed_at timestamptz,table_count integer,row_count bigint,file_count integer);
      CREATE TABLE IF NOT EXISTS ${META}.tables(source_schema text,name text,checksum text NOT NULL,columns jsonb NOT NULL,row_count bigint NOT NULL,PRIMARY KEY(source_schema,name));
      CREATE TABLE IF NOT EXISTS ${META}.files(source_id uuid PRIMARY KEY,bucket text NOT NULL,name text NOT NULL,updated_at timestamptz NOT NULL,object_key text NOT NULL,sha256 text NOT NULL,size bigint NOT NULL);
      CREATE TABLE IF NOT EXISTS ${META}.definitions(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),document jsonb NOT NULL);
      CREATE TABLE IF NOT EXISTS supabase_mirror_auth.users(id uuid PRIMARY KEY,email text,created_at timestamptz,updated_at timestamptz,email_confirmed_at timestamptz);
      CREATE TABLE IF NOT EXISTS ${META}.applied_migrations(name text PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT clock_timestamp());`;
      for (const table of [
        `${META}.control`,
        `${META}.tables`,
        `${META}.files`,
        `${META}.definitions`,
        `${META}.applied_migrations`,
        "supabase_mirror_auth.users",
      ])
        ddl += `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY; REVOKE ALL ON ${table} FROM PUBLIC;`;
      await sql.unsafe(ddl).simple();
      const installed = await sql.unsafe(
        `SELECT name FROM ${META}.applied_migrations WHERE name='0002_incremental_replica'`,
      );
      if (!installed.length) {
        await sql.unsafe(incrementalMigration).simple();
        await sql.unsafe(
          `INSERT INTO ${META}.applied_migrations(name) VALUES('0002_incremental_replica')`,
        );
      }
    })
    .then(() => {});
  state.cloudhikeMirrorInit = job;
  try {
    await job;
  } catch (error) {
    delete state.cloudhikeMirrorInit;
    throw error;
  }
}
export async function mirrorStatus() {
  await ensureMetadata();
  const rows = await pool().unsafe(
    `SELECT captured_at,completed_at,verified_at,table_count,row_count,file_count,pending_events,outbox_ready FROM ${META}.control WHERE singleton`,
  );
  const standby =
    process.env["CLOUDHIKE_CONTINUITY_ENABLED"] === "1"
      ? await (await import("./continuity.server")).continuityReadiness()
      : null;
  return {
    configured: true,
    ...rows[0],
    mode: standby?.ready ? "reserved-stock-failover" : "replica-only",
    writeFailoverEnabled: !!standby?.ready,
    authenticationProvider: "supabase",
    standby,
  };
}
function validateShape(table: Pick<MirrorTable, "schema" | "name" | "columns" | "keys">) {
  mirrorSchema(table.schema);
  mirrorIdentifier(table.name);
  if (!table.columns?.length) throw new Error("Missing source columns");
  for (const col of table.columns) {
    mirrorIdentifier(col.name);
    mirrorColumnType(col.type);
  }
  for (const key of table.keys ?? [])
    if (!table.columns.some((col) => col.name === key))
      throw new Error("Invalid source primary key");
}
function validateTable(table: MirrorTable) {
  validateShape(table);
  if (
    !Number.isSafeInteger(table.count) ||
    table.count < 0 ||
    createHash("md5").update(table.rows).digest("hex") !== table.checksum
  )
    throw new Error("Source checksum mismatch");
}
async function copyFiles(
  source: SupabaseClient,
  files: MirrorFile[],
  sourceProject: string,
  verifyExisting: boolean,
) {
  const db = pool();
  const s3 = new S3Client({
    endpoint: setting("CLOUDHIKE_S3_ENDPOINT"),
    region: setting("CLOUDHIKE_S3_REGION"),
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: setting("CLOUDHIKE_S3_ACCESS_KEY_ID"),
      secretAccessKey: setting("CLOUDHIKE_S3_SECRET_ACCESS_KEY"),
    },
  });
  const bucket = setting("CLOUDHIKE_S3_BUCKET");
  const verifyBody = async (key: string, expectedHash: string, expectedSize: number) => {
    const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!object.Body) return false;
    const bytes = await object.Body.transformToByteArray();
    return (
      bytes.length === expectedSize &&
      createHash("sha256").update(bytes).digest("hex") === expectedHash
    );
  };
  const existing = await db.unsafe<
    {
      source_id: string;
      bucket: string;
      name: string;
      updated_at: Date;
      object_key: string;
      sha256: string;
      size: string;
    }[]
  >(`SELECT * FROM ${META}.files`);
  const copied: {
    source_id: string;
    bucket: string;
    name: string;
    updated_at: string;
    object_key: string;
    sha256: string;
    size: number;
  }[] = [];
  try {
    for (const file of files) {
      const objectKey = mirrorObjectKey(sourceProject, file);
      const old = existing.find((row) => row.source_id === file.id && row.object_key === objectKey);
      if (old && !verifyExisting) {
        copied.push({ ...old, size: Number(old.size), updated_at: file.updatedAt });
        continue;
      }
      if (old) {
        try {
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
          if (
            head.Metadata?.["sha256"] === old.sha256 &&
            head.ContentLength === Number(old.size) &&
            (await verifyBody(objectKey, old.sha256, Number(old.size)))
          ) {
            copied.push({
              ...old,
              size: Number(old.size),
              updated_at: file.updatedAt,
            });
            continue;
          }
        } catch (error) {
          if (!(
            error &&
            typeof error === "object" &&
            "$metadata" in error &&
            (error.$metadata as { httpStatusCode?: number }).httpStatusCode === 404
          ))
            throw error;
        }
      }
      const download = await source.storage.from(file.bucket).download(file.name);
      if (download.error || !download.data)
        throw new Error("Source file download failed; previous mirror retained");
      const bytes = Buffer.from(await download.data.arrayBuffer());
      if (file.size !== null && bytes.length !== Number(file.size))
        throw new Error("Source file size changed; retry next sync");
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: bytes,
          ContentType: file.contentType || "application/octet-stream",
          Metadata: { sha256 },
        }),
      );
      const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: objectKey }));
      if (
        head.ContentLength !== bytes.length ||
        head.Metadata?.["sha256"] !== sha256 ||
        !(await verifyBody(objectKey, sha256, bytes.length))
      )
        throw new Error("Destination file verification failed");
      copied.push({
        source_id: file.id,
        bucket: file.bucket,
        name: file.name,
        updated_at: file.updatedAt,
        object_key: objectKey,
        sha256,
        size: bytes.length,
      });
    }
  } finally {
    s3.destroy();
  }
  return copied;
}
async function refreshTables(sql: Tx, tables: MirrorTable[], prune: boolean) {
  const old = await sql.unsafe<PriorTable[]>(`SELECT * FROM ${META}.tables`);
  const names = new Set<string>();
  for (const table of tables) {
    validateTable(table);
    const name = `${table.schema}.${table.name}`;
    if (names.has(name)) throw new Error("Duplicate source table");
    names.add(name);
    const prior = old.find((row) => row.source_schema === table.schema && row.name === table.name);
    if (
      prior?.checksum === table.checksum &&
      JSON.stringify(prior.columns) === JSON.stringify(table.columns) &&
      JSON.stringify(prior.primary_keys) === JSON.stringify(table.keys ?? [])
    )
      continue;
    const full = `${mirrorIdentifier(mirrorSchema(table.schema))}.${mirrorIdentifier(table.name)}`;
    let ddl = `DROP TABLE IF EXISTS ${full};CREATE TABLE ${full} (${table.columns.map((col) => `${mirrorIdentifier(col.name)} ${mirrorColumnType(col.type)}`).join(",")});ALTER TABLE ${full} ENABLE ROW LEVEL SECURITY;REVOKE ALL ON ${full} FROM PUBLIC;`;
    if (table.keys?.length) {
      const index = mirrorIdentifier(`mirror_pk_${createHash("md5").update(name).digest("hex")}`);
      ddl += `CREATE UNIQUE INDEX ${index} ON ${full}(${table.keys.map(mirrorIdentifier).join(",")});`;
    }
    await sql.unsafe(ddl).simple();
    await sql.unsafe(
      `INSERT INTO ${full} SELECT * FROM jsonb_populate_recordset(NULL::${full},$1::text::jsonb)`,
      [table.rows],
    );
  }
  if (tables.length) {
    const metadata = tables.map((table) => ({
      source_schema: table.schema,
      name: table.name,
      checksum: table.checksum,
      columns: table.columns,
      row_count: table.count,
      primary_keys: table.keys ?? [],
    }));
    await sql.unsafe(
      `INSERT INTO ${META}.tables SELECT * FROM jsonb_populate_recordset(NULL::${META}.tables,$1::text::jsonb)
      ON CONFLICT(source_schema,name) DO UPDATE SET checksum=excluded.checksum,columns=excluded.columns,row_count=excluded.row_count,primary_keys=excluded.primary_keys`,
      [JSON.stringify(metadata)],
    );
  }
  if (prune)
    for (const table of old)
      if (!names.has(`${table.source_schema}.${table.name}`)) {
        await sql.unsafe(
          `DROP TABLE IF EXISTS ${mirrorIdentifier(mirrorSchema(table.source_schema))}.${mirrorIdentifier(table.name)}`,
        );
        await sql.unsafe(`DELETE FROM ${META}.tables WHERE source_schema=$1 AND name=$2`, [
          table.source_schema,
          table.name,
        ]);
      }
  // One SQL round trip checks all refreshed table counts.
  if (tables.length) {
    const counts = await sql.unsafe<{ name: string; count: string }[]>(
      tables
        .map(
          (table) =>
            `SELECT '${table.schema}.${table.name}'::text AS name,count(*)::text AS count FROM ${mirrorIdentifier(mirrorSchema(table.schema))}.${mirrorIdentifier(table.name)}`,
        )
        .join(" UNION ALL "),
    );
    for (const table of tables)
      if (
        Number(counts.find((row) => row.name === `${table.schema}.${table.name}`)?.count) !==
        table.count
      )
        throw new Error("Destination row count mismatch");
  }
}
export async function syncCloudhikeMirror(options: { full?: boolean } = {}) {
  if (process.env["CLOUDHIKE_CONTINUITY_ENABLED"] === "1") {
    const { recoverContinuity } = await import("./continuity.server");
    await recoverContinuity();
  }
  const sourceUrl = setting("SUPABASE_URL"),
    sourceProject = setting("SUPABASE_PROJECT_ID");
  if (
    !/^[a-z0-9]{20}$/.test(sourceProject) ||
    new URL(sourceUrl).hostname !== `${sourceProject}.supabase.co`
  )
    throw new Error("Unexpected source project");
  const source = supabaseAdmin as unknown as SupabaseClient;
  await ensureMetadata();
  const db = pool(),
    lease = randomUUID();
  const acquired = await db.unsafe(
    `INSERT INTO ${META}.control(singleton,lease,lease_until) VALUES(true,$1,now()+interval '10 minutes')
    ON CONFLICT(singleton) DO UPDATE SET lease=excluded.lease,lease_until=excluded.lease_until
    WHERE ${META}.control.lease_until IS NULL OR ${META}.control.lease_until<now() RETURNING singleton`,
    [lease],
  );
  if (!acquired.length) return { status: "already-running" };
  try {
    const prior = await db.unsafe<
      { outbox_ready: boolean; schema_version: string | null; verified_at: Date | null }[]
    >(`SELECT outbox_ready,schema_version,verified_at FROM ${META}.control WHERE singleton`);
    const prepared = await source
      .rpc("prepare_cloudhike_mirror")
      .abortSignal(AbortSignal.timeout(30000));
    if (prepared.error) throw new Error(`Source preparation failed (${prepared.error.code})`);
    let full =
      !!options.full ||
      !prior[0]?.outbox_ready ||
      prepared.data === true ||
      !prior[0].verified_at ||
      Date.now() - prior[0].verified_at.getTime() > 24 * 60 * 60 * 1000;
    let snapshot: MirrorSnapshot | undefined, changes: MirrorChanges | undefined;
    if (!full) {
      const result = await source
        .rpc("cloudhike_mirror_changes")
        .abortSignal(AbortSignal.timeout(45000));
      if (result.error) throw new Error(`Source changes failed (${result.error.code})`);
      changes = result.data as MirrorChanges;
      if (
        changes?.version !== 1 ||
        !Array.isArray(changes.events) ||
        !Array.isArray(changes.tables)
      )
        throw new Error("Invalid source changes");
      const metadata = await db.unsafe<PriorTable[]>(`SELECT * FROM ${META}.tables`);
      full =
        changes.requiresSnapshot ||
        changes.schemaVersion !== prior[0]!.schema_version ||
        changes.tables.some((table) => {
          validateShape(table);
          const old = metadata.find(
            (row) => row.source_schema === table.schema && row.name === table.name,
          );
          return (
            !old ||
            JSON.stringify(old.columns) !== JSON.stringify(table.columns) ||
            JSON.stringify(old.primary_keys) !== JSON.stringify(table.keys ?? [])
          );
        });
    }
    if (full) {
      const result = await source
        .rpc("cloudhike_mirror_snapshot")
        .abortSignal(AbortSignal.timeout(45000));
      if (result.error) throw new Error(`Source snapshot failed (${result.error.code})`);
      snapshot = result.data as MirrorSnapshot;
      if (
        snapshot?.version !== 1 ||
        !Array.isArray(snapshot.tables) ||
        !snapshot.tables.length ||
        !Array.isArray(snapshot.outboxEventIds) ||
        !snapshot.schemaVersion
      )
        throw new Error("Invalid recovery snapshot");
      for (const table of snapshot.tables) validateTable(table);
    }
    const payload = full ? snapshot! : changes!;
    const schemaVersion = payload.schemaVersion;
    if (!schemaVersion) throw new Error("Missing source schema version");
    if (!Array.isArray(payload.files) || !Array.isArray(payload.users))
      throw new Error("Invalid source file or identity metadata");
    const copied = await copyFiles(source, payload.files, sourceProject, full);
    const eventIds = full ? snapshot!.outboxEventIds! : changes!.events.map((event) => event.id);
    const summary = await db.begin(async (sql) => {
      const lock = await sql.unsafe(
        `SELECT singleton FROM ${META}.control WHERE singleton AND lease=$1 AND lease_until>now() FOR UPDATE`,
        [lease],
      );
      if (!lock.length) throw new Error("Mirror lease expired; previous copy retained");
      let applied = 0;
      if (full) {
        await refreshTables(sql, snapshot!.tables, true);
        await sql.unsafe(`DELETE FROM ${META}.row_versions`);
        await sql.unsafe(
          `INSERT INTO ${META}.applied_events(event_id) SELECT value::uuid FROM jsonb_array_elements_text($1::text::jsonb) ON CONFLICT DO NOTHING`,
          [JSON.stringify(eventIds)],
        );
        await sql.unsafe(
          `INSERT INTO ${META}.definitions(singleton,document) VALUES(true,$1::text::jsonb) ON CONFLICT(singleton) DO UPDATE SET document=excluded.document`,
          [JSON.stringify(snapshot!.definitions)],
        );
      } else {
        await refreshTables(sql, changes!.storageTables, false);
        const result = await sql.unsafe<{ applied: number }[]>(
          `SELECT ${META}.apply_events($1::text::jsonb) AS applied`,
          [JSON.stringify(changes!.events)],
        );
        applied = result[0]?.applied ?? 0;
        for (const name of new Set(changes!.events.map((event) => event.table))) {
          const fullName = `${mirrorIdentifier("supabase_mirror")}.${mirrorIdentifier(name)}`;
          await sql.unsafe(
            `UPDATE ${META}.tables SET row_count=(SELECT count(*) FROM ${fullName}),checksum='incremental' WHERE source_schema='public' AND name=$1`,
            [name],
          );
        }
      }
      await sql.unsafe("DELETE FROM supabase_mirror_auth.users");
      await sql.unsafe(
        "INSERT INTO supabase_mirror_auth.users SELECT * FROM jsonb_populate_recordset(NULL::supabase_mirror_auth.users,$1::text::jsonb)",
        [JSON.stringify(payload.users)],
      );
      await sql.unsafe(`DELETE FROM ${META}.files`);
      if (copied.length)
        await sql.unsafe(
          `INSERT INTO ${META}.files SELECT * FROM jsonb_populate_recordset(NULL::${META}.files,$1::text::jsonb)`,
          [JSON.stringify(copied)],
        );
      const counts = await sql.unsafe<{ tables: number; rows: string }[]>(
        `SELECT count(*)::int AS tables,coalesce(sum(row_count),0)::text AS rows FROM ${META}.tables`,
      );
      const pending = full ? 0 : Math.max(0, changes!.pendingEvents - changes!.events.length);
      await sql.unsafe(
        `UPDATE ${META}.control SET captured_at=$1,completed_at=clock_timestamp(),table_count=$2,row_count=$3,file_count=$4,lease=NULL,lease_until=NULL,outbox_ready=true,schema_version=$5,pending_events=$6,verified_at=CASE WHEN $7 THEN clock_timestamp() ELSE verified_at END WHERE singleton AND lease=$8`,
        [
          payload.capturedAt,
          counts[0]!.tables,
          counts[0]!.rows,
          copied.length,
          schemaVersion,
          pending,
          full,
          lease,
        ],
      );
      return {
        status: "synced",
        sync: full ? "recovery-snapshot" : "incremental",
        capturedAt: payload.capturedAt,
        tables: counts[0]!.tables,
        rows: Number(counts[0]!.rows),
        files: copied.length,
        eventsApplied: applied,
        pendingEvents: pending,
      };
    });
    // A lost acknowledgement is safe: the destination remembers each event UUID.
    if (eventIds.length) {
      const ack = await source
        .rpc("ack_cloudhike_mirror", { _ids: eventIds })
        .abortSignal(AbortSignal.timeout(30000));
      if (ack.error) throw new Error("Mirror committed; acknowledgement will be retried");
    }
    return summary;
  } finally {
    await db.unsafe(
      `UPDATE ${META}.control SET lease=NULL,lease_until=NULL WHERE singleton AND lease=$1`,
      [lease],
    );
  }
}
