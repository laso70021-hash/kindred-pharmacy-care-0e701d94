import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
const combined=[...JSON.parse(await readFile('tmp/live-today-core.json.local','utf8')),...JSON.parse(await readFile('tmp/live-today-linked.json.local','utf8'))];
const source=[...new Map(combined.map(r=>[r.kind+':'+(r.row.id??r.row.item_id??r.row.order_id),r])).values()];
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
const canonical=v=>JSON.stringify(v&&typeof v==='object'?Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
try{
 const report=await db.begin('read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const tables=[];
  for(const kind of [...new Set(source.map(r=>r.kind))]){
   if(!/^(afyadawa_private\.)?[a-z_]+$/.test(kind))throw Error('Invalid table');
   const [schema,name]=kind.includes('.')?kind.split('.'):['public',kind];
   const qualified='"'+schema+'"."'+name+'"';
   const pk=kind==='afyadawa_private.wholesale_cost_snapshots'?'item_id':kind==='order_receipt_discrepancies'?'order_id':'id';
   const rows=source.filter(r=>r.kind===kind).map(r=>r.row);
   const target=await tx.unsafe(`select to_jsonb(t) row from ${qualified} t where "${pk}"::text=any($1::text[])`,[rows.map(r=>r[pk])]);
   const byId=new Map(target.map(r=>[r.row[pk],r.row]));
   const missing=[],changed=[];
   for(const row of rows){const current=byId.get(row[pk]);if(!current)missing.push(row[pk]);else{const fields=Object.keys(row).filter(k=>canonical(row[k])!==canonical(current[k]));if(fields.length)changed.push({id:row[pk],fields});}}
   tables.push({name:kind,sourceRows:rows.length,missing,changed});
  }
  const [totals]=await tx`select (select count(*) from sales where created_at>='2026-12-05T00:00:00+03' and created_at<'2026-12-06T00:00:00+03') sales_today,(select sum(total) from sales where created_at>='2026-12-05T00:00:00+03' and created_at<'2026-12-06T00:00:00+03') sales_total_today,(select count(*) from stock_movements where created_at>='2026-12-05T00:00:00+03') stock_movements_today`;
  return {checkedAt:new Date().toISOString(),tables,totals};
 });
 await writeFile('tmp/live-today-comparison.json.local',JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,tables:report.tables.map(t=>({name:t.name,sourceRows:t.sourceRows,missing:t.missing.length,changed:t.changed.length,changedFields:[...new Set(t.changed.flatMap(r=>r.fields))]}))}));
}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}
