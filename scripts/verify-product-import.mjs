// Runs the supplied CSV through the real import RPC in a disposable local schema copy.
import postgres from 'postgres';
import * as XLSX from 'xlsx';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { restoreStockSnapshot } from './local-stock-db.mjs';
const file=process.argv[2];
if(!file)throw new Error('Pass the CSV path for isolated import verification.');
const book=XLSX.read(await readFile(file),{type:'buffer'});
const source=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{raw:false,defval:''});
const config={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...config,database:'postgres'}),name=`import_verify_${randomUUID().replaceAll('-','')}`;
let db;
try {
 await admin.unsafe(`create database "${name}"`);db=postgres({...config,database:name});await restoreStockSnapshot(db);
 await db.unsafe(await readFile('supabase/migrations/20261203150012_import_product_category_normalization.sql','utf8'));
 const [business]=await db`select p.id,p.owner_id,b.code from public.pharmacies p join public.branches b on b.pharmacy_id=p.id and b.is_active where p.business_type='pharmacy' and p.owner_id is not null limit 1`;
 const suffix=randomUUID().slice(0,8);
 // This verification explicitly tests catalogue mode. No fabricated receipt/supplier
 // evidence from the demonstration CSV is used to create stock or supplier identities.
 const rows=source.map((r,i)=>({name:r.name,sku:`VERIFY-${suffix}-${i}`,unit_of_measurement:r.unit_of_measurement,category_name:r.category_name,selling_price:r.selling_price,cost_price:r.cost_price,quantity:'0',is_active:'true',is_prescription_required:String(r.is_prescription_required).toLowerCase(),branch_code:business.code}));
 await db.begin(async tx=>{
  await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:business.owner_id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');
  const fp=randomUUID();
  const [{result}]=await tx`select public.import_business_rows(${business.id},'products',${tx.json(rows)},${fp},'Isolated supplied CSV verification') result`;
  assert.equal(result.status,'completed',JSON.stringify(result));assert.equal(result.successful_count,15);
  console.log('PASS all 15 supplied products import with source category names and unit aliases');
  const inserted=await tx`select p.unit_of_measurement,c.name category from public.products p join public.categories c on c.id=p.category_id and c.pharmacy_id=p.pharmacy_id where p.pharmacy_id=${business.id} and p.sku like ${`VERIFY-${suffix}-%`} order by p.sku`;
  assert.equal(inserted.length,15);assert.ok(inserted.every(r=>['box','outer','bottle','piece'].includes(r.unit_of_measurement)));
  console.log('PASS persisted canonical units and tenant-scoped category links');
  await assert.rejects(tx.savepoint(t=>t`select public.import_business_rows(${business.id},'products',${t.json(rows)},${fp},'Retry')`),/already processed/);
  console.log('PASS duplicate imports remain blocked');
  const category=`Rollback category ${suffix}`;
  const bad=[{...rows[0],sku:`ROLLBACK-${suffix}`,category_name:category},{...rows[1],sku:`ROLLBACK2-${suffix}`,selling_price:'invalid'}];
  const [{result:failed}]=await tx`select public.import_business_rows(${business.id},'products',${tx.json(bad)},${randomUUID()},'Rollback verification') result`;
  assert.equal(failed.status,'failed');assert.equal((await tx`select count(*)::int n from public.categories where pharmacy_id=${business.id} and name=${category}`)[0].n,0);
  assert.equal((await tx`select count(*)::int n from public.products where pharmacy_id=${business.id} and sku=${`ROLLBACK-${suffix}`}`)[0].n,0);
  console.log('PASS rejected imports roll back new categories and products together');
  await tx`select set_config('request.jwt.claims','{}',true)`;
  await assert.rejects(tx.savepoint(t=>t`select public.import_business_rows(${business.id},'products',${t.json(rows)},${randomUUID()},'Unauthorized verification')`),/permission denied|not permitted/i);
  console.log('PASS unauthenticated imports remain denied');
  await tx.rollback();
 });
 console.log('No production records were written. Disposable database removed.');
}finally{if(db)await db.end();await admin.unsafe(`drop database if exists "${name}" with(force)`);await admin.end();}
