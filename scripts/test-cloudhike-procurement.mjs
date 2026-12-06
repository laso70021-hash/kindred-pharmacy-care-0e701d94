import postgres from 'postgres';
import {readFile} from 'node:fs/promises';
if(process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw Error('Development target required');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,onnotice(){},connection:{statement_timeout:60000}});
try{
 const [m]=await db`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
 if(m.runtime_environment!=='development')throw Error('Development marker required');
 for(const name of ['procurement-approval.sql','procurement-order-handoff.sql']){
  let sql=await readFile('cloudhike/tests/'+name,'utf8');
  sql=sql.replace(/begin;/i,"begin; select set_config('afyadawa.rpc_definer','on',true);").replace("execute 'set local role authenticated';","perform set_config('afyadawa.rpc_definer','off',true); perform set_config('request.jwt.claim.role','authenticated',true);");
  await db.unsafe(sql).simple();console.log('PASS CloudHike '+name+'; fixtures rolled back');
 }
}catch(error){await db.unsafe('rollback').catch(()=>{});console.error({code:error.code,message:error.message,where:error.where});process.exitCode=1;}finally{await db.end({timeout:2});}
