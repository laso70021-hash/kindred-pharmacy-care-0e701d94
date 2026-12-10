import postgres from "postgres";
import { readFile } from "node:fs/promises";
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=="1"||[process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target))throw Error("Explicit development target required");
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:120000},onnotice(){}}),rollback=Error("Verified rollback");
try{
 if((await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]?.runtime_environment!=="development")throw Error("Development marker required");
 try{await db.begin(async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  for(const file of ["0077_linked_sales_returns.sql","0078_return_credit_rounding.sql","0079_business_customer_returns.sql","0080_sales_ledger_employee_names.sql"]){
   if(process.argv.includes("--candidate")&&!(await tx`select 1 from afyadawa_primary.extension_migrations where name=${file}`).length)await tx.unsafe(await readFile("cloudhike/migrations/"+file,"utf8")).simple();
  }
  await tx.unsafe(await readFile("cloudhike/tests/supplier-sales.sql","utf8")).simple();
  if(!process.argv.includes("--definitions-only"))await tx.unsafe(await readFile("cloudhike/tests/sales-returns.sql","utf8")).simple();
  throw rollback;
 })}catch(e){if(e!==rollback)throw e}
 console.log("PASS linked sales returns and supplier-sale regression fixtures; all changes rolled back");
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1}finally{await db.end({timeout:2})}
