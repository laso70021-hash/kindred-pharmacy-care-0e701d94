import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {parseEnv} from 'node:util';
const production=process.argv.includes('--production-rollback');
const target=production?process.env.CLOUDHIKE_DIRECT_URL:process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(production){const source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));assert.ok(target&&[source.DATABASE_URL,source.DIRECT_URL].includes(target));assert.notEqual(target,process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);}
else if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1'||[process.env.CLOUDHIKE_DIRECT_URL,process.env.CLOUDHIKE_DATABASE_URL].includes(target))throw Error('Explicit CloudHike development required');
const db=postgres(target,{max:1,prepare:false,onnotice(){},connection:{statement_timeout:120000}}),rollback=Error('Rollback verified architecture tests');let checks=0;
try{
 assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,production?'production':'development');
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  if(!(await tx`select 1 from afyadawa_primary.extension_migrations where name='0098_business_petty_cash.sql'`).length)await tx.unsafe(await readFile('cloudhike/migrations/0098_business_petty_cash.sql','utf8')).simple();
  if(!(await tx`select 1 from afyadawa_primary.extension_migrations where name='0099_workspace_review_actions.sql'`).length)await tx.unsafe(await readFile('cloudhike/migrations/0099_workspace_review_actions.sql','utf8')).simple();
  const businesses=await tx`select distinct on(p.business_type) p.id,p.owner_id,p.business_type,b.id branch from pharmacies p join branches b on b.pharmacy_id=p.id and b.is_active where pharmacy_is_current(p.id) and p.owner_id is not null order by p.business_type,p.created_at`;
  assert.equal(businesses.length,2,'Supplier and pharmacy fixtures required');
  const denies=async fn=>{await assert.rejects(tx.savepoint(fn));checks++;};
  for(const p of businesses){
   await tx`select set_config('request.jwt.claim.sub',${p.owner_id},true),set_config('request.jwt.claim.role','authenticated',true),set_config('afyadawa.rpc_definer','off',true)`;
   const payload={kind:'received',amount:100,entry_date:'2090-01-01',description:'Rollback petty cash',reference:'fixture'},request=randomUUID();
   const save=async(id,revision,body,key=request,branch=p.branch)=> (await tx`select save_business_petty_cash(${p.id},${branch},${id},${revision},${tx.json(body)},${key}) id`)[0].id;
   const id=await save(null,null,payload);checks++;
   assert.equal(await save(null,null,payload),id);checks++;
   await denies(()=>save(null,null,{...payload,amount:101}));
   const out=await save(null,null,{...payload,kind:'paid_out',amount:25},randomUUID());assert.ok(out);checks++;
   let result=(await tx`select business_petty_cash(${p.id},${p.branch},'2090-01-01','2090-01-01',0) d`)[0].d;
   assert.equal(Number(result.received),100);assert.equal(Number(result.paid_out),25);assert.equal(Number(result.total),2);checks+=3;
   await save(id,1,{...payload,amount:150},randomUUID());
   result=(await tx`select business_petty_cash(${p.id},${p.branch},'2090-01-01','2090-01-01',0) d`)[0].d;
   assert.equal(Number(result.received),150);assert.equal(result.entries.find(e=>e.id===id).history.length,2);checks+=2;
   await denies(()=>save(id,1,{...payload,amount:160},randomUUID()));
   await denies(()=>save(id,2,{...payload,amount:-1},randomUUID()));
   await denies(()=>save(id,2,{...payload,amount:1.111},randomUUID()));
   await denies(()=>save(id,2,{...payload,unexpected:true},randomUUID()));
   const other=businesses.find(x=>x.id!==p.id);
   await denies(()=>save(id,2,payload,randomUUID(),other.branch));
   await denies(()=>tx`select business_petty_cash(${p.id},${other.branch},null,null,0)`);
   await denies(()=>tx`select business_petty_cash(${p.id},${p.branch},'2090-02-01','2090-01-01',0)`);
   assert.equal((await tx`select current_setting('afyadawa.rpc_definer',true) flag`)[0].flag,'off');checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [product]=await tx`insert into products(pharmacy_id,name,selling_price,cost_price,unit_of_measurement) values(${p.id},'Rollback architecture medicine',100,50,'tablet') returning id`;
   const [batch]=await tx`insert into inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit) values(${p.id},${p.branch},${product.id},${randomUUID()},current_date+365,10,50) returning id`;
   await tx`select set_config('afyadawa.rpc_definer','off',true)`;
   const countRequest=randomUUID();
   const counted=(await tx`select submit_workspace_stock_count(${p.id},${batch.id},10,8,'Rollback count',${countRequest}) id`)[0].id;
   assert.equal((await tx`select submit_workspace_stock_count(${p.id},${batch.id},10,8,'Rollback count',${countRequest}) id`)[0].id,counted);checks++;
   await denies(()=>tx`select submit_workspace_stock_count(${p.id},${batch.id},10,7,'Rollback count',${countRequest})`);
   await denies(()=>tx`select submit_workspace_stock_count(${other.id},${batch.id},10,8,'Rollback count',${randomUUID()})`);
   if(p.business_type==='supplier'){
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    assert.equal(Number((await tx`select quantity from inventory_batches where id=${batch.id}`)[0].quantity),10);checks++;
    await tx`select set_config('afyadawa.rpc_definer','off',true)`;
    await tx`select review_supplier_stock_correction(${counted},true,'Rollback approved')`;
   }
   await denies(()=>tx`select submit_workspace_stock_count(${p.id},${batch.id},10,6,'Stale snapshot',${randomUUID()})`);
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   assert.equal(Number((await tx`select quantity from inventory_batches where id=${batch.id}`)[0].quantity),8);checks++;
   await tx`select set_config('afyadawa.rpc_definer','off',true)`;
   const draft={customer:{name:'Rollback customer'},items:[{name:'Rollback line',quantity:2,unit_price:100}],discount:10,tax_rate:10,payment_info:'',delivery_info:'',notes:'Rollback draft'},draftRequest=randomUUID();
   const doc=(await tx`select create_workspace_document(${p.id},'invoice',${tx.json(draft)},${draftRequest}) id`)[0].id;
   assert.equal((await tx`select create_workspace_document(${p.id},'invoice',${tx.json(draft)},${draftRequest}) id`)[0].id,doc);checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [before]=await tx`select doc_number,status,total,updated_at::text stamp from business_documents where id=${doc}`;
   assert.match(before.doc_number,/^INV\d{3,}$/);assert.equal(before.status,'draft');assert.equal(Number(before.total),209);checks+=3;
   await tx`select set_config('afyadawa.rpc_definer','off',true)`;
   const changed={...draft,items:[{name:'Updated rollback line',quantity:3,unit_price:100}]},editRequest=randomUUID();
   await tx`select edit_workspace_document(${p.id},${doc},${before.stamp},${tx.json(changed)},${editRequest})`;
   await tx`select edit_workspace_document(${p.id},${doc},${before.stamp},${tx.json(changed)},${editRequest})`;checks++;
   await denies(()=>tx`select edit_workspace_document(${p.id},${doc},${before.stamp},${tx.json(draft)},${randomUUID()})`);
   await denies(()=>tx`select edit_workspace_document(${other.id},${doc},${before.stamp},${tx.json(draft)},${randomUUID()})`);
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [after]=await tx`select doc_number,total,updated_at::text stamp from business_documents where id=${doc}`;
   assert.equal(after.doc_number,before.doc_number);assert.equal(Number(after.total),319);checks+=2;
   await tx`update business_documents set status='issued' where id=${doc}`;
   await tx`select set_config('afyadawa.rpc_definer','off',true)`;
   await denies(()=>tx`select edit_workspace_document(${p.id},${doc},${after.stamp},${tx.json(draft)},${randomUUID()})`);
   await tx`select set_config('request.jwt.claim.sub',${randomUUID()},true)`;
   await denies(()=>tx`select business_petty_cash(${p.id},${p.branch},null,null,0)`);
   await denies(()=>save(null,null,payload,randomUUID()));
  }
  throw rollback;
 });}catch(e){if(e!==rollback)throw e;}
 console.log(`PASS ${checks} supplier/pharmacy workspace checks: petty cash, stock counts, invoice drafts, tenant, branch, role, validation, retry, stale edits, audit and transactional rollback; no existing data changed.`);
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}finally{await db.end({timeout:2});}
