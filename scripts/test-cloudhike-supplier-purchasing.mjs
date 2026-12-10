import postgres from 'postgres';
import {readFile} from 'node:fs/promises';
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1'||[process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target))throw Error('Explicit development target required');
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:180000},onnotice(){}}),rollback=Error('Verified rollback');
try{
 if((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]?.runtime_environment!=='development')throw Error('Development marker required');
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  for(const file of ['0082_supplier_purchasing.sql','0083_purchase_return_credit_rounding.sql',...(process.argv.includes('--pos')?['0084_supplier_pos_order_checkout.sql','0085_pos_checkout_warehouse_permissions.sql','0086_supplier_pos_order_alerts.sql','0087_order_push_events.sql']:[])]){
   if(process.argv.includes('--candidate')&&!(await tx`select 1 from afyadawa_primary.extension_migrations where name=${file}`).length)await tx.unsafe(await readFile('cloudhike/migrations/'+file,'utf8')).simple();
  }
  if(!process.argv.includes('--definitions-only'))await tx.unsafe(await readFile('cloudhike/tests/supplier-purchasing.sql','utf8')).simple();
  if(process.argv.includes('--pos')&&!process.argv.includes('--definitions-only'))await tx.unsafe(await readFile('cloudhike/tests/supplier-pos-checkout.sql','utf8')).simple();
  if(process.argv.includes('--regression')){
   for(const name of ['procurement-order-handoff.sql','cloudhike-receiving-orders.sql']){
    await tx.unsafe((await readFile('cloudhike/tests/'+name,'utf8')).replace(/^\s*(?:BEGIN|ROLLBACK);\s*$/gmi,'' ).replace(/execute 'set local role authenticated';/gi,"PERFORM set_config('request.jwt.claim.role','authenticated',true);")).simple();
    await tx.unsafe('RESET ROLE; SELECT set_config(\'afyadawa.rpc_definer\',\'on\',true)').simple();
   }
  }
  throw rollback;
 })}catch(e){if(e!==rollback)throw e}
 console.log('PASS supplier purchasing; all fixture changes rolled back');
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1}finally{await db.end({timeout:2})}
