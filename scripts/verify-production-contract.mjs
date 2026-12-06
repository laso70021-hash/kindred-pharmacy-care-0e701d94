// Read-only audit of the entire inherited native contract, not only exercised screens.
import postgres from "postgres";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { stable } from "./production-reconciliation.mjs";
const native = JSON.parse(await readFile("tmp/production-schema-manifest.json.local", "utf8"));
const service = parseEnv(await readFile(".env.cloudhike.production.source", "utf8"));
assert.ok([service.DATABASE_URL, service.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL));
const db = postgres(process.env.CLOUDHIKE_DIRECT_URL, { max: 1, prepare: false });
try {
  await db.begin("read only", async (tx) => {
    assert.equal(
      (
        await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`
      )[0].runtime_environment,
      "production",
    );
    const tables =
      await tx`select c.oid::int,n.nspname schema,c.relname name,c.relrowsecurity rls,c.relforcerowsecurity force_rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname=any(${["public", "auth", "storage", "afyadawa_private", "afyadawa_primary"]})`;
    const names = new Map(tables.map((t) => [t.schema + "." + t.name, t]));
    const sourceNames = new Map(native.tables.map((t) => [t.oid, t.schema + "." + t.name]));
    for (const t of native.tables) {
      const actual = names.get(t.schema + "." + t.name);
      assert.ok(actual, "Missing " + t.schema + "." + t.name);
      assert.equal(actual.rls, t.rls);
      assert.equal(actual.force_rls, t.force_rls);
    }
    const actualIds = native.tables.map((t) => names.get(t.schema + "." + t.name).oid);
    const actualNames = new Map(tables.map((t) => [t.oid, t.schema + "." + t.name]));
    const functions =
      await tx`select p.oid::regprocedure::text signature,pg_get_functiondef(p.oid) definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind='f' and n.nspname=any(${["public", "auth", "storage", "afyadawa_private", "afyadawa_auth_impl", "afyadawa_primary"]})`;
    const definitions = new Map(functions.map((f) => [f.signature, f.definition]));
    for (const f of native.functions)
      assert.equal(definitions.get(f.signature), f.definition, "Function differs: " + f.signature);
    const columns =
      await tx`select a.attrelid::int table_oid,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,a.attidentity identity,pg_get_expr(d.adbin,d.adrelid) default_expr from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=any(${actualIds}::oid[]) and a.attnum>0 and not a.attisdropped`;
    const normalized = (rows, map) =>
      rows.map(({ table_oid, ...r }) => stable({ table: map.get(table_oid), ...r })).sort();
    assert.deepEqual(
      normalized(columns, actualNames),
      normalized(native.columns, sourceNames),
      "Column contract differs",
    );
    const constraints =
      await tx`select conrelid::int table_oid,conname name,contype type,pg_get_constraintdef(oid,true) definition from pg_constraint where conrelid=any(${actualIds}::oid[])`;
    assert.deepEqual(
      normalized(constraints, actualNames),
      normalized(native.constraints, sourceNames),
      "Constraint contract differs",
    );
    const triggers =
      await tx`select tgrelid::int table_oid,tgname name,tgenabled enabled,pg_get_triggerdef(oid,true) definition from pg_trigger where tgrelid=any(${actualIds}::oid[]) and not tgisinternal`;
    assert.deepEqual(
      normalized(triggers, actualNames),
      normalized(native.triggers, sourceNames),
      "Trigger contract differs",
    );
    const policies =
      await tx`select schemaname schema,tablename table_name,policyname name,permissive,roles,cmd,qual,with_check from pg_policies where schemaname=any(${["public", "auth", "storage", "afyadawa_private", "afyadawa_primary"]})`;
    assert.deepEqual(
      policies.map(stable).sort(),
      native.policies.map(stable).sort(),
      "RLS policy contract differs",
    );
    assert.equal(
      stable(
        (await tx`select document from afyadawa_primary.source_metadata where singleton`)[0]
          .document,
      ),
      stable(native.config),
    );
    const report = {
      production: true,
      readOnly: true,
      tables: native.tables.length,
      functions: native.functions.length,
      columns: native.columns.length,
      constraints: constraints.length,
      triggers: triggers.length,
      policies: policies.length,
      dispatchCatalogueVerified: true,
    };
    await writeFile("tmp/production-contract-verification.json.local", JSON.stringify(report));
    console.log(JSON.stringify(report));
  });
} finally {
  await db.end({ timeout: 1 });
}
