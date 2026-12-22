import { performanceSpan } from './performance.server';
import type postgres from "postgres";
import {
  assertAuthenticatedTableGrant,
  assertAuthenticatedRpcGrant,
  type SourceGrantMetadata,
} from "./cloudhike-grants.server";
import type { PrimaryActor } from "./primary-session.server";
import { createHash } from "node:crypto";
import { bulkImportStatementTimeout } from "./bulk-import-runtime";
import { CloudhikeAuthError } from "./cloudhike-auth.server";

type Metadata = Omit<SourceGrantMetadata, "functions"> & {
  functions: (SourceGrantMetadata["functions"][number] & {
    name: string;
    identityArguments: string;
    arguments: string;
    returnType: string;
    readOnly: boolean;
  })[];
  relationships: {
    name: string;
    sourceSchema: string;
    targetSchema: string;
    sourceTable: string;
    targetTable: string;
    sourceColumns: string[];
    targetColumns: string[];
  }[];
};
export type CloudQuery = {
  count?: boolean;
  head?: boolean;
  or?: { column: string; op: string; value: unknown }[];
  kind: "table" | "rpc" | "workspace";
  table?: string;
  name?: string;
  args?: Record<string, unknown>;
  offline?: { userId: string; shiftId?: string | null };
  operation?: "SELECT" | "INSERT" | "UPDATE" | "DELETE";
  onConflict?: string[];
  ignoreDuplicates?: boolean;
  values?: Record<string, unknown> | Record<string, unknown>[];
  select?: string;
  filters?: { column: string; op: string; value: unknown }[];
  orders?: { column: string; ascending: boolean }[];
  from?: number;
  to?: number;
  single?: boolean;
  maybe?: boolean;
  requestId: string;
};
const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error("Invalid identifier");
  return '"' + s + '"';
};
const literal = (s: string) => "'" + s.replaceAll("'", "''") + "'";
// Imported schema/ACL descriptions contain no tenant rows. Reuse briefly to
// avoid transferring all function definitions on every product/stock request.
// Live RLS, membership, subscription and branch checks still run on every call.
const schemaCache = new WeakMap<postgres.Sql, { until: number; value: Promise<Metadata> }>();
async function sourceMetadata(db: postgres.Sql, tx: postgres.TransactionSql): Promise<Metadata> {
  const cached = schemaCache.get(db);
  if (cached && cached.until > Date.now()) return cached.value;
  const value = (async () => {
    // Function bodies are migration evidence, not runtime input. Keeping them
    // in this response transferred almost a megabyte on the first request.
    const [stored] = await tx`SELECT jsonb_build_object(
      'tables',(SELECT jsonb_agg(jsonb_build_object('schema',t->'schema','name',t->'name',
        'privileges',(SELECT coalesce(jsonb_agg(p),'[]'::jsonb) FROM jsonb_array_elements(t->'privileges') p
          WHERE p->>'grantee' IN ('public','authenticated'))))
        FROM jsonb_array_elements(document->'tables') t WHERE t->>'schema'='public'),
      'relationships',(SELECT coalesce(jsonb_agg(r),'[]'::jsonb) FROM jsonb_array_elements(document->'relationships') r
        WHERE r->>'sourceSchema'='public' AND r->>'targetSchema'='public'),
      'functions',(SELECT jsonb_agg((f-'definition'-'arguments'-'securityDefiner') ||
        jsonb_build_object('readOnly',coalesce(f->>'definition','') ~ E'\\n (STABLE|IMMUTABLE)([[:space:]]|$)'))
        FROM jsonb_array_elements(document->'functions') f WHERE f->>'schema'='public')
    ) AS document FROM afyadawa_primary.source_metadata WHERE singleton`;
    if (!stored?.["document"]) throw new Error("Native schema not prepared");
    return stored["document"] as Metadata;
  })();
  schemaCache.set(db, { until: Date.now() + 60_000, value });
  try {
    return await value;
  } catch (error) {
    schemaCache.delete(db);
    throw error;
  }
}
export function splitSelect(s: string) {
  let level = 0,
    start = 0;
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") level++;
    if (s[i] === ")") level--;
    if (level < 0) throw new Error("Invalid projection");
    if (s[i] === "," && !level) {
      out.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (level) throw new Error("Invalid projection");
  out.push(s.slice(start).trim());
  return out.filter(Boolean);
}

export async function executeCloudQuery(
  db: postgres.Sql,
  actor: PrimaryActor,
  input: CloudQuery,
  trustedService = false,
) {
  if (!/^[a-f0-9-]{36}$/i.test(input.requestId)) throw new Error("Request ID required");
  if (input.offline && input.offline.userId !== actor.id)
    throw new CloudhikeAuthError(401, "INVALID_SESSION");
  return db.begin(async (tx) => {
    if (actor.sessionTokenHash && !trustedService) {
      const [live] = await tx`SELECT token_hash FROM afyadawa_primary.sessions
        WHERE token_hash=${actor.sessionTokenHash} AND user_id=${actor.id}
        AND security_version=${actor.version} AND revoked_at IS NULL
        AND expires_at>clock_timestamp()
        AND last_seen_at>clock_timestamp()-interval '30 minutes' FOR KEY SHARE`;
      if (!live) throw new CloudhikeAuthError(401, "INVALID_SESSION");
    }
    await tx`SELECT set_config('request.jwt.claim.sub',${actor.id},true),set_config('request.jwt.claim.role',${trustedService ? "service_role" : "authenticated"},true),set_config('request.jwt.claims',${JSON.stringify({ sub: actor.id, role: trustedService ? "service_role" : "authenticated", email: actor.email })},true),set_config('afyadawa.rpc_definer',${trustedService ? "on" : "off"},true)`;
    const metadata = await sourceMetadata(db, tx);
    if (input.kind === "workspace") {
      const id = input.args?.["id"];
      const host = input.args?.["host"] ?? null;
      if (trustedService || typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) ||
          (host !== null && typeof host !== "string")) throw new Error("Invalid workspace request");
      for (const table of ["pharmacies", "pharmacy_memberships", "subscription_plans"])
        assertAuthenticatedTableGrant(metadata, table, "SELECT");
      for (const fn of ["is_platform_admin()", "business_access_snapshot(uuid)", "enterprise_configuration(uuid)"])
        assertAuthenticatedRpcGrant(metadata, fn);
      // One session check and one snapshot for the switcher, memberships and selected
      // business. Use the authenticated actor and the normal row policies throughout.
      const [snapshot] = await tx`
        WITH viewer AS MATERIALIZED (
          SELECT auth.uid() AS uid, public.is_platform_admin() AS admin,
                 ${id}::uuid AS requested, ${host}::text AS host
        ), memberships AS MATERIALIZED (
          SELECT m.pharmacy_id, m.role, m.branch_id, m.branch_ids
          FROM public.pharmacy_memberships m CROSS JOIN viewer v
          WHERE m.user_id=v.uid AND m.is_active IS NOT FALSE
            AND m.employment_status IS DISTINCT FROM 'inactive' AND NOT v.admin
        ), directory AS MATERIALIZED (
          SELECT p.id,p.name,p.business_subdomain,p.business_type,p.owner_id,p.city,p.status,
                 p.trial_ends_at,p.subscription_ends_at,p.created_at,
                 jsonb_build_object('account_type',p.settings->'account_type',
                   'business_category',p.settings->'business_category') AS settings,
                 jsonb_build_object('name',s.name,'slug',s.slug,'max_branches',s.max_branches,
                   'max_employees',s.max_employees) AS subscription_plans
          FROM public.pharmacies p LEFT JOIN public.subscription_plans s ON s.id=p.plan_id
          CROSS JOIN viewer v
          WHERE (v.host IS NULL OR p.business_subdomain=v.host)
            AND (p.owner_id=v.uid OR (v.admin AND p.id=v.requested)
                 OR p.id IN (SELECT pharmacy_id FROM memberships))
        )
        SELECT v.uid, v.admin,
          (SELECT coalesce(jsonb_agg(d ORDER BY d.created_at),'[]') FROM directory d) AS businesses,
          (SELECT coalesce(jsonb_agg(m),'[]') FROM memberships m) AS memberships,
          CASE WHEN target.id IS NOT NULL THEN public.business_access_snapshot(target.id) END AS access,
          CASE WHEN target.id IS NOT NULL THEN public.enterprise_configuration(target.id) END AS enterprise
        FROM viewer v LEFT JOIN directory target ON target.id=v.requested`;
      return { data: snapshot, error: null };
    }
    const params: unknown[] = [];
    const parameter = (v: unknown) => {
      params.push(v);
      return "$" + params.length;
    };
    let query: string;
    let resultType = "table";
    let ledger = false;
    if (input.kind === "rpc") {
      const args = input.args ?? {};
      const variants = metadata.functions.filter(
        (f) =>
          f.schema === "public" &&
          f.name === input.name &&
          !["trigger", "record"].includes(f.returnType),
      );
      const candidates = variants
        .map((f) => ({
          f,
          arguments: splitSelect(f.identityArguments).map((s) => {
            const m = /^([a-z_][a-z0-9_]*) (.+)$/i.exec(s);
            if (!m) throw new Error("Unsupported function signature");
            return { name: m[1]!, type: m[2]! };
          }),
        }))
        .filter((v) => Object.keys(args).every((k) => v.arguments.some((a) => a.name === k)));
      if (candidates.length !== 1) throw new Error("Unknown or ambiguous RPC");
      const { f, arguments: declared } = candidates[0]!;
      if (!trustedService) assertAuthenticatedRpcGrant(metadata, f.signature);
      else if (!f.privileges.some((p) => ["public", "service_role"].includes(p)))
        throw new Error("Service RPC permission denied");
      const importTimeout = bulkImportStatementTimeout(input);
      if (importTimeout !== null)
        await tx`SELECT set_config('statement_timeout',${String(importTimeout)},true)`;
      // This public configuration read originally depended on CloudHike Vault.
      // Native reminders read their public key from the native server config;
      // absence stays unconfigured rather than repeatedly querying a missing table.
      if (f.name === "shift_push_public_key" && Object.keys(args).length === 0) {
        const key =
          process.env["CLOUDHIKE_VAPID_PUBLIC_KEY"] ?? process.env["VAPID_PUBLIC_KEY"] ?? null;
        return { data: key, error: null };
      }
      const named = declared
        .filter((a) => Object.hasOwn(args, a.name))
        .map((a) => {
          if (!/^[a-z_][a-z0-9_ .\[\]]*$/i.test(a.type))
            throw new Error("Unsupported argument type");
          const json = ["json", "jsonb"].includes(a.type);
          const value = json ? JSON.stringify(args[a.name]) : args[a.name];
          return ident(a.name) + "=>" + parameter(value) + (json ? "::text" : "") + "::" + a.type;
        });
      resultType = f.returnType;
      ledger = !f.readOnly;
      query = `SELECT * FROM public.${ident(f.name)}(${named.join(",")})`;
    } else {
      const table = input.table ?? "";
      const operation = input.operation ?? "SELECT";
      if (!trustedService) {
        assertAuthenticatedTableGrant(metadata, table, operation);
        if (input.onConflict && !input.ignoreDuplicates) assertAuthenticatedTableGrant(metadata, table, "UPDATE");
      }
      else if (!metadata.tables.some((t) => t.schema === "public" && t.name === table))
        throw new Error("Unknown service table");
      const columns =
        await tx`SELECT attname FROM pg_attribute WHERE attrelid=${"public." + table}::regclass AND attnum>0 AND NOT attisdropped`;
      const known = new Set(columns.map((c) => c["attname"]));
      const relationship = (source: string, target: string, hint?: string) => {
        assertAuthenticatedTableGrant(metadata, target, "SELECT");
        const links = metadata.relationships.filter(
          (r) =>
            r.sourceSchema === "public" &&
            r.targetSchema === "public" &&
            (!hint || r.name === hint) &&
            ((r.sourceTable === source && r.targetTable === target) ||
              (r.targetTable === source && r.sourceTable === target)),
        );
        if (links.length !== 1) throw new Error("Ambiguous relationship");
        return links[0]!;
      };
      const col = (s: string) => {
        if (!known.has(s)) throw new Error("Unknown column");
        return "t0." + ident(s);
      };
      let foreignAlias = 0;
      const filter = (f: { column: string; op: string; value: unknown }, at?: string): string => {
        if (!at && f.column.includes(".")) {
          if (operation !== "SELECT") throw new Error("Related filters are read-only");
          const parts = f.column.split(".");
          if (parts.length !== 2) throw new Error("Unsupported related filter");
          const target = parts[0]!,
            field = parts[1]!,
            r = relationship(table, target),
            forward = r.sourceTable === table;
          const child = "f" + ++foreignAlias;
          const from = forward ? r.sourceColumns : r.targetColumns,
            to = forward ? r.targetColumns : r.sourceColumns;
          const join = from
            .map((c, i) => "t0." + ident(c) + "=" + child + "." + ident(to[i]!))
            .join(" AND ");
          return `EXISTS (SELECT 1 FROM public.${ident(target)} ${child} WHERE ${join} AND ${filter({ ...f, column: field }, child)})`;
        }
        const c = at ? at + "." + ident(f.column) : col(f.column);
        if (f.op.startsWith("not.")) return "NOT (" + filter({ ...f, op: f.op.slice(4) }, at) + ")";
        if (f.op === "is")
          return f.value === null
            ? c + " IS NULL"
            : c +
                " IS " +
                (f.value === true
                  ? "TRUE"
                  : f.value === false
                    ? "FALSE"
                    : (() => {
                        throw new Error("Invalid IS filter");
                      })());
        if (f.op === "in") {
          if (!Array.isArray(f.value) || f.value.length > 5000)
            throw new Error("Invalid IN filter");
          return f.value.length ? c + " IN (" + f.value.map(parameter).join(",") + ")" : "false";
        }
        const op = (
          {
            eq: "=",
            neq: "<>",
            gt: ">",
            gte: ">=",
            lt: "<",
            lte: "<=",
            like: "LIKE",
            ilike: "ILIKE",
          } as Record<string, string>
        )[f.op];
        if (!op) throw new Error("Unsupported filter");
        return c + " " + op + " " + parameter(f.value);
      };
      const filters = (input.filters ?? []).map((f) => filter(f));
      if (input.or?.length) filters.push("(" + input.or.map((f) => filter(f)).join(" OR ") + ")");
      const innerRequired: string[] = [];
      const where = () => {
        const all = [...filters, ...innerRequired];
        return all.length ? " WHERE " + all.join(" AND ") : "";
      };
      let alias = 0;
      function projection(table: string, selection: string, parent: string, depth = 0): string {
        if (depth > 3 || selection.length > 5000) throw new Error("Projection too deep");
        const parts = splitSelect(selection);
        const fields: string[] = [];
        let all = false;
        for (const token of parts) {
          if (token === "*") {
            all = true;
            continue;
          }
          const relation = /^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)(?:!([a-z_][a-z0-9_]*))?\((.*)\)$/i.exec(token);
          if (relation) {
            const target = relation[2]!,
              hint = relation[3] === "inner" ? undefined : relation[3];
            const r = relationship(table, target, hint),
              forward = r.sourceTable === table,
              child = "t" + ++alias;
            const from = forward ? r.sourceColumns : r.targetColumns,
              to = forward ? r.targetColumns : r.sourceColumns;
            const condition = from
              .map((c, i) => parent + "." + ident(c) + "=" + child + "." + ident(to[i]!))
              .join(" AND ");
            const value = projection(target, relation[4]!, child, depth + 1);
            if (relation[3] === "inner") {
              if (depth !== 0) throw new Error("Nested inner relation is not supported");
              innerRequired.push(
                `EXISTS (SELECT 1 FROM public.${ident(target)} ${child} WHERE ${condition})`,
              );
            }
            fields.push(
              literal(relation[1] ?? target),
              forward
                ? `(SELECT ${value} FROM public.${ident(target)} ${child} WHERE ${condition} LIMIT 1)`
                : `(SELECT coalesce(jsonb_agg(${value}),'[]') FROM public.${ident(target)} ${child} WHERE ${condition})`,
            );
          } else {
            const m = /^(?:([a-z_][a-z0-9_]*):)?([a-z_][a-z0-9_]*)$/i.exec(token);
            if (!m) throw new Error("Unsupported projection");
            fields.push(literal(m[1] ?? m[2]!), parent + "." + ident(m[2]!));
          }
        }
        return (
          (all ? `to_jsonb(${parent})` : `'{}'::jsonb`) +
          (fields.length ? " || jsonb_build_object(" + fields.join(",") + ")" : "")
        );
      }
      if (operation === "SELECT") {
        const from = input.from ?? 0,
          to = input.to ?? from + 999;
        if (
          !Number.isInteger(from) ||
          !Number.isInteger(to) ||
          from < 0 ||
          to < from ||
          to - from > 999
        )
          throw new Error("Invalid range");
        const order = (input.orders ?? []).map(
          (o) => col(o.column) + (o.ascending ? " ASC" : " DESC"),
        );
        const selected = projection(table, input.select ?? "*", "t0");
        query = input.head
          ? `SELECT count(*)::int AS total_count FROM public.${ident(table)} t0${where()}`
          : `SELECT ${selected} AS record${input.count ? ",count(*) OVER()::int AS total_count" : ""} FROM public.${ident(table)} t0${where()}${order.length ? " ORDER BY " + order.join(",") : ""} OFFSET ${parameter(from)} LIMIT ${parameter(to - from + 1)}`;
      } else {
        if (
          [
            "products",
            "inventory_batches",
            "sales",
            "sale_items",
            "payments",
            "stock_movements",
            "wholesale_orders",
            "wholesale_order_items",
            "user_roles",
            "pharmacy_memberships",
          ].includes(table)
        )
          throw new Error("Use the existing transactional RPC for operational mutations");
        if (operation === "DELETE") {
          if (!filters.length) throw new Error("A record filter is required");
          query = `DELETE FROM public.${ident(table)} t0${where()} RETURNING to_jsonb(t0) AS record`;
        } else {
          const values = Array.isArray(input.values) ? input.values : [input.values];
          if (!values.length || values.some((v) => !v || typeof v !== "object"))
            throw new Error("Row values required");
          const keys = [...new Set(values.flatMap((v) => Object.keys(v!)))];
          if (!keys.length || keys.some((k) => !known.has(k)))
            throw new Error("Unknown mutation column");
          const json = parameter(JSON.stringify(values));
          if (operation === "INSERT") {
            let conflict = "";
            if (input.onConflict) {
              const primary = input.onConflict.length ? input.onConflict : (await tx`select a.attname from pg_index i cross join lateral unnest(i.indkey) with ordinality k(attnum,n) join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum where i.indrelid=${'public.'+table}::regclass and i.indisprimary order by k.n`).map(r=>String(r['attname']));
              if (!primary.length || primary.some(k=>!known.has(k))) throw new Error("Invalid conflict columns");
              const updates=keys.filter(k=>!primary.includes(k));
              conflict=` ON CONFLICT (${primary.map(ident).join(',')}) DO `+(input.ignoreDuplicates||!updates.length?'NOTHING':'UPDATE SET '+updates.map(k=>`${ident(k)}=excluded.${ident(k)}`).join(','));
            }
            query = `INSERT INTO public.${ident(table)} AS t0 (${keys.map(ident).join(",")}) SELECT ${keys.map(ident).join(",")} FROM jsonb_populate_recordset(NULL::public.${ident(table)},${json}::text::jsonb)${conflict} RETURNING to_jsonb(t0) AS record`;
          }
          else if (operation === "UPDATE") {
            if (values.length !== 1 || !filters.length)
              throw new Error("A record filter is required");
            query = `UPDATE public.${ident(table)} t0 SET ${keys.map((k) => `${ident(k)}=(SELECT ${ident(k)} FROM jsonb_populate_recordset(NULL::public.${ident(table)},${json}::text::jsonb))`).join(",")}${where()} RETURNING to_jsonb(t0) AS record`;
          } else throw new Error("Unsupported mutation");
        }
        ledger = true;
      }
    }
    const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    // The same request key cannot replay a different charge or import, and the
    // ledger commits in the SAME transaction as the stock/sale operation.
    if (ledger) {
      const [prior] =
        await tx`INSERT INTO afyadawa_primary.operation_keys(user_id,request_id,request_hash) VALUES(${actor.id},${input.requestId},${digest}) ON CONFLICT(user_id,request_id) DO UPDATE SET request_hash=afyadawa_primary.operation_keys.request_hash RETURNING request_hash,result`;
      if (prior?.["request_hash"] !== digest)
        throw new Error("Request key already used for different data");
      if (prior?.["result"] !== null) return prior?.["result"];
    }
    // Keep device attribution outside the hashed RPC payload. A committed receipt
    // must remain replayable after its shift ends, even when the response was lost.
    const expectedShift = input.kind === "rpc" && input.name === "sync_offline_operation" &&
      input.args?.["_kind"] === "sale" ? input.offline?.shiftId : null;
    const previousReceipt = expectedShift ? (await tx`SELECT
      set_config('afyadawa.expected_shift',${expectedShift}::uuid::text,true),
      set_config('afyadawa.receipt_time',${String(input.args?.["_captured_at"])},true),
      set_config('afyadawa.settled_shift','',true),
      EXISTS(SELECT 1 FROM public.offline_operations
        WHERE id=${String(input.args?.["_id"])}::uuid AND user_id=${actor.id}) AS recorded`)[0] : null;
    const rows = await performanceSpan('db.execute', () => tx.unsafe(query, params as postgres.ParameterOrJSON<never>[]));
    if (expectedShift && !previousReceipt?.["recorded"]) {
      // create_sale locks the assigned shift until this transaction ends. A
      // mismatch rolls back the sale, stock, payment and both receipt records.
      const [current] = await tx`SELECT public.my_open_shift()->'shift' AS shift,
        current_setting('afyadawa.settled_shift',true) AS settled`;
      const shift = current?.["shift"];
      if (current?.["settled"] !== expectedShift &&
          (shift?.id !== expectedShift || shift?.user_id !== actor.id ||
          shift?.pharmacy_id !== input.args?.["_pharmacy"] || shift?.branch_id !== input.args?.["_branch"]))
        throw Object.assign(new Error("The original shift is no longer active. Ask a manager to reconcile this receipt."), { code: "P0001" });
    }
    let data: unknown =
      input.kind === "table"
        ? rows.map((r) => r["record"])
        : resultType.startsWith("TABLE(")
          ? rows
          : resultType.startsWith("SETOF ")
            ? rows.map((r) => (Object.keys(r).length === 1 ? r[Object.keys(r)[0]!] : r))
            : (rows[0]?.[Object.keys(rows[0] ?? {})[0]!] ?? null);
    if (input.single || input.maybe) {
      const list = data as unknown[];
      if (list.length > 1 || (!list.length && !input.maybe)) throw new Error("Expected one record");
      data = list[0] ?? null;
    }
    const result = {
      data: input.head ? null : data,
      error: null,
      ...(input.count ? { count: Number(rows[0]?.["total_count"] ?? 0) } : {}),
    };
    if (ledger)
      await tx`UPDATE afyadawa_primary.operation_keys SET result=${tx.json(result)} WHERE user_id=${actor.id} AND request_id=${input.requestId}`;
    return result;
  });
}
