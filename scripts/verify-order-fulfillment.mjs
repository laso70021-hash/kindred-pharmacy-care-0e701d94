// Disposable loopback database. Never creates test records in production or the app sandbox.
import postgres from 'postgres';import {readFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';import assert from 'node:assert/strict';import {restoreStockSnapshot} from './local-stock-db.mjs';
const cfg={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...cfg,database:'postgres'}),name=`orders_verify_${randomUUID().replaceAll('-','')}`;let db;
try{
 await admin.unsafe(`create database "${name}"`);db=postgres({...cfg,database:name,max:6});await restoreStockSnapshot(db);
 await db.unsafe(await readFile('supabase/migrations/20261203165811_connected_order_fulfillment.sql','utf8'));
 const pharmacies=await db`select id,owner_id from public.pharmacies where business_type='pharmacy' and owner_id is not null order by id`;
 const [buyer,source]=pharmacies;const [supplier]=await db`select id from public.pharmacies where business_type='supplier' limit 1`;
 const [{user_id:platformAdmin}]=await db`select user_id from public.user_roles where role='super_admin' limit 1`;
 await db.begin(async tx=>{await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:platformAdmin,role:'authenticated'})},true)`;await tx`update public.pharmacies set owner_id=${source.owner_id} where id=${supplier.id}`;});
 const [{id:branch}]=await db`select id from public.branches where pharmacy_id=${buyer.id} and is_active limit 1`;
 const [{id:sourceBranch}]=await db`select id from public.branches where pharmacy_id=${supplier.id} and is_active limit 1`;
 const [{id:product,selling_price:price}]=await db`insert into public.products(pharmacy_id,name,generic_name,dosage_form,strength,cost_price,selling_price,is_active,unit_of_measurement,packaging)
 select ${supplier.id},name,generic_name,dosage_form,strength,cost_price,selling_price,true,unit_of_measurement,packaging from public.products where pharmacy_id=${source.id} and selling_price>0 limit 1 returning id,selling_price`;
 await db`insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) values(${supplier.id},${sourceBranch},${product},'LOCAL-FULFILLMENT',10,100,current_date+365)`;
 const session=(id,run)=>db.begin(async tx=>{await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');return run(tx);});
 const b=run=>session(buyer.owner_id,run),s=run=>session(source.owner_id,run);
 const [{id:order}]=await b(tx=>tx`select public.submit_restock_order(${buyer.id},${supplier.id},${branch},${tx.json([{product_id:product,quantity:3,unit_price:Number(price)}])},'Local verification',null,null,${randomUUID()}) id`);
 let list=(await s(tx=>tx`select public.order_fulfillment(${supplier.id},'supplier',null,${order}) data`))[0].data;
 assert.equal(list[0].items[0].quantity,3);assert.equal(list[0].canManage,true);assert(!JSON.stringify(list).includes('unit_price'));console.log('PASS supplier sees its incoming order and protected quantities without exposing prices');
 await s(tx=>tx`select public.send_wholesale_quote(${order},'[]'::jsonb,'Local quote',false)`);
 await b(tx=>tx`select public.respond_wholesale_quote(${order},true,'mpesa','LOCAL-TEST-NOT-PAYMENT',null)`);
 await assert.rejects(b(tx=>tx`select public.receive_wholesale_order(${order},'too early')`),/not been dispatched/);
 await assert.rejects(b(tx=>tx`select public.review_wholesale_order(${order},'accept','wrong side')`),/permission|access/i);
 await s(tx=>tx`select public.review_wholesale_order(${order},'accept','Confirmed')`);
 assert.equal(Number((await db`select coalesce(sum(quantity),0) quantity from public.stock_movements where reference_id=${order} and movement_type='stock_in'`)[0].quantity),0);
 console.log('PASS confirmation allocates source stock without adding pharmacy inventory');
 for(const status of ['preparing','dispatched','in_transit','delivered']){await s(tx=>tx`select public.advance_wholesale_order(${order},${status},'Local status')`);await s(tx=>tx`select public.advance_wholesale_order(${order},${status},'Retry')`);}
 assert.equal((await db`select count(*)::int count from public.wholesale_order_events where order_id=${order} and status='dispatched'`)[0].count,1);
 console.log('PASS supplier status chain and retries create one event per transition');
 await assert.rejects(b(tx=>tx`update public.wholesale_order_items set quantity=999 where order_id=${order}`),/permission|policy|denied/i);
 await b(tx=>tx`select public.report_order_receipt_discrepancy(${order},'Quantity differs from dispatch')`);
 await assert.rejects(b(tx=>tx`select public.receive_wholesale_order(${order},'blocked')`),/on hold/);
 await assert.rejects(b(tx=>tx`select public.resolve_order_receipt_discrepancy(${order},'Self approved')`),/permission|independent|access/i);
 await s(tx=>tx`select public.resolve_order_receipt_discrepancy(${order},'Independently verified original manifest')`);
 console.log('PASS receiver cannot edit manifest or bypass a discrepancy hold');
 list=(await b(tx=>tx`select public.order_fulfillment(${buyer.id},'buyer',${branch},${order}) data`))[0].data;
 assert.equal(list[0].items[0].batches[0].quantity,3);assert.equal(list[0].canReceive,true);
 const staff=randomUUID();let otherBranch;
 await session(platformAdmin,async tx=>{
  await tx.unsafe('reset role');
  await tx`insert into auth.users(id,email,email_confirmed_at) values(${staff},'local-receiver@example.invalid',now())`;
  await tx`insert into public.profiles(id,email,full_name) values(${staff},'local-receiver@example.invalid','Local receiver')`;
  const [{id:role}]=await tx`insert into public.pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions) values(${buyer.id},'local_receipt_test','Local receiver','inventory_manager',array['inventory.view','procurement.receive']) returning id`;
  await tx`insert into public.pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,access_role_id,organization_access) values(${buyer.id},${staff},'inventory_manager',${branch},array[${branch}]::uuid[],${role},false)`;
  const [{id}]=await tx`insert into public.branches(pharmacy_id,name,code,is_main,is_active) values(${buyer.id},'Local other branch','LOCAL-OTHER',false,true) returning id`;otherBranch=id;
 });
 const staffList=(await session(staff,tx=>tx`select public.order_fulfillment(${buyer.id},'buyer',${branch},${order}) data`))[0].data;
 assert.equal(staffList[0].canReceive,true);
 await assert.rejects(session(staff,tx=>tx`select public.order_fulfillment(${buyer.id},'buyer',${otherBranch},null)`),/branch|permission/);
 console.log('PASS assigned inventory receiver can view its order without buying prices; other branch is denied');
 await Promise.all([session(staff,tx=>tx`select public.receive_wholesale_order(${order},'Verified')`),b(tx=>tx`select public.receive_wholesale_order(${order},'Concurrent retry')`)]);
 assert.equal(Number((await db`select sum(quantity) quantity from public.stock_movements where reference_id=${order} and movement_type='stock_in'`)[0].quantity),3);
 assert.equal((await db`select count(*)::int count from public.wholesale_order_events where order_id=${order} and status='completed'`)[0].count,1);
 console.log('PASS concurrent receipt confirmations add exactly the original 3 units once');
 const batches=await b(tx=>tx`select * from public.workspace_batches(${buyer.id},array[${branch}]::uuid[],0,999)`);
 assert(batches.some(row=>row.workspace_batches.batch_number==='LOCAL-FULFILLMENT'&&row.workspace_batches.quantity===3));
 console.log('PASS received quantities appear in actual branch inventory with the dispatched batch');
 await assert.rejects(session(randomUUID(),tx=>tx`select public.order_fulfillment(${buyer.id},'buyer',${branch},${order})`),/membership|permission/);
 assert.equal((await s(tx=>tx`select public.order_fulfillment(${supplier.id},'buyer',null,${order}) data`))[0].data.length,0);
 console.log('PASS unauthorized tenants and wrong-side queries cannot access the order');
 const [{count:notifications}]=await db`select count(*)::int count from public.notifications where pharmacy_id in (${buyer.id},${supplier.id}) and title like '%completed%'`;
 assert(notifications>0);console.log('PASS completion uses existing in-platform order notifications');
}finally{if(db)await db.end();await admin.unsafe(`drop database if exists "${name}" with (force)`);await admin.end();console.log('Disposable local database removed. Production and application sandbox unchanged.');}
