import postgres from 'postgres';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { compileScalarPermissionDefiner } from '../src/lib/cloudhike-definer.ts';

const target = process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if (!target || process.env.CLOUDHIKE_AUTH_DEVELOPMENT !== '1') throw new Error('Explicit CloudHike development target required');
if (target === process.env.CLOUDHIKE_DATABASE_URL || target === process.env.CLOUDHIKE_DIRECT_URL) throw new Error('Production target refused');
const db = postgres(target, { max: 1, prepare: false, connect_timeout: 15, connection: { statement_timeout: 60000 }, onnotice() {} });
const rpcNames = ['procurement_snapshot','save_procurement_draft','submit_procurement_request','review_procurement_request','send_procurement_supplier'];
try {
  const [marker] = await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if (marker?.runtime_environment !== 'development') throw new Error('Development database marker required');
  const available = (await readdir('cloudhike/migrations')).filter(f => /^(?:00(?:3[3-9]|[4-9][0-9])|0[1-9][0-9]{2})_[a-z0-9_]+\.sql$/.test(f)).sort();
  const requested = process.argv.slice(2);
  if (requested.some(file=>!available.includes(file))) throw new Error('Unknown feature migration requested');
  const files = requested.length ? available.filter(file=>requested.includes(file)) : available;
  const branchCatalogues = '0158_branch_owned_product_catalogues.sql';
  const legacyScopeCompat = '0159_branch_catalogue_legacy_scope_compat.sql';
  const branchIndex = files.indexOf(branchCatalogues);
  const compatIndex = files.indexOf(legacyScopeCompat);
  if (branchIndex >= 0 && compatIndex > branchIndex) {
    files.splice(compatIndex, 1);
    files.splice(branchIndex, 0, legacyScopeCompat);
  }
  for (const file of files) {
    const source = await readFile('cloudhike/migrations/' + file, 'utf8');
    const hash = createHash('sha256').update(source).digest('hex');
    await db.begin(async tx => {
      await tx`select pg_advisory_xact_lock(hashtext('afyadawa-feature-migrations'))`;
      if (file === legacyScopeCompat) {
        const [catalogueMigration] = await tx`select sha256 from afyadawa_primary.extension_migrations where name=${branchCatalogues}`;
        if (catalogueMigration) {
          const catalogueBytes = await readFile('cloudhike/migrations/' + branchCatalogues);
          if (catalogueMigration.sha256 !== createHash('sha256').update(catalogueBytes).digest('hex'))
            throw new Error('Applied migration bytes changed: ' + branchCatalogues);
          const finalScope = "CASE WHEN _module='products' THEN coalesce(try_uuid(_row->>'branch_id'),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>'branch_code')) LIMIT 1)) WHEN _module='batches' OR (_module='categories' AND nullif(btrim(_row->>'branch_code'),'') IS NOT NULL) THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>'branch_code')) LIMIT 1) ELSE NULL END";
          const [scope] = await tx`select position(${finalScope} in pg_get_functiondef(to_regprocedure(format('afyadawa_auth_impl.%I(uuid,text,jsonb,uuid)',split_part(split_part(pg_get_functiondef('public.save_business_entry(uuid,text,jsonb,uuid)'::regprocedure),'afyadawa_auth_impl.',2),'(',1))))) > 0 as ready`;
          if (!scope?.ready) throw new Error('Branch catalogue migration is recorded but its save permission scope is missing');
          const [priorCompat] = await tx`select sha256 from afyadawa_primary.extension_migrations where name=${file}`;
          if (priorCompat) {
            if (priorCompat.sha256 !== hash) throw new Error('Applied migration bytes changed: ' + file);
            return;
          }
          await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${file},${hash})`;
          return;
        }
      }
      const [prior] = await tx`select sha256 from afyadawa_primary.extension_migrations where name=${file}`;
      if (prior) { if (prior.sha256 !== hash) throw new Error('Applied migration bytes changed: ' + file); return; }
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      await tx.unsafe(source);
      if (file.startsWith('0033_')) {
        const functions = await tx`select proname name,n.nspname schema,pg_get_function_arguments(p.oid) arguments,pg_get_function_identity_arguments(p.oid) as "identityArguments",pg_get_function_result(p.oid) as "returnType",pg_get_functiondef(p.oid) definition,prosecdef as "securityDefiner" from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname=any(${rpcNames})`;
        for (const f of functions) {
          const compiled = compileScalarPermissionDefiner(f, 'native_' + f.name);
          await tx.unsafe(compiled.implementation);
          await tx.unsafe(compiled.wrapper);
        }
        await tx`update afyadawa_primary.source_metadata set document=jsonb_set(document,'{functions}',
          (select coalesce(jsonb_agg(f),'[]') from jsonb_array_elements(document->'functions') f where not(f->>'name'=any(${rpcNames}))) ||
          (select jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=any(${rpcNames}))) where singleton`;
      }
      await tx`insert into afyadawa_primary.extension_migrations(name,sha256) values(${file},${hash})`;
    });
    console.log('Verified CloudHike development migration: ' + file);
  }
} catch (error) {
  console.error(JSON.stringify({ code: error.code ?? 'MIGRATION_FAILED', message: error.message }));
  process.exitCode = 1;
} finally { await db.end({ timeout: 2 }); }
