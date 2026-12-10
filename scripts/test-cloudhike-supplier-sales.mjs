import postgres from 'postgres';
import {readFile,writeFile} from 'node:fs/promises';
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1'||[process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target))throw Error('Explicit development target required');
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:60000},onnotice(){}}),rollback=Error('verified rollback');
try{
 if((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]?.runtime_environment!=='development')throw Error('Development marker required');
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  if(process.argv.includes('--candidate'))for(const name of ['0069_supplier_customer_accounts.sql','0070_supplier_manual_sales.sql','0071_supplier_invoice_notifications.sql','0072_supplier_sales_integration_guards.sql','0073_supplier_customer_connection_updates.sql','0074_supplier_invoice_lifecycle.sql','0075_supplier_business_supply_rules.sql','0076_supplier_draft_null_payload.sql']){
   if(!(await tx`select 1 from afyadawa_primary.extension_migrations where name=${name}`).length)await tx.unsafe(await readFile('cloudhike/migrations/'+name,'utf8')).simple();
  }
  if(process.argv.includes('--dump'))await writeFile('tmp/supplier-sale-candidate.sql',(await tx`select pg_get_functiondef('public.create_supplier_sale(uuid,uuid,jsonb,uuid)'::regprocedure) definition`)[0].definition,'utf8');
  await tx.unsafe(await readFile('cloudhike/tests/supplier-sales.sql','utf8')).simple();
  if(process.argv.includes('--regression'))for(const name of ['order-capacity.sql','checked-packing.sql','external-carriers.sql'])await tx.unsafe(await readFile('cloudhike/tests/'+name,'utf8')).simple();
  throw rollback;
 })}catch(e){if(e!==rollback)throw e}
 console.log('PASS supplier sales candidate and rollback fixtures');
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1}finally{await db.end({timeout:2})}
