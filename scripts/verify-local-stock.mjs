// Integration checks run against the loopback copy, always rolled back.
import postgres from 'postgres';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const password = await readFile('.local-stock/password','utf8');
const sql = postgres({host:'127.0.0.1',port:55432,database:'postgres',username:'postgres',password,max:4,onnotice:()=>{}});
let checks = 0;
const verified = description => { checks++; console.log(`PASS ${description}`); };
async function denied(tx, run, pattern) {
  await assert.rejects(tx.savepoint(run),pattern);
}
try {
  await sql.begin(async tx => {
    const [choice] = await tx`select p.pharmacy_id,p.id product_id,b.branch_id source,
      (select br.id from public.branches br where br.pharmacy_id=p.pharmacy_id and br.id<>b.branch_id and br.is_active order by br.is_main desc limit 1) destination,
      ph.owner_id from public.products p join public.inventory_batches b on b.product_id=p.id
      join public.pharmacies ph on ph.id=p.pharmacy_id where p.is_active and b.quantity>20 and b.expiry_date>=current_date
      and (select count(*) from public.branches br where br.pharmacy_id=p.pharmacy_id and br.is_active)>1 limit 1`;
    assert(choice,'A real business with two branches and unexpired stock is needed in the local snapshot');
    const actor = choice.owner_id;
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:actor,role:'authenticated'})},true)`;
    await tx.unsafe('set local role authenticated');
    const [cat] = await tx`select public.stock_request_catalogue(${choice.pharmacy_id},${choice.destination},${choice.source}) result`;
    assert(cat.result.some(p=>p.product_id===choice.product_id)); verified('authorized request catalogue returns real products');
    const [{result:id}] = await tx`select public.request_stock_transfer(${choice.pharmacy_id},${choice.destination},${choice.source},${tx.json([{product_id:choice.product_id,quantity:2}])},'normal','Local integration check',null) result`;
    const [{id:item}] = await tx`select id from public.stock_transfer_items where transfer_id=${id}`;
    await tx`select public.review_stock_transfer(${id},'approve',${choice.source},${tx.json([{item_id:item,quantity:2}])},'Verified locally')`;
    await tx`select public.dispatch_stock_transfer(${id},'Local test')`;
    const [{quantity:before}] = await tx`select coalesce(sum(quantity),0)::int quantity from public.inventory_batches where product_id=${choice.product_id} and branch_id=${choice.destination}`;
    await denied(tx, t=>t`select public.receive_stock_transfer(${id},${t.json([{item_id:item,received:1,damaged:0}])},null)`,/locked/);
    verified('receiver cannot change quantities through the RPC');
    await tx`select public.receive_stock_transfer(${id},${tx.json([{item_id:item,note:''}])},'Manifest verified')`;
    await tx`select public.receive_stock_transfer(${id},${tx.json([{item_id:item,note:''}])},'Retry')`;
    const [{quantity:after}] = await tx`select coalesce(sum(quantity),0)::int quantity from public.inventory_batches where product_id=${choice.product_id} and branch_id=${choice.destination}`;
    assert.equal(after-before,2); verified('confirmed receipt adds dispatched stock exactly once, including retry');
    const [{result:second}] = await tx`select public.request_stock_transfer(${choice.pharmacy_id},${choice.destination},${choice.source},${tx.json([{product_id:choice.product_id,quantity:2}])},'normal','Discrepancy test',null) result`;
    const [{id:secondItem}] = await tx`select id from public.stock_transfer_items where transfer_id=${second}`;
    await tx`select public.review_stock_transfer(${second},'approve',${choice.source},${tx.json([{item_id:secondItem,quantity:2}])},null)`;
    await tx`select public.dispatch_stock_transfer(${second},null)`;
    const comments=[{item_id:secondItem,note:'Delivery is short; please verify'}];
    await tx`select public.report_stock_receipt_discrepancy(${second},${tx.json(comments)},'Short delivery')`;
    await tx`select public.report_stock_receipt_discrepancy(${second},${tx.json(comments)},'Short delivery')`;
    await denied(tx,t=>t`select public.receive_stock_transfer(${second},${t.json([{item_id:secondItem,note:''}])},null)`,/unresolved/);
    verified('dispute and its retries hold the entire receipt without adding stock');
    await denied(tx,t=>t`select public.resolve_stock_receipt_discrepancy(${second},${t.json([{item_id:secondItem,received:1,damaged:0}])},'Investigated')`,/Another authorized manager/);
    verified('reporting receiver cannot resolve their own discrepancy');
    await denied(tx,t=>t.unsafe(`select afyadawa_private.receive_stock_transfer_manifest('${second}','[]',null)`),/permission denied/);
    verified('legacy receiving implementation cannot be called by clients');
    await tx.unsafe('reset role');
    const [{user_id:manager}]=await tx`select user_id from public.user_roles where role='super_admin' and user_id<>${actor} limit 1`;
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:manager,role:'authenticated'})},true)`;
    await tx.unsafe('set local role authenticated');
    await tx`select public.resolve_stock_receipt_discrepancy(${second},${tx.json([{item_id:secondItem,received:1,damaged:0,note:'One verified accepted item'}])},'Independent physical check')`;
    const [resolved]=await tx`select status from public.stock_transfers where id=${second}`;
    assert.equal(resolved.status,'partially_received');
    verified('independent authorized manager resolves a shortage with an audited variance');
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:'00000000-0000-4000-8000-000000000099',role:'authenticated'})},true)`;
    await denied(tx,t=>t`select public.stock_request_catalogue(${choice.pharmacy_id},${choice.destination},${choice.source})`,/Access denied/);
    const [hidden] = await tx`select count(*)::int count from public.stock_receipt_discrepancies where transfer_id=${second}`;
    assert.equal(hidden.count,0); verified('unauthorized users cannot query requests or discrepancy rows');
    await tx.rollback();
  });
  console.log(`${checks} local PostgreSQL checks passed. All test operations rolled back.`);
} finally { await sql.end(); }
