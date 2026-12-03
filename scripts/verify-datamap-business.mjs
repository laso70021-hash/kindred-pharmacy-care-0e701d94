// Real Postgres/RLS checks in a disposable local copy of the inspected production schema.
import postgres from 'postgres';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { restoreStockSnapshot } from './local-stock-db.mjs';
const config={host:'127.0.0.1',port:55432,username:'postgres',password:await readFile('.local-stock/password','utf8'),onnotice:()=>{}};
const admin=postgres({...config,database:'postgres'}),name=`datamap_verify_${randomUUID().replaceAll('-','')}`;let db;let checks=0;
const pass=s=>{checks++;console.log(`PASS ${s}`);};
try{
  await admin.unsafe(`create database "${name}"`);db=postgres({...config,database:name});await restoreStockSnapshot(db);
  await db.unsafe('create schema storage');await db.unsafe(await readFile('tmp/datamap-storage.local.sql','utf8'));
  await db.unsafe('alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert on storage.objects to authenticated;');
  await db.unsafe(await readFile('supabase/migrations/20261203144138_datamap_business_document_routing.sql','utf8'));
  pass('complete DataMap extension installs on the inspected schema');
  const [business]=await db`select p.id,p.owner_id,(select id from public.branches where pharmacy_id=p.id and is_active limit 1) branch from public.pharmacies p where business_type='pharmacy' and owner_id is not null limit 1`;
  const [{id:outsider}]=await db`select id from auth.users where id<>${business.owner_id} and id not in(select user_id from public.user_roles where role='super_admin') limit 1`;
  await db.begin(async tx=>{
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:business.owner_id,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');
    const fp='d'.repeat(64);
    const create=(t)=>t`select public.datamap_create_business_review(${business.id},${business.branch},'Isolated SQL verification.pdf',${fp},1,1,'application/pdf') result`;
    let review=(await create(tx))[0].result;
    assert.equal((await create(tx))[0].result.id,review.id);pass('duplicate upload retries reuse one private review');
    await tx`insert into storage.objects(id,bucket_id,name,owner_id) values(${randomUUID()},'datamap-originals',${review.original_path},${business.owner_id})`;
    pass('original upload policy allows only the authorized private review path');
    await assert.rejects(tx.savepoint(t=>t`select public.datamap_verify_business_original(${review.id},${business.owner_id},${fp})`),/permission denied/);pass('a browser cannot forge original-file verification');
    await tx.unsafe('reset role');
    await tx`select public.datamap_verify_business_original(${review.id},${business.owner_id},${fp})`;
    await tx.unsafe('set local role authenticated');
    await assert.rejects(tx.savepoint(t=>t`insert into storage.objects(id,bucket_id,name,owner_id) values(${randomUUID()},'datamap-originals','another-tenant/original',${business.owner_id})`),/row-level security/);pass('arbitrary original paths are rejected by storage RLS');
    // Isolated SQL fixture exercises archive integrity; no application or production mock data.
    const working={document_type:'sales_report',purpose:'SQL verification',summary:'Aggregate fixture for archive integrity',reporting_period:{starts_on:'2026-11-01',ends_on:'2026-11-30'},branch_name:null,currency:'TZS',revenue:null,order_count:null,revenue_basis:'unknown',records:[{section:'Report',fields:[{key:'Purpose',value:'Aggregate evidence only'}],source_refs:['p1']}],warnings:[],accounted_sources:['p1']};
    const payload={sections:[{index:0,hash:'e'.repeat(64),analysis:working}],working};
    review=(await tx`select public.datamap_save_business_review(${review.id},0,${tx.json(payload)},'analysis','Extracted original report') result`)[0].result;
    const changed={...payload,working:{...working,summary:'Reviewed wording'}};
    review=(await tx`select public.datamap_save_business_review(${review.id},${review.business_revision},${tx.json(changed)},'correction','Corrected summary after checking original') result`)[0].result;
    const [{count:versions}]=await tx`select count(*)::int count from public.datamap_business_versions where review_id=${review.id}`;
    assert.equal(versions,2);pass('extraction and manual corrections retain before/after revisions');
    await assert.rejects(tx.savepoint(t=>t`select public.datamap_save_business_review(${review.id},0,${t.json(changed)},'correction','Stale edit')`),/changed on another device/);pass('stale correction revisions cannot overwrite newer work');
    await assert.rejects(tx.savepoint(t=>t`select public.datamap_archive_business_report(${review.id},${review.business_revision},false)`),/explicitly confirm/);pass('historical saving requires explicit authorized confirmation');
    await tx.unsafe('reset role');
    const before=(await tx`select (select count(*) from public.sales) sales,(select count(*) from public.stock_movements) movements,(select coalesce(sum(quantity),0) from public.inventory_batches) stock`)[0];
    await tx.unsafe('set local role authenticated');
    const first=(await tx`select public.datamap_archive_business_report(${review.id},${review.business_revision},true) result`)[0].result;
    const retry=(await tx`select public.datamap_archive_business_report(${review.id},${review.business_revision},true) result`)[0].result;
    assert.equal(first.id,retry.id);assert.equal((await tx`select count(*)::int count from public.datamap_business_reports where review_id=${review.id}`)[0].count,1);pass('historical save retries create one archive');
    await assert.rejects(tx.savepoint(t=>t`select public.datamap_save_business_review(${review.id},${review.business_revision},${t.json(changed)},'correction','Attempted overwrite')`),/immutable/);pass('saved historical reports cannot be silently overwritten');
    await tx.unsafe('reset role');
    const after=(await tx`select (select count(*) from public.sales) sales,(select count(*) from public.stock_movements) movements,(select coalesce(sum(quantity),0) from public.inventory_batches) stock`)[0];
    assert.deepEqual(after,before);pass('aggregate archive does not create revenue, stock movements or inventory');
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:outsider,role:'authenticated'})},true)`;await tx.unsafe('set local role authenticated');
    assert.equal((await tx`select count(*)::int count from public.datamap_business_reports where id=${first.id}`)[0].count,0);
    await assert.rejects(tx.savepoint(t=>t`select public.datamap_archive_business_report(${review.id},${review.business_revision},true)`),/unavailable/);
    pass('cross-tenant users cannot read or commit the report');
    await tx.rollback();
  });
  console.log(`${checks} DataMap SQL checks passed. No production records were written.`);
}finally{if(db)await db.end();await admin.unsafe(`drop database if exists "${name}" with (force)`);await admin.end();}
