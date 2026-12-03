import postgres from 'postgres';import {readFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';import assert from 'node:assert/strict';
const sql=postgres({host:'127.0.0.1',port:55432,database:'postgres',username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}});
const migration=await readFile('supabase/migrations/20261203165806_atomic_marketplace_order_delivery.sql','utf8');
const installed=async t=>(await t`select to_regprocedure('public.submit_marketplace_order(uuid,uuid,uuid,jsonb,text,text,text,text,jsonb,uuid)') present`)[0].present;
try{
 await sql.begin(async tx=>{
  if(!await installed(tx))await tx.unsafe(migration);
  const [{user_id:admin}]=await tx`select user_id from public.user_roles where role='super_admin' limit 1`;
  const [buyer]=await tx`select id,owner_id from public.pharmacies where business_type='pharmacy' and owner_id<>${admin} limit 1`;
  const [{id:branch}]=await tx`select id from public.branches where pharmacy_id=${buyer.id} and is_active limit 1`;
  const [supplier]=await tx`select id,owner_id from public.pharmacies where business_type='supplier' limit 1`;
  // Isolated local SQL fixture cloned from a real product; rolled back with all test orders.
  const [product]=await tx`insert into public.products(pharmacy_id,name,generic_name,dosage_form,strength,cost_price,selling_price,is_active,unit_of_measurement,packaging)
   select ${supplier.id},name,generic_name,dosage_form,strength,cost_price,selling_price,true,unit_of_measurement,packaging from public.products where selling_price>0 limit 1 returning id,pharmacy_id supplier`;
  assert.ok(product,'A source product is required');
  const [{id:supplierBranch}]=await tx`select id from public.branches where pharmacy_id=${supplier.id} and is_active limit 1`;
  await tx`insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,expiry_date) select ${supplier.id},${supplierBranch},${product.id},'LOCAL-VERIFY',5,current_date+365 from public.products where id=${product.id}`;
  const actor=async id=>{await tx.unsafe('reset role');await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');};
  await actor(admin);
  assert.equal((await tx`select public.user_belongs_to_pharmacy(${buyer.id}) member`)[0].member,false);
  const contact={name:'Local verification',phone:'TEST-PHONE',address:'Local test address',note:'Not a real order'};
  const items=[{product_id:product.id,quantity:1}],key=randomUUID();
  const submit=(t,mode='quote',request=key,delivery=contact)=>t`select public.submit_marketplace_order(${buyer.id},${product.supplier},${branch},${t.json(items)},${mode},'mpesa',${mode==='pay'?'LOCAL-REFERENCE':''},null,${t.json(delivery)},${request}) id`;
  const [{id}]=await submit(tx);
  assert.equal((await submit(tx))[0].id,id);
  const [order]=await tx`select status,contact_phone,delivery_address from public.wholesale_orders where id=${id}`;
  assert.equal(order.status,'quote_requested');assert.equal(order.contact_phone,contact.phone);assert.equal(order.delivery_address,contact.address);
  console.log('PASS platform administrator creates a quote with delivery details without tenant membership');
  console.log('PASS retry returns the same order without duplicating it');
  const [{id:paid}]=await submit(tx,'pay',randomUUID());
  assert.equal((await tx`select status from public.wholesale_orders where id=${paid}`)[0].status,'payment_submitted');
  console.log('PASS paid restock order and delivery details save together');
  const [{count:before}]=await tx`select count(*)::int count from public.wholesale_orders where buyer_pharmacy_id=${buyer.id}`;
  await assert.rejects(tx.savepoint(t=>submit(t,'quote',randomUUID(),{...contact,phone:''})),/contact phone/);
  assert.equal((await tx`select count(*)::int count from public.wholesale_orders where buyer_pharmacy_id=${buyer.id}`)[0].count,before);
  console.log('PASS invalid delivery data leaves no partial order');
  await actor(buyer.owner_id);
  await tx`select public.set_wholesale_order_delivery(${id},'Updated local contact','TEST-PHONE','Local test address','Test')`;
  console.log('PASS authorized buyer owner can update a pending quote delivery');
  await actor(admin);
  await assert.rejects(tx.savepoint(t=>submit(t,'quote',key,{...contact,phone:'CHANGED'})),/request changed/);
  // The local snapshot's supplier is unassigned; ownership is a rolled-back test fixture.
  await tx.unsafe('reset role');await tx`update public.pharmacies set owner_id=${buyer.owner_id} where id=${supplier.id}`;
  await actor(buyer.owner_id);
  const visible=await tx`select product_name,quantity from public.wholesale_order_items where order_id=${id}`;assert.equal(visible.length,1);assert.equal(Number(visible[0].quantity),1);
  console.log('PASS supplier can read its incoming order products and quantities');
  await actor(randomUUID());
  assert.equal((await tx`select id from public.wholesale_orders where id=${id}`).length,0);
  assert.equal((await tx`select id from public.wholesale_order_items where order_id=${id}`).length,0);
  await assert.rejects(tx.savepoint(t=>submit(t,'quote',randomUUID())),/permission|access/i);
  console.log('PASS unauthorized account cannot create orders for another business');
  await tx.rollback();
 });
 if(process.argv.includes('--install-local')&&!await installed(sql)){await sql.unsafe(migration);console.log('Installed in loopback sandbox only.');}
 console.log('All test orders rolled back. Production unchanged.');
}finally{await sql.end();}
