import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
const all=[...JSON.parse(await readFile('tmp/live-today-core.json.local','utf8')),...JSON.parse(await readFile('tmp/live-today-linked.json.local','utf8'))];
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
try{await db.begin('read only',async tx=>{
 await tx`select set_config('afyadawa.rpc_definer','on',true)`;
 const details={};
 for(const table of ['products','inventory_batches']){
  const source=all.filter(r=>r.kind===table).map(r=>r.row);
  const target=await tx.unsafe(`select to_jsonb(t) row from public.${table} t where id=any($1::uuid[])`,[source.map(r=>r.id)]);
  details[table]=target.map(r=>{const s=source.find(s=>s.id===r.row.id);return {id:s.id,sourceUpdated:s.updated_at,targetUpdated:r.row.updated_at,sourceQuantity:s.quantity,targetQuantity:r.row.quantity};});
 }
 const known=all.filter(r=>r.kind==='stock_movements').map(r=>r.row.id);
 details.nativeOnlyMoves=await tx`select id,batch_id,product_id,quantity,movement_type,reference_id,created_at from stock_movements where created_at>='2026-12-05T00:00:00+03' and not(id=any(${known}::uuid[])) order by created_at`;
 details.latestSourceAudit=await tx`select created_at,action,entity from audit_logs where created_at>='2026-12-05T12:15:09Z' order by created_at desc limit 10`;
 await writeFile('tmp/live-difference-details.json.local',JSON.stringify(details,null,2));
 console.log(JSON.stringify({...details,products:details.products.reduce((a,r)=>{const k=r.targetUpdated>r.sourceUpdated?'targetNewer':r.targetUpdated<r.sourceUpdated?'sourceNewer':'sameTimestamp';a[k]=(a[k]??0)+1;return a;},{})}));
});}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}
