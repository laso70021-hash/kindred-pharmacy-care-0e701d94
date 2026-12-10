import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {readArchive,cutoverRoot} from './cutover-archive.mjs';
const env=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
if(![env.DATABASE_URL,env.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL))throw Error('Verified production required');
const db=postgres(process.env.CLOUDHIKE_DIRECT_URL,{max:1,prepare:false,onnotice(){}}),q=s=>'"'+s.replaceAll('"','""')+'"';
const catalog=JSON.parse(await readFile(cutoverRoot+'source-catalog.json.local','utf8'));
const backup=await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest');
const baseline=new Map(backup.records.map(t=>[t.name,t.rows]));
const privateTables=['datamap_verified_originals','marketplace_order_requests','stock_request_keys','wholesale_cost_snapshots'];
const tables=catalog.filter(t=>t.schema==='public'||t.schema==='afyadawa_private'&&privateTables.includes(t.table_name));
const report={createdAt:new Date().toISOString(),tables:[],conflicts:[],missingTables:[]};
try{await db.begin('isolation level repeatable read read only',async tx=>{
 await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('statement_timeout','120000',true)`;
 const [state]=await tx`select current_database() db,runtime_environment from afyadawa_primary.workspace_state where singleton`;
 if(state.db!=='p_512efc20c56c'||state.runtime_environment!=='production')throw Error('Wrong production');
 for(const t of tables){
  const name=t.schema+'.'+t.table_name,relation=q(t.schema)+'.'+q(t.table_name);
  if(!(await tx`select to_regclass(${name}) present`)[0].present){report.missingTables.push(name);continue;}
  const source=await readArchive(cutoverRoot+'exact-source-'+t.schema+'-'+t.table_name+'.json.local.enc');
  const base=baseline.get('supabase_mirror.'+t.table_name)||[];
  const key=alias=>`jsonb_build_array(${t.primary_keys.map(k=>alias+'->'+"'"+k+"'").join(',')})`;
  const cols=t.columns.map(c=>c.name);
  const query=`with src as(select value::jsonb row from jsonb_array_elements_text($1::text::jsonb)),base as(select value::jsonb row from jsonb_array_elements_text($2::text::jsonb)),native as(select to_jsonb(n) row from ${relation} n),joined as(select ${key('s.row')} key,s.row s,b.row b,n.row n from src s left join base b on ${key('s.row')}=${key('b.row')} left join native n on ${key('s.row')}=${key('n.row')}),fields as(select j.*,k field,s->k sv,b->k bv,n->k nv from joined j cross join unnest($3::text[]) k),conflicts as(select key,field from fields where n is not null and (s->field) is distinct from (b->field) and (n->field) is distinct from (b->field) and (s->field) is distinct from (n->field) and field not in('updated_at','last_sign_in_at','last_accessed_at')) select jsonb_build_object('source',(select count(*) from src),'baseline',(select count(*) from base),'native',(select count(*) from native),'sourceNew',(select count(*) from joined where b is null and n is null),'nativeDeleted',(select count(*) from joined where b is not null and n is null),'changedSource',(select count(*) from joined where s is distinct from b),'conflicts',coalesce((select jsonb_agg(jsonb_build_object('key',key,'field',field)) from conflicts),'[]')) summary`;
  const [r]=await tx.unsafe(query,[JSON.stringify(source.rows),JSON.stringify(base),cols]);
  report.tables.push({name,...r.summary});for(const c of r.summary.conflicts)report.conflicts.push({table:name,...c});
 }
});
await writeFile(cutoverRoot+'reconciliation-analysis.json.local',JSON.stringify(report,null,2),{mode:0o600});
console.log(JSON.stringify({tables:report.tables.length,missing:report.missingTables,conflictFields:report.conflicts.length,conflicts:Object.entries(Object.groupBy(report.conflicts,c=>c.table+'.'+c.field)).map(([field,rows])=>({field,count:rows.length})),changed:report.tables.filter(t=>t.changedSource||t.nativeDeleted).map(({name,source,native,sourceNew,nativeDeleted,changedSource})=>({name,source,native,sourceNew,nativeDeleted,changedSource}))}));
}finally{await db.end({timeout:2})}

