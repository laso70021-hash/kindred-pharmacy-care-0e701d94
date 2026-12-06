// One-time, explicit live-source data reconciliation. CloudHike is read-only;
// input snapshots come from the connected database tool, not the old replica.
import postgres from 'postgres';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
const apply=process.argv.includes('--apply');
if(process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw Error('Explicit development target required');
const url=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!url||url===process.env.CLOUDHIKE_DATABASE_URL||url===process.env.CLOUDHIKE_DIRECT_URL)throw Error('Production target refused');
const db=postgres(url,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:60000,lock_timeout:10000},onnotice(){}});
const files=['core','linked','procurement','history'];
const snapshots=(await Promise.all(files.map(f=>readFile(`tmp/live-today-${f}.json.local`,'utf8')))).flatMap(JSON.parse);
const q=s=>{if(!/^[a-z_][a-z0-9_]*$/i.test(s))throw Error('Invalid identifier');return '"'+s+'"';};
const qualified=kind=>{const parts=kind.includes('.')?kind.split('.'):['public',kind];if(!['public','afyadawa_private'].includes(parts[0])||parts.length!==2)throw Error('Invalid schema');return parts.map(q).join('.');};
const canonical=v=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
const nativeMoves=snapshots.filter(r=>r.kind==='stock_movements').map(r=>r.row.id);
const sourceEventTimes=new Map();
for(const r of snapshots.filter(r=>r.kind==='wholesale_order_events'))sourceEventTimes.set(r.row.order_id,Math.max(sourceEventTimes.get(r.row.order_id)??0,Date.parse(r.row.created_at)));
const rows=new Map();
try{
 const result=await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [marker]=await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  if(marker?.runtime_environment!=='development')throw Error('Development marker required');
  if(apply){await tx`select pg_advisory_xact_lock(hashtext('live-today-reconciliation'))`;await tx.unsafe('LOCK TABLE public.products,public.inventory_batches,public.wholesale_orders,public.stock_movements IN SHARE ROW EXCLUSIVE MODE');}
  const keys=new Map(),known=new Map(),targets=new Map();
  for(const kind of [...new Set(snapshots.map(r=>r.kind))]){
   const table=qualified(kind);
   const pk=(await tx`select a.attname from pg_index i cross join lateral unnest(i.indkey) with ordinality k(attnum,n) join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.attnum where i.indrelid=${table}::regclass and i.indisprimary order by k.n`).map(r=>r.attname);
   if(!pk.length)throw Error('Primary key required: '+kind);keys.set(kind,pk);
   known.set(kind,new Set((await tx`select attname from pg_attribute where attrelid=${table}::regclass and attnum>0 and not attisdropped`).map(r=>r.attname)));
   for(const r of snapshots.filter(r=>r.kind===kind))rows.set(kind+':'+canonical(pk.map(k=>r.row[k])),r);
   const sourceRows=snapshots.filter(r=>r.kind===kind).map(r=>r.row);
   const current=pk.length===1
     ? await tx.unsafe('select to_jsonb(t) row from '+table+' t where '+q(pk[0])+'::text=any($1::text[])',[sourceRows.map(r=>String(r[pk[0]]))])
     : await tx.unsafe('select to_jsonb(t) row from '+table+' t where exists(select 1 from jsonb_array_elements($1::text::jsonb) k where to_jsonb(t) @> k)',[JSON.stringify(sourceRows.map(r=>Object.fromEntries(pk.map(k=>[k,r[k]]))))]);
   for(const r of current)targets.set(kind+':'+canonical(pk.map(k=>r.row[k])),r);
  }
  const plan=[],preserved=[],matches=[];
  for(const {kind,row} of rows.values()){
   const pk=keys.get(kind),columns=Object.keys(row);
   if(columns.some(c=>!known.get(kind).has(c)))throw Error('Missing destination column: '+kind);
   const key=Object.fromEntries(pk.map(k=>[k,row[k]]));
   const found=targets.get(kind+':'+canonical(pk.map(k=>row[k])));
   if(!found){plan.push({kind,key,operation:'insert',row,before:null,fields:columns});continue;}
   const fields=columns.filter(k=>canonical(row[k])!==canonical(found.row[k]));
   if(!fields.length){matches.push({kind,key});continue;}
   if(fields.some(k=>pk.includes(k)||['pharmacy_id','buyer_pharmacy_id'].includes(k)||k==='supplier_id'&&kind!=='products'))throw Error('Tenant or identity conflict: '+kind);
   let newer=Date.parse(row.updated_at??'')>Date.parse(found.row.updated_at??''),reason='CloudHike has newer or independently changed data';
   if(kind==='inventory_batches'){
    const [local]=await tx`select count(*)::int n from public.stock_movements where batch_id=${row.id} and created_at>${row.updated_at} and not(id=any(${nativeMoves}::uuid[]))`;
    if(local.n>0){newer=false;reason='CloudHike stock activity follows the source balance';}
   }
   if(kind==='wholesale_orders'){
    const [last]=await tx`select max(created_at) at from public.wholesale_order_events where order_id=${row.id}`;
    if(last?.at&&new Date(last.at).getTime()>(sourceEventTimes.get(row.id)??0)){newer=false;reason='Newer CloudHike order event/receipt preserved';}
   }
   if(!newer){preserved.push({kind,key,fields,reason});continue;}
   if(!['products','inventory_batches','covlo_threads','procurement_requests','ai_report_runs'].includes(kind))throw Error('Unreviewed mutable table: '+kind);
   plan.push({kind,key,operation:'update',row,before:found.row,fields});
  }
  const beforeMoves=await tx`select id from public.stock_movements where created_at>='2026-12-05T00:00:00+03' and not(id=any(${nativeMoves}::uuid[]))`;
  if(apply&&plan.length){
   const manifest=JSON.parse(await readFile('tmp/live-sync-backup-manifest.json.local','utf8'));
   const bytes=await readFile(manifest.path);
   if(createHash('sha256').update(bytes).digest('hex')!==manifest.sha256)throw Error('Approved backup checksum mismatch');
   const approved=JSON.parse(bytes.toString()).changes;
   if(plan.length!==130||approved.length!==130)throw Error('The current plan differs from the approved 130 corrections');
   for(const p of plan){
    const a=approved.find(r=>r.table===p.kind&&r.id===p.key.id);
    if(!a||p.operation!=='update'||canonical(a.before)!==canonical(p.before)||canonical(a.proposed)!==canonical(Object.fromEntries(p.fields.map(k=>[k,p.row[k]]))))throw Error('Approved record changed; preserve and review: '+p.kind);
   }
   const stamp=new Date().toISOString().replace(/[:.]/g,'-');
   await writeFile(`tmp/live-sync-before-${stamp}.json.local`,JSON.stringify({capturedAt:new Date().toISOString(),plan,preserved},null,2));
   const affected=[...new Set(plan.map(p=>p.kind))],triggers=[];
   for(const kind of affected){
    for(const t of await tx`select tgname,tgenabled from pg_trigger where tgrelid=${qualified(kind)}::regclass and not tgisinternal`){triggers.push({kind,...t});await tx.unsafe(`ALTER TABLE ${qualified(kind)} DISABLE TRIGGER ${q(t.tgname)}`);}
   }
   const rank=k=>['products','inventory_batches','sales','sale_items','sale_payments','wholesale_orders','wholesale_order_items','wholesale_order_allocations','stock_movements','procurement_requests','procurement_request_items','procurement_request_events','procurement_idempotency'].indexOf(k);
   for(const p of [...plan].sort((a,b)=>(rank(a.kind)<0?99:rank(a.kind))-(rank(b.kind)<0?99:rank(b.kind)))){
    const table=qualified(p.kind),columns=Object.keys(p.row);
    if(p.operation==='insert')await tx.unsafe(`insert into ${table} (${columns.map(q).join(',')}) select ${columns.map(q).join(',')} from jsonb_populate_record(null::${table},$1::text::jsonb)`,[JSON.stringify(p.row)]);
    else await tx.unsafe(`update ${table} t set ${p.fields.map(k=>`${q(k)}=(select ${q(k)} from jsonb_populate_record(null::${table},$1::text::jsonb))`).join(',')} where to_jsonb(t) @> $2::text::jsonb`,[JSON.stringify(p.row),JSON.stringify(p.key)]);
   }
   for(const t of triggers)await tx.unsafe(`ALTER TABLE ${qualified(t.kind)} ${t.tgenabled==='D'?'DISABLE':t.tgenabled==='A'?'ENABLE ALWAYS':t.tgenabled==='R'?'ENABLE REPLICA':'ENABLE'} TRIGGER ${q(t.tgname)}`);
   for(const p of plan){
    const [after]=await tx.unsafe(`select to_jsonb(t) row from ${qualified(p.kind)} t where to_jsonb(t) @> $1::text::jsonb`,[JSON.stringify(p.key)]);
    if(!after||Object.keys(p.row).some(k=>canonical(p.row[k])!==canonical(after.row[k])))throw Error('Read-back mismatch: '+p.kind);
   }
   const [kept]=await tx`select count(*)::int n from public.stock_movements where id=any(${beforeMoves.map(m=>m.id)}::uuid[])`;
   if(kept.n!==beforeMoves.length)throw Error('CloudHike-only stock activity was lost');
  }
  return {mode:apply?'applied':'dry-run',checkedAt:new Date().toISOString(),sourceRows:rows.size,unchanged:matches.length,nativeOnlyMovesPreserved:beforeMoves.length,changes:plan.reduce((a,p)=>{const k=p.kind+':'+p.operation;a[k]=(a[k]??0)+1;return a;},{}),preserved,pendingRows:plan.length};
 });
 await writeFile('tmp/live-today-reconciliation-report.json.local',JSON.stringify(result,null,2));
 console.log(JSON.stringify({...result,preserved:result.preserved.map(p=>({kind:p.kind,fields:p.fields,reason:p.reason}))}));
}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}
