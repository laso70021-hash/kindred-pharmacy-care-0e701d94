import postgres from 'postgres';
import {readFile} from 'node:fs/promises';
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1'||[process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target))throw Error('Explicit development target required');
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:60000},onnotice(){}}),rollback=Error('verified rollback');
try{
 const [marker]=await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
 if(marker?.runtime_environment!=='development')throw Error('Development marker required');
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  if(process.argv.includes('--candidate'))await tx.unsafe(await readFile('cloudhike/migrations/0061_order_capacity_limits.sql','utf8')).simple();
  await tx.unsafe(await readFile('cloudhike/tests/order-capacity.sql','utf8')).simple();throw rollback;
 });}catch(e){if(e!==rollback)throw e;}
 const competitor=postgres(target,{max:1,prepare:false,connect_timeout:15});
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [supplier]=await tx`select id from pharmacies where business_type='supplier' limit 1`;
  const key='supplier-order-capacity:'+supplier.id;
  await tx`select pg_advisory_xact_lock(hashtextextended(${key},481))`;
  await competitor.begin(async other=>{
   const [check]=await other`select pg_try_advisory_xact_lock(hashtextextended(${key},481)) locked`;
   if(check.locked)throw Error('Concurrent supplier capacity mutex was bypassed');
  });
 });}finally{await competitor.end({timeout:2});}
 console.log('PASS zero/expired stock blocked, oversized quotes and paid orders blocked, open orders counted, repeated lines checked, cancellation releases capacity, catalogue matches and concurrent capacity mutex; no stock movement, fixtures rolled back');
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1;}finally{await db.end({timeout:2});}
