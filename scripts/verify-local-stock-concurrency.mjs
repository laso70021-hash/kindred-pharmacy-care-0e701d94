// Committed concurrency fixtures live in a disposable LOCAL database, removed in finally.
import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { restoreStockSnapshot } from './local-stock-db.mjs';
const config={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...config,database:'postgres'});
const name=`stock_verify_${randomUUID().replaceAll('-','')}`;
let db;
try {
  await admin.unsafe(`create database "${name}"`);
  db=postgres({...config,database:name,max:6});
  await restoreStockSnapshot(db);
  console.log('PASS complete forward migration installs on a fresh local schema copy');
  const [c]=await db`select p.id product,p.pharmacy_id,b.branch_id source,ph.owner_id actor,
    (select id from public.branches where pharmacy_id=p.pharmacy_id and id<>b.branch_id and is_active limit 1) destination
    from public.products p join public.inventory_batches b on b.product_id=p.id join public.pharmacies ph on ph.id=p.pharmacy_id
    where b.quantity>20 and b.expiry_date>=current_date and p.is_active and
    (select count(*) from public.branches where pharmacy_id=p.pharmacy_id and is_active)>1 limit 1`;
  assert(c);
  const session=run=>db.begin(async tx=>{await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:c.actor,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');return run(tx);});
  const requestKey=randomUUID();
  const submit=(tx,key=requestKey,quantity=2)=>tx`select public.submit_stock_request(${c.pharmacy_id},${c.destination},${c.source},${tx.json([{product_id:c.product,quantity}])},'normal','Concurrency check',null,current_date,${key}) id`;
  const attempts=await Promise.all([session(tx=>submit(tx)),session(tx=>submit(tx))]);
  assert.equal(attempts[0][0].id,attempts[1][0].id);
  const transfer=attempts[0][0].id;
  assert.equal((await db`select count(*)::int count from afyadawa_private.stock_request_keys where request_key=${requestKey}`)[0].count,1);
  console.log('PASS simultaneous request submissions create exactly one request');
  const [{id:item}]=await db`select id from public.stock_transfer_items where transfer_id=${transfer}`;
  await session(tx=>tx`select public.review_stock_transfer(${transfer},'approve',${c.source},${tx.json([{item_id:item,quantity:2}])},null)`);
  await session(tx=>tx`select public.dispatch_stock_transfer(${transfer},null)`);
  await Promise.all([session(tx=>tx`select public.receive_stock_transfer(${transfer},${tx.json([{item_id:item,note:''}])},null)`),session(tx=>tx`select public.receive_stock_transfer(${transfer},${tx.json([{item_id:item,note:''}])},null)`)]);
  assert.equal((await db`select sum(quantity)::int quantity from public.stock_movements where reference_id=${transfer} and movement_type='transfer_in'`)[0].quantity,2);
  console.log('PASS concurrent receipt confirmations credit stock once');
  const [{quantity:available}]=await db`select public.transfer_available_qty(${c.product},${c.source},null) quantity`;
  assert(available>0);
  const ids=[];
  for(let i=0;i<2;i++) ids.push((await session(tx=>submit(tx,randomUUID(),available)))[0].id);
  const items=await db`select id,transfer_id from public.stock_transfer_items where transfer_id in ${db(ids)}`;
  const approvals=await Promise.allSettled(items.map(i=>session(tx=>tx`select public.review_stock_transfer(${i.transfer_id},'approve',${c.source},${tx.json([{item_id:i.id,quantity:available}])},null)`)));
  assert.equal(approvals.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(approvals.filter(x=>x.status==='rejected').length,1);
  console.log('PASS competing approvals cannot reserve the same remaining stock twice');
} finally {
  if(db) await db.end();
  await admin.unsafe(`drop database if exists "${name}" with (force)`);
  await admin.end();
  console.log('Disposable local test database removed; application stock copy preserved.');
}
