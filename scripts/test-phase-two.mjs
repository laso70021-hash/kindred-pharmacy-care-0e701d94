import postgres from 'postgres';import assert from 'node:assert/strict';import {readFile}from'node:fs/promises';import{randomUUID}from'node:crypto';import{registerHooks}from'node:module';
registerHooks({resolve(s,c,next){try{return next(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return next(s+'.ts',c);throw e;}}});
const{OPERATIONAL_REPORTS,buildOperationalReport}=await import('../src/lib/operational-reports.ts');
const production=process.argv.includes('--production');
const target=production?process.env.CLOUDHIKE_DIRECT_URL:process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(production){
 const {parseEnv}=await import('node:util');
 const source=parseEnv(await readFile('.env.cloudhike.production.source','utf8'));
 assert.ok([source.DIRECT_URL,source.DATABASE_URL].includes(target));
 assert.notEqual(target,process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL);
} else {
 assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');
 assert.ok(target&&![process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target));
}
const db=postgres(target,{max:1,prepare:false,onnotice(){},connection:{statement_timeout:180000}}),rollback=Error('Rollback phase two');let checks=0;
try{assert.equal((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0].runtime_environment,production?'production':'development');
try{await db.begin(async tx=>{
 await tx`select set_config('afyadawa.rpc_definer','on',true)`;
 for(const name of ['0100_inventory_history.sql','0101_vendor_payables.sql','0102_operational_reports.sql','0103_price_and_vendor_workflows.sql'])if(!(await tx`select 1 from afyadawa_primary.extension_migrations where name=${name}`).length)await tx.unsafe(await readFile('cloudhike/migrations/'+name,'utf8')).simple();
 const businesses=await tx`select distinct on(p.business_type) p.id,p.owner_id,p.business_type,b.id branch from pharmacies p join branches b on b.pharmacy_id=p.id and b.is_active where pharmacy_is_current(p.id) and p.owner_id is not null order by p.business_type,p.created_at`;
 assert.equal(businesses.length,2);assert.equal(OPERATIONAL_REPORTS.length,46);
 for(const p of businesses){
 await tx`select set_config('request.jwt.claim.sub',${p.owner_id},true),set_config('request.jwt.claim.role','authenticated',true)`;
 const [product]=await tx`insert into products(pharmacy_id,name,sku,selling_price,cost_price,unit_of_measurement)values(${p.id},'Phase two rollback',${randomUUID()},100,50,'tablet') returning id`;
 const [batch]=await tx`insert into inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date)values(${p.id},${p.branch},${product.id},${randomUUID()},10,50,current_date+365)returning id`;
 const [{at}]=await tx`select clock_timestamp()::text at`;await tx`update inventory_batches set quantity=8 where id=${batch.id}`;await tx`update products set selling_price=120 where id=${product.id}`;
 const expected=(await tx`select jsonb_build_object('cost_price',cost_price,'selling_price',selling_price,'wholesale_price',wholesale_price) prices from products where id=${product.id}`)[0].prices;
 const priceRequest=randomUUID(),newPrices={cost_price:55,selling_price:130,wholesale_price:125};
 assert.equal((await tx`select update_workspace_prices(${p.id},${product.id},${tx.json(expected)},${tx.json(newPrices)},'Verified price change',${priceRequest}) id`)[0].id,product.id);checks++;
 await tx`select update_workspace_prices(${p.id},${product.id},${tx.json(expected)},${tx.json(newPrices)},'Verified price change',${priceRequest})`;checks++;
 await assert.rejects(tx.savepoint(()=>tx`select update_workspace_prices(${p.id},${product.id},${tx.json(expected)},${tx.json({...newPrices,selling_price:140})},'Stale edit',${randomUUID()})`));checks++;
 let val=(await tx`select inventory_valuation_at(${p.id},${p.branch},${at}) v`)[0].v;assert.ok(val.available);assert.equal(Number(val.rows.find(r=>r.id===batch.id).quantity),10);checks++;
 const prices=(await tx`select product_price_history(${p.id},${p.branch},${product.id},NULL,NULL,0) v`)[0].v;assert.ok(prices.rows.some(r=>Number(r.after.selling_price)===130));checks++;
 val=(await tx`select inventory_valuation_at(${p.id},${p.branch},'2000-01-01') v`)[0].v;assert.equal(val.available,false);assert.equal(val.total,null);checks++;
 const [vendor]=await tx`insert into suppliers(pharmacy_id,name)values(${p.id},${'Phase two vendor '+randomUUID()}) returning id`;
 const payload={source_kind:'manual',vendor_id:vendor.id,number:randomUUID(),amount:1000,issued_date:'2026-01-01',due_date:'2026-12-31',paid_before:200,note:'Verified rollback opening amount'};const request=randomUUID();
 const action=async(name,payload,key=randomUUID())=>(await tx`select vendor_payable_action(${p.id},${p.branch},${name},${tx.json(payload)},${key}) id`)[0].id;
 const invoice=await action('register',payload,request);assert.equal(await action('register',payload,request),invoice);checks++;
 await assert.rejects(tx.savepoint(()=>action('register',{...payload,amount:1001},request)));checks++;
 const pay={invoice_id:invoice,amount:300,method:'bank',reference:randomUUID(),note:'Rollback payment',paid_date:'2026-12-10'};const payRequest=randomUUID();const payment=await action('payment',pay,payRequest);
 assert.equal(await action('payment',pay,payRequest),payment);checks++;
 let data=(await tx`select vendor_payables(${p.id},${p.branch},${vendor.id}) d`)[0].d;assert.equal(Number(data.invoices[0].balance),500);checks++;
 await assert.rejects(tx.savepoint(()=>action('payment',{...pay,amount:501,reference:randomUUID()})));checks++;
 await action('reverse',{invoice_id:invoice,settlement_id:payment,note:'Rollback reversal'});
 data=(await tx`select vendor_payables(${p.id},${p.branch},${vendor.id}) d`)[0].d;assert.equal(Number(data.invoices[0].balance),800);checks++;
 for(const spec of OPERATIONAL_REPORTS){try{console.log('Checking '+p.business_type+' '+spec.id);const f=(await tx`select operational_report_facts(${p.id},NULL,${spec.id},'2026-12-01','2026-12-31') f`)[0].f;const report=buildOperationalReport(spec.id,f,{subject:vendor.id,threshold:100});assert.ok(Array.isArray(report.rows));checks++;}catch(e){e.message=spec.id+': '+e.message;throw e;}}
 const other=businesses.find(b=>b.id!==p.id);
 await assert.rejects(tx.savepoint(()=>tx`select inventory_valuation_at(${p.id},${other.branch},now())`));checks++;
 await assert.rejects(tx.savepoint(()=>tx`select operational_report_facts(${p.id},${other.branch},'sales-details-report','2026-12-01','2026-12-10')`));checks++;
 await tx`select set_config('request.jwt.claim.sub',${other.owner_id},true)`;
 await assert.rejects(tx.savepoint(()=>tx`select inventory_valuation_at(${p.id},${p.branch},now())`));checks++;
 await assert.rejects(tx.savepoint(()=>tx`select operational_report_facts(${p.id},NULL,'sales-details-report','2026-12-01','2026-12-10')`));checks++;
 await assert.rejects(tx.savepoint(()=>action('payment',{...pay,amount:1,reference:randomUUID()})));checks++;
 await tx`select set_config('request.jwt.claim.sub',${randomUUID()},true)`;
 await assert.rejects(tx.savepoint(()=>tx`select inventory_valuation_at(${p.id},${p.branch},now())`));checks++;
 await assert.rejects(tx.savepoint(()=>tx`select vendor_payables(${p.id},${p.branch},NULL)`));checks++;
 }
 throw rollback;
});}catch(e){if(e!==rollback)throw e;}console.log(`PASS ${checks} phase two checks; both businesses, all 46 reports, history, settlements, retries and rollback verified.`);
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}finally{await db.end({timeout:2});}
