import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');
assert.ok(target&&![process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target));
const db=postgres(target,{max:1,prepare:false,onnotice(){},connection:{statement_timeout:120000}});
const tenant='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab',rollback=Error('verified rollback');let checks=0;
async function snapshot(tx){
 const result={};
 for(const table of ['products','inventory_batches','sales','stock_movements','business_documents','wholesale_orders']) {
  const predicate=table==='wholesale_orders'?'supplier_id=$1 OR buyer_pharmacy_id=$1':'pharmacy_id=$1';
  result[table]=(await tx.unsafe(`SELECT count(*)::int count,md5(coalesce(string_agg(to_jsonb(t)::text,'' ORDER BY id),'')) hash FROM public.${table} t WHERE ${predicate}`,[tenant]))[0];
 }
 result.sale_items=(await tx`select count(*)::int count,md5(coalesce(string_agg(to_jsonb(i)::text,'' order by i.id),'')) hash from sale_items i join sales s on s.id=i.sale_id where s.pharmacy_id=${tenant}`)[0];
 return result;
}
try{
 assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,'development');
 const before=await db.begin(async tx=>{await tx`set transaction read only`;await tx`select set_config('afyadawa.rpc_definer','on',true)`;return snapshot(tx);});
 const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 if(process.argv.includes('--verify-preservation'))assert.equal(digest(before),JSON.parse(await readFile('tmp/duplicate-safety-hashes-before.json','utf8')).digest,'Existing operational records changed since the saved baseline');
 if(process.argv.includes('--snapshot'))await writeFile('tmp/duplicate-safety-hashes-before.json',JSON.stringify({environment:'development',tenant,digest:digest(before),rows:before}));
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  for(const migration of ['0104_branch_inventory_import_identity.sql','0105_legacy_branch_product_edits.sql'])if(!(await tx`select 1 from afyadawa_primary.extension_migrations where name=${migration}`).length)await tx.unsafe(await readFile('cloudhike/migrations/'+migration,'utf8')).simple();
  assert.equal(digest(await snapshot(tx)),digest(before),'Migration must preserve all operational rows byte-for-byte');checks++;console.log('Verified operational preservation; checking branch/import behavior.');
  const [p]=await tx`select owner_id from pharmacies where id=${tenant}`;
  await tx`select set_config('request.jwt.claim.sub',${p.owner_id},true),set_config('request.jwt.claim.role','authenticated',true)`;
  const branches=await tx`select id,code,name from branches where pharmacy_id=${tenant} and is_active order by is_main desc,id`;
  const [hq]=await tx`select b.id,b.code from branches b join inventory_batches i on i.branch_id=b.id join products p on p.id=i.product_id where p.pharmacy_id=${tenant} and p.sku='PH-374148' limit 1`;
  const [other]=await tx`select b.id,b.code from branches b join inventory_batches i on i.branch_id=b.id join products p on p.id=i.product_id where p.pharmacy_id=${tenant} and p.sku='374148' limit 1`;
  assert.notEqual(hq.id,other.id);checks++;
  const read=async branch=>await tx`select p->>'id' id,p->>'sku' sku from workspace_products(${tenant},${[branch]}::uuid[],false,0,999)p`;
  const a=await read(hq.id),b=await read(other.id);
  assert.ok(a.some(p=>p.sku==='PH-374148'));assert.ok(!a.some(p=>p.sku==='374148'));checks++;
  assert.ok(b.some(p=>p.sku==='374148'));assert.ok(!b.some(p=>p.sku==='PH-374148'));checks++;
  const [sample]=await tx`select to_jsonb(p) row from products p where pharmacy_id=${tenant} and sku='PH-374148'`;
  await tx`update products set selling_price=selling_price+1 where id=${sample.row.id}`;checks++;
  await tx`update products set selling_price=${sample.row.selling_price} where id=${sample.row.id}`;
  const save=async moduleRow=>(await tx`select save_business_entry(${tenant},'products',${tx.json(moduleRow)},NULL) id`)[0].id;
  assert.equal(await save({...sample.row,branch_code:hq.code,quantity:'0'}),sample.row.id);checks++;
  await assert.rejects(tx.savepoint(()=>save({...sample.row,sku:'374148',branch_code:hq.code,quantity:'0'})));checks++;
  const row={name:'Branch isolation '+randomUUID(),sku:'ISOLATE-'+randomUUID(),strength:'10mg',unit_of_measurement:'tablet',dosage_form:'Tablet',generic_name:'',brand_name:'',packaging:'',selling_price:'10',cost_price:'5',quantity:'0',branch_code:hq.code};
  const id=await save(row);assert.ok(!(await read(hq.id)).some(p=>p.id===id));checks++;
  const batch='SAFE-'+randomUUID();
  const receipt=async(branch,quantity)=>(await tx`select save_business_entry(${tenant},'batches',${tx.json({product_sku:row.sku,branch_code:branch.code,batch_number:batch,quantity:String(quantity),cost_per_unit:'5',expiry_date:'2029-12-31'})},NULL) id`)[0].id;
  await receipt(hq,2);assert.ok((await read(hq.id)).some(p=>p.id===id));assert.ok(!(await read(other.id)).some(p=>p.id===id));checks++;
  await assert.rejects(tx.savepoint(()=>receipt(hq,2)));checks++;
  await assert.rejects(tx.savepoint(()=>save({...row,quantity:'2',batch_number:batch,expiry_date:'2029-12-31'})));checks++;
  await assert.rejects(tx.savepoint(()=>save({...row,sku:'OTHER-'+randomUUID(),quantity:'2',batch_number:batch,expiry_date:'2029-12-31'})));checks++;
  const alias={...row,sku:'ALIAS-'+randomUUID()};assert.equal(await save(alias),id);checks++;
  await receipt(other,3);assert.equal(Number((await tx`select sum(quantity) n from inventory_batches where product_id=${id}`)[0].n),5);checks++;
  assert.equal(Number((await tx`select sum(quantity) n from inventory_batches where product_id=${id} and branch_id=${hq.id}`)[0].n),2);checks++;
  const [foreign]=await tx`select id from branches where pharmacy_id<>${tenant} limit 1`;
  await assert.rejects(tx.savepoint(()=>read(foreign.id)));checks++;
  await tx`select set_config('request.jwt.claim.sub',${randomUUID()},true)`;
  await assert.rejects(tx.savepoint(()=>read(hq.id)));checks++;
  throw rollback;
 });}catch(e){if(e!==rollback)throw e;}
 const after=await db.begin(async tx=>{await tx`set transaction read only`;await tx`select set_config('afyadawa.rpc_definer','on',true)`;return snapshot(tx);});
 assert.equal(digest(after),digest(before));checks++;
 console.log(`PASS ${checks} branch/import checks; sales, stock, documents and orders unchanged after rollback.`);
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}finally{await db.end({timeout:2});}
