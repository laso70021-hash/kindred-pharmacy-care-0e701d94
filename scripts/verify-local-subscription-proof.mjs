import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {restoreStockSnapshot} from './local-stock-db.mjs';
const config={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...config,database:'postgres'}),name=`billing_verify_${randomUUID().replaceAll('-','')}`;
const migration=await readFile('supabase/migrations/20261203165801_subscription_proof_without_receiving_accounts.sql','utf8');let db;
async function install(sql){
 if(!(await sql`select to_regclass('storage.objects') present`)[0].present){await sql.unsafe('create schema if not exists storage');await sql.unsafe(await readFile('tmp/datamap-storage.local.sql','utf8'));await sql.unsafe('alter table storage.objects enable row level security');}
 if(!(await sql`select position('Choose the payment method you used' in pg_get_functiondef('public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric)'::regprocedure))>0 installed`)[0].installed)await sql.unsafe(migration);
}
try{
 await admin.unsafe(`create database "${name}"`);db=postgres({...config,database:name});await restoreStockSnapshot(db);await install(db);
 const [business]=await db`select id,owner_id,status,plan_id,subscription_ends_at from public.pharmacies where owner_id is not null limit 1`;
 const [plan]=await db`select slug from public.subscription_plans where coalesce(price_tzs_annual,0)>0 and slug<>'enterprise' limit 1`;
 await db.begin(async tx=>{
  await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:business.owner_id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');
  const [{q}]=await tx`select public.subscription_checkout_quote(${business.id},${plan.slug},12) q`;
  const call=(t,method='bank_transfer',ref='LOCAL-REFERENCE',path='',amount=q.amount)=>t`select public.submit_subscription_checkout(${business.id},${plan.slug},12,${method},${ref},${path},${amount}) id`;
  await assert.rejects(tx.savepoint(t=>call(t,'bank_transfer','')),/reference or receipt/);
  await assert.rejects(tx.savepoint(t=>call(t,'invented')),/payment method/);
  await assert.rejects(tx.savepoint(t=>call(t,'bank_transfer','LOCAL-REFERENCE','',Number(q.amount)+1)),/Price changed/);
  await assert.rejects(tx.savepoint(t=>call(t,'bank_transfer','',`${randomUUID()}/receipt.pdf`)),/Invalid receipt/);
  console.log('PASS proof, method, price and private receipt ownership checks remain enforced');
  const [{id}]=await call(tx);
  const [payment]=await tx`select status,amount_tzs from public.subscription_payments where id=${id}`;
  assert.equal(payment.status,'pending');assert.equal(Number(payment.amount_tzs),Number(q.amount));
  console.log('PASS existing payment reference can be submitted without configured receiving accounts');
  await assert.rejects(tx.savepoint(t=>call(t)),/already awaiting review/);
  const [after]=await tx`select id,owner_id,status,plan_id,subscription_ends_at from public.pharmacies where id=${business.id}`;
  assert.deepEqual(after,business);
  console.log('PASS duplicate proofs are blocked; submitting does not activate or alter subscription');
  await tx.unsafe('reset role');
  const receiptId=randomUUID(),path=`${business.owner_id}/${receiptId}.pdf`;
  await tx`delete from public.subscription_payments where id=${id}`;
  await tx`insert into storage.objects(id,bucket_id,name,owner_id) values(${receiptId},'payment-receipts',${path},${business.owner_id})`;
  await tx.unsafe('set local role authenticated');await call(tx,'bank_transfer','',path);
  console.log('PASS owned PDF receipt can be submitted without a reference');
  await tx.unsafe('reset role');
  const [{id:outsider}]=await tx`select id from auth.users where id<>${business.owner_id} and id not in(select user_id from public.user_roles where role='super_admin') limit 1`;
  await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:outsider,role:'authenticated'})},true)`;
  await tx.unsafe('set local role authenticated');
  await assert.rejects(tx.savepoint(t=>call(t)),/Business owner required/);
  console.log('PASS another account cannot submit proofs for this business');
  await tx.rollback();
 });
 if(process.argv.includes('--install-local')){await install(admin);console.log('Installed only on loopback sandbox. Production unchanged.');}
}finally{if(db)await db.end();await admin.unsafe(`drop database if exists "${name}" with(force)`);await admin.end();}
