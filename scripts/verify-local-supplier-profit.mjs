import postgres from 'postgres';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const sql=postgres({host:'127.0.0.1',port:55432,database:'postgres',username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}});
try {
  await sql.begin(async tx=>{
    const [{id:supplier}]=await tx`select id from public.pharmacies where business_type='supplier' limit 1`;
    const [{user_id:admin}]=await tx`select user_id from public.user_roles where role='super_admin' limit 1`;
    const [{owner_id:outsider}]=await tx`select owner_id from public.pharmacies where business_type='pharmacy' and owner_id<>${admin} limit 1`;
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:admin,role:'authenticated'})},true)`;
    await tx.unsafe('set local role authenticated');
    const [{member}]=await tx`select public.user_belongs_to_pharmacy(${supplier}) member`;
    assert.equal(member,false,'Regression check requires a platform admin who is not a supplier member');
    await tx`select * from public.wholesale_product_profit_costs(${supplier},now()-interval '1 day',now())`;
    console.log('PASS platform admin can read supplier profit without tenant membership');
    await assert.rejects(tx.savepoint(t=>t`select * from public.wholesale_product_profit_costs(${supplier},now(),now()-interval '1 day')`),/Invalid profit reporting window/);
    console.log('PASS invalid reporting windows remain rejected');
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:outsider,role:'authenticated'})},true)`;
    await assert.rejects(tx.savepoint(t=>t`select * from public.wholesale_product_profit_costs(${supplier},now()-interval '1 day',now())`),/Supplier profit access denied/);
    console.log('PASS unrelated business owner cannot access supplier costs');
    await tx`select set_config('request.jwt.claims','{}',true)`;
    await assert.rejects(tx.savepoint(t=>t`select * from public.wholesale_product_profit_costs(${supplier},now()-interval '1 day',now())`),/Supplier profit access denied/);
    console.log('PASS unauthenticated supplier profit access remains rejected');
    await tx.rollback();
  });
} finally {await sql.end();}
