import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
const service=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
const url=process.env.CLOUDHIKE_DIRECT_URL;
if(![service.DATABASE_URL,service.DIRECT_URL].includes(url))throw new Error('Required production target');
const db=postgres(url,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const quote=s=>'"'+s.replaceAll('"','""')+'"';
try{
 const report=await db.begin('isolation level repeatable read read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [state]=await tx`select current_database() database,g.mode,g.source_project,w.runtime_environment,w.operational_ready from afyadawa_primary.migration_state g cross join afyadawa_primary.workspace_state w where g.singleton and w.singleton`;
  if(state.database!=='p_512efc20c56c'||state.runtime_environment!=='production')throw new Error('Wrong database');
  const tables=await tx`select n.nspname schema,c.relname name from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and n.nspname in ('public','auth','storage','afyadawa_primary','afyadawa_mirror','supabase_mirror','supabase_mirror_auth','supabase_mirror_storage') order by n.nspname,c.relname`;
  const counts={};for(const t of tables){const [r]=await tx.unsafe('select count(*)::int n from '+quote(t.schema)+'.'+quote(t.name));counts[t.schema+'.'+t.name]=r.n;}
  const migrations=await tx`select name,sha256 from afyadawa_primary.extension_migrations order by name`;
  const [mirror]=await tx`select completed_at,captured_at,pending_events,schema_version from afyadawa_mirror.control where singleton`;
  return{capturedAt:new Date().toISOString(),state,counts,migrations,mirror};
 });
 await writeFile('tmp/live-cutover-audit.json.local',JSON.stringify(report,null,2),{mode:0o600});
 const keys=['auth.users','afyadawa_primary.credentials','afyadawa_primary.google_identities','public.pharmacies','public.branches','public.products','public.inventory_batches','public.sales','public.payments','public.wholesale_orders','storage.objects','afyadawa_primary.file_links','supabase_mirror_auth.users'];
 console.log(JSON.stringify({state:report.state,counts:Object.fromEntries(keys.map(k=>[k,report.counts[k]])),tables:Object.keys(report.counts).length,mirror:report.mirror,migrations:report.migrations.length,writeOperations:0}));
}finally{await db.end({timeout:2})}
