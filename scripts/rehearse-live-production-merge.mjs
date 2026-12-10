// Read source archives only; rehearse the exact merge in one rollback transaction.
import postgres from 'postgres';import{readFile,writeFile}from'node:fs/promises';import{parseEnv}from'node:util';import{cutoverRoot,readArchive,sha256}from'./cutover-archive.mjs';
import{mergeLiveIdentities}from'./merge-live-production-identities.mjs';
import{mergeLiveFiles}from'./merge-live-production-files.mjs';
const e=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));if(![e.DATABASE_URL,e.DIRECT_URL].includes(process.env.CLOUDHIKE_DIRECT_URL))throw Error('Verified production only');
const db=postgres(process.env.CLOUDHIKE_DIRECT_URL,{max:1,prepare:false,onnotice(){}}),q=s=>'"'+s.replaceAll('"','""')+'"';
const b=await readArchive(cutoverRoot+'native-production-before.json.enc',cutoverRoot+'native-production-before.manifest'),baseline=new Map(b.records.map(t=>[t.name,t.rows]));
const cat=JSON.parse(await readFile(cutoverRoot+'source-catalog.json.local','utf8')),privateTables=['datamap_verified_originals','marketplace_order_requests','stock_request_keys','wholesale_cost_snapshots'];
const tables=cat.filter(t=>(t.schema==='public'&&t.table_name!=='ai_report_lock')||(t.schema==='afyadawa_private'&&privateTables.includes(t.table_name)));
const source=[];for(const t of tables){const capture=await readArchive(cutoverRoot+'exact-source-'+t.schema+'-'+t.table_name+'.json.local.enc');source.push({name:t.schema+'.'+t.table_name,keys:t.primary_keys,rows:capture.rows,sourceHash:capture.sourceHash});}
const apply=process.argv.includes('--apply'),scriptHash=sha256((await Promise.all(['scripts/rehearse-live-production-merge.mjs','scripts/merge-live-production-identities.mjs','scripts/merge-live-production-files.mjs'].map(p=>readFile(p)))).map(b=>b.toString('utf8')).join('\n'));
if(apply){const rehearsal=JSON.parse(await readFile(cutoverRoot+'merge-rehearsal-progress.json.local','utf8'));if(!rehearsal.verified||!rehearsal.rollbackOnly||rehearsal.scriptHash!==scriptHash||JSON.stringify(rehearsal.sourceHashes)!==JSON.stringify(source.map(s=>({name:s.name,hash:s.sourceHash}))))throw Error('Matching verified merge rehearsal required');}
const evidence=JSON.parse(await readFile(cutoverRoot+'merge-evidence-verification.json.local','utf8'));if(evidence.unexplainedStockDeltas.length)throw Error('Unexplained source stock changes');
const remote=JSON.parse(await readFile(cutoverRoot+'remote-backups.json.local','utf8'));if(!remote.verified||remote.files.length!==114||remote.anonymousStatus!==403)throw Error('Verified private remote backups required');
let report;
try{await db.begin(async tx=>{
 await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('statement_timeout','120000',true),set_config('idle_in_transaction_session_timeout','0',true),pg_advisory_xact_lock(hashtext('afyadawa-production-native-cutover'))`;
 const [state]=await tx`select current_database() db,runtime_environment from afyadawa_primary.workspace_state where singleton`;if(state.db!=='p_512efc20c56c'||state.runtime_environment!=='production')throw Error('Wrong target');
 if((await tx`select to_regclass('afyadawa_primary.live_source_merges') present`)[0].present&&(await tx`select count(*)::int n from afyadawa_primary.live_source_merges`)[0].n)throw Error('Initial reconciliation already committed; use a separately rehearsed incremental tail merge');
 await tx.unsafe('lock table '+[...source.map(t=>t.name),'auth.users','afyadawa_primary.credentials','afyadawa_primary.google_identities','afyadawa_primary.sessions','afyadawa_primary.file_links','storage.buckets','storage.objects'].sort().map(n=>n.split('.').map(q).join('.')).join(',')+' in share row exclusive mode');
 await tx.unsafe(`create temp table cutover_input(kind text,name text,key jsonb,row jsonb,primary key(kind,name,key)) on commit drop;create temp table cutover_plan(name text,key jsonb,before_row jsonb,after_row jsonb,primary key(name,key)) on commit drop;`).simple();
 for(let i=0;i<source.length;i+=10){const docs=source.slice(i,i+10).map(t=>({...t,baseline:baseline.get('supabase_mirror.'+t.name.split('.')[1])||[]}));
  await tx.unsafe(`insert into cutover_input select kind,d->>'name',(select jsonb_agg(r->k order by ord) from jsonb_array_elements_text(d->'keys') with ordinality x(k,ord)),r from jsonb_array_elements($1::text::jsonb) d cross join lateral(values('source',d->'rows'),('base',d->'baseline')) kinds(kind,rows) cross join lateral jsonb_array_elements_text(rows) rr(v) cross join lateral(select v::jsonb r) parsed`,[JSON.stringify(docs)]);
 }
 const metadata=await tx`select n.nspname schema,c.relname name,a.attname column_name,a.attgenerated generated,a.attidentity identity,pg_get_expr(d.adbin,d.adrelid) default_expr from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attnum>0 and not a.attisdropped and n.nspname in('public','afyadawa_private') and c.relkind='r' order by n.nspname,c.relname,a.attnum`;
 const native=[];for(let i=0;i<source.length;i+=12){const batch=source.slice(i,i+12);native.push(...await tx.unsafe(batch.map(t=>`select '${t.name}' name,coalesce(jsonb_agg(to_jsonb(n)::text),'[]') rows from ${t.name.split('.').map(q).join('.')} n`).join(' union all ')));}
 for(let i=0;i<native.length;i+=10){const docs=native.slice(i,i+10).map(t=>({...t,keys:source.find(s=>s.name===t.name).keys}));await tx.unsafe(`insert into cutover_input select 'native',d->>'name',(select jsonb_agg(r->k order by ord) from jsonb_array_elements_text(d->'keys') with ordinality x(k,ord)),r from jsonb_array_elements($1::text::jsonb) d cross join lateral jsonb_array_elements_text(d->'rows') rr(v) cross join lateral(select v::jsonb r) parsed`,[JSON.stringify(docs)]);}
 await tx.unsafe(`create function pg_temp.merge_cutover(name text,s jsonb,b jsonb,n jsonb) returns jsonb language plpgsql as $$ declare result jsonb:=coalesce(n,'{}');f text;sv jsonb;bv jsonb;nv jsonb;begin
 if n is null and b is not null then return null;end if;
 if n is null then return s;end if;
 for f,sv in select * from jsonb_each(s) loop
 bv:=b->f;nv:=n->f;
 if name='public.inventory_batches' and f='quantity' and b is not null and sv is distinct from bv then
 result:=jsonb_set(result,array[f],to_jsonb((nv#>>'{}')::numeric+(sv#>>'{}')::numeric-(bv#>>'{}')::numeric));
 elsif sv is not distinct from bv or sv is not distinct from nv then null;
 elsif nv is not distinct from bv or not n ? f then result:=jsonb_set(result,array[f],sv);
 elsif f in('updated_at','last_sign_in_at','last_accessed_at') then result:=jsonb_set(result,array[f],to_jsonb(greatest((sv#>>'{}')::timestamptz,(nv#>>'{}')::timestamptz)));
 elsif name='public.shift_schedule_reminders' and f in('status','notification_id','sent_at') then null;
 elsif name='public.products' and f='selling_price' and (s->>'updated_at')::timestamptz>(n->>'updated_at')::timestamptz then result:=jsonb_set(result,array[f],sv);
 elsif name='public.wholesale_orders' and f='status' and (s->>'reviewed_at')::timestamptz>(n->>'reviewed_at')::timestamptz then result:=jsonb_set(result,array[f],sv);
 else raise exception 'Unresolved merge conflict %.% key %',name,f,s->>'id';end if;end loop;return result;end $$;
 insert into cutover_plan select s.name,s.key,n.row,pg_temp.merge_cutover(s.name,s.row,b.row,n.row) from cutover_input s left join cutover_input b on b.kind='base' and b.name=s.name and b.key=s.key left join cutover_input n on n.kind='native' and n.name=s.name and n.key=s.key where s.kind='source';`).simple();
 // Do not reintroduce dependent records of the previously removed demo order.
 await tx`delete from cutover_plan where before_row is null and (after_row->>'order_id'='dc20fa8e-1fca-43c0-963d-a6d46f210d9d' or after_row->>'item_id' in(select row->>'id' from cutover_input where kind='source' and name='public.wholesale_order_items' and row->>'order_id'='dc20fa8e-1fca-43c0-963d-a6d46f210d9d'))`;
 // Route newly imported stock references to an existing canonical identity.
 for(const [table,field]of [['inventory_batches','product_id'],['stock_movements','product_id'],['stock_transfer_items','product_id'],['wholesale_order_items','supplier_product_id'],['procurement_request_items','product_id'],['procurement_request_items','supplier_product_id']])await tx.unsafe(`update cutover_plan x set after_row=jsonb_set(after_row,array['${field}'],to_jsonb(p.merged_into::text)) from public.products p where x.name='public.${table}' and p.id::text=x.after_row->>'${field}' and p.merged_into is not null`);
 const constraints=await tx`select n.nspname schema,c.relname table_name,k.conname name,k.condeferrable deferred,k.condeferred initially_deferred from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where k.contype='f' and n.nspname in('public','afyadawa_private','auth','storage','afyadawa_primary')`;
 const triggers=await tx`select n.nspname schema,c.relname table_name,t.tgname name,t.tgenabled enabled from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in('public','afyadawa_private')`;
 await tx.unsafe(constraints.filter(c=>!c.deferred).map(c=>`alter table ${q(c.schema)}.${q(c.table_name)} alter constraint ${q(c.name)} deferrable initially deferred;`).join('\n')+' set constraints all deferred;').simple();
 await tx.unsafe(triggers.filter(t=>t.enabled!=='D'&&t.name!=='pharmacy_business_subdomain').map(t=>`alter table ${q(t.schema)}.${q(t.table_name)} disable trigger ${q(t.name)};`).join('\n')).simple();
 const actions=[];
 for(const t of source){const name=t.name,relation=name.split('.').map(q).join('.'),cols=metadata.filter(c=>c.schema+'.'+c.name===name&&!c.generated&&!c.identity);
  const defaults='jsonb_build_object('+cols.filter(c=>c.default_expr).map(c=>`'${c.column_name}',case when p.after_row ? '${c.column_name}' then p.after_row->'${c.column_name}' else to_jsonb(${c.default_expr}) end`).join(',')+')';
  const [action]=await tx.unsafe(`select count(*) filter(where before_row is null and after_row is not null)::int added,count(*) filter(where before_row is not null and after_row is distinct from before_row)::int updated,count(*) filter(where after_row is null)::int retained_deletions from cutover_plan where name=$1`,[name]);
  actions.push({name,...action});
  if(action.added||action.updated){const colnames=cols.map(c=>q(c.column_name));
   if(action.updated)await tx.unsafe(`update ${relation} dest set ${cols.filter(c=>!t.keys.includes(c.column_name)).map(c=>`${q(c.column_name)}=r.${q(c.column_name)}`).join(',')} from cutover_plan p cross join lateral jsonb_populate_record(null::${relation},p.after_row) r where p.name=$1 and p.before_row is not null and p.after_row is not null and p.after_row is distinct from p.before_row and ${t.keys.map(k=>`dest.${q(k)}=r.${q(k)}`).join(' and ')}`,[name]);
   if(action.added)await tx.unsafe(`insert into ${relation} (${colnames.join(',')}) select ${colnames.map(c=>'r.'+c).join(',')} from cutover_plan p cross join lateral jsonb_populate_record(null::${relation},${defaults}||p.after_row) r where p.name=$1 and p.after_row is not null and p.before_row is null`,[name]);
  }
 }
 const identities=await mergeLiveIdentities(tx),files=await mergeLiveFiles(tx);
 await tx`set constraints all immediate`;
 await tx.unsafe(triggers.filter(t=>t.enabled!=='D'&&t.name!=='pharmacy_business_subdomain').map(t=>`alter table ${q(t.schema)}.${q(t.table_name)} ${t.enabled==='R'?'enable replica':t.enabled==='A'?'enable always':'enable'} trigger ${q(t.name)};`).join('\n')).simple();
 await tx.unsafe(constraints.filter(c=>!c.deferred).map(c=>`alter table ${q(c.schema)}.${q(c.table_name)} alter constraint ${q(c.name)} not deferrable initially immediate;`).join('\n')).simple();
 const preservation=[];for(let i=0;i<source.length;i+=12){const batch=source.slice(i,i+12);preservation.push(...await tx.unsafe(batch.map(t=>`select '${t.name}' name,count(*)::int rows from ${t.name.split('.').map(q).join('.')}`).join(' union all ')));}
 for(const p of preservation){const before=native.find(t=>t.name===p.name).rows.length,action=actions.find(a=>a.name===p.name);if(p.rows!==before+action.added)throw Error('Record preservation count mismatch: '+p.name);}
 const [totals]=await tx`select (select count(*)::int from pharmacies) businesses,(select count(*)::int from auth.users) accounts,(select count(*)::int from sales) sales,(select sum(total)::text from sales) sales_total,(select count(*)::int from products) products,(select sum(quantity)::text from inventory_batches) stock_quantity`;
 const [shape]=await tx`select (select count(*) from pharmacies where business_subdomain is null) missing_addresses,(select count(*) from afyadawa_primary.credentials c left join auth.users u on u.id=c.user_id where u.id is null) orphan_credentials`;
 if(Number(shape.missing_addresses)||Number(shape.orphan_credentials))throw Error('Address or credential preservation failed');
 const [financial]=await tx`select (select coalesce(sum((row->>'total')::numeric),0) from cutover_input where kind='native' and name='public.sales')+(select coalesce(sum((after_row->>'total')::numeric),0) from cutover_plan where name='public.sales' and before_row is null and after_row is not null) expected_sales_total,(select coalesce(sum(total),0) from sales) actual_sales_total`;
 if(financial.expected_sales_total!==financial.actual_sales_total)throw Error('Sales financial preservation failed');
 report={rollbackOnly:!apply,verified:true,scriptHash,actions,identities,files,totals,preservation,sourceHashes:source.map(s=>({name:s.name,hash:s.sourceHash}))};
 await tx`create table if not exists afyadawa_primary.live_source_merges(id text primary key,evidence jsonb not null,created_at timestamptz not null default clock_timestamp())`;
 await tx`revoke all on afyadawa_primary.live_source_merges from public`;
 await tx`insert into afyadawa_primary.live_source_merges(id,evidence) values(${sha256(JSON.stringify(report.sourceHashes))},${tx.json(report)})`;
 await writeFile(cutoverRoot+(apply?'merge-commit-evidence':'merge-rehearsal-progress')+'.json.local',JSON.stringify(report,null,2),{mode:0o600});
 if(!apply)throw Object.assign(Error('REHEARSAL_ROLLBACK'),{verifiedRollback:true});
}).catch(error=>{if(!error.verifiedRollback)throw error});console.log(JSON.stringify({rollbackOnly:report.rollbackOnly,verified:report.verified,totals:report.totals,identities:report.identities,files:report.files}));
}catch(error){console.error(JSON.stringify({code:error.code,message:error.message,table:error.table,constraint:error.constraint}));process.exitCode=1}finally{await db.end({timeout:2})}
