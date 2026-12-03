import postgres from 'postgres';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {restoreStockSnapshot} from './local-stock-db.mjs';
const config={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...config,database:'postgres'}),name=`context_verify_${randomUUID().replaceAll('-','')}`;let db;
try{
 await admin.unsafe(`create database "${name}"`);db=postgres({...config,database:name});await restoreStockSnapshot(db);
 await db.unsafe('alter table auth.users add column deleted_at timestamptz, add column banned_until timestamptz; update auth.users set email_confirmed_at=now();');
 await db.unsafe(await readFile('supabase/migrations/20261203153533_continuity_connected_context.sql','utf8'));
 const rows=await db`select id,owner_id,business_type from public.pharmacies where business_type in ('pharmacy','supplier') order by business_type`;
 const [{user_id:adminId}]=await db`select user_id from public.user_roles where role='super_admin' limit 1`;
 for(const type of ['pharmacy','supplier']){
  const business=rows.find(r=>r.business_type===type);assert.ok(business);
  const actor=business.owner_id??adminId;
  const [{result}]=await db.begin(async tx=>{
   await tx`select set_config('request.jwt.claims','{"role":"service_role"}',true)`;
   return tx`select public.continuity_source_context(${actor}) result`;
  });
  assert.ok(result.branches.some(b=>b.pharmacyId===business.id),`${type} live branches missing`);
  // Independently check every returned branch using the same caller's current permissions.
  for(const branch of result.branches)await db.begin(async tx=>{
   await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:actor,role:'authenticated'})},true)`;
   assert.equal((await tx`select public.can_access_branch(${branch.pharmacyId},${branch.id}) allowed`)[0].allowed,true);
   assert.equal((await tx`select public.has_business_permission(${branch.pharmacyId},${branch.id},'sales.create',true) allowed`)[0].allowed,true);
  });
  console.log(`PASS ${type} connected checkout uses live authorized branches without standby certificates`);
 }
 const resultFor=async id=>db.begin(async tx=>{await tx`select set_config('request.jwt.claims','{"role":"service_role"}',true)`;return (await tx`select public.continuity_source_context(${id}) result`)[0].result;});
 assert.equal((await resultFor(adminId)).isAdministrator,true);
 const owner=rows.find(r=>r.owner_id&&r.owner_id!==adminId);assert.ok(owner);assert.equal((await resultFor(owner.owner_id)).isAdministrator,false);
 console.log('PASS only actual platform administrators receive provider diagnostics');
 await db`update auth.users set banned_until=now()+interval '1 hour' where id=${owner.owner_id}`;
 await assert.rejects(resultFor(owner.owner_id),/Sign in again/);
 console.log('PASS banned accounts cannot use cached identity for connected checkout');
 await db.begin(async tx=>{
  await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:owner.owner_id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');
  await assert.rejects(tx.savepoint(t=>t`select public.continuity_source_context(${adminId})`),/permission denied/);
 });
 console.log('PASS browsers cannot invoke the service-only identity context');
 console.log('No production records were changed.');
}finally{if(db)await db.end();await admin.unsafe(`drop database if exists "${name}" with(force)`);await admin.end();}
