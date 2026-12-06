import postgres from 'postgres';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return n(s+'.ts',c);throw e;}}});
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:2,prepare:false,onnotice(){}});
try{
 const actors=await db.begin('read only',async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;return tx`select user_id id from public.user_roles where role='super_admin'`;});
 for(const a of actors.slice(0,1)){
  const actor={id:a.id,email:'',version:'readonly-test',method:'password'};
  for(const input of [{kind:'table',table:'sales',select:'*',orders:[{column:'created_at',ascending:false}]},{kind:'table',table:'inventory_batches',select:'*, products(name)'},{kind:'rpc',name:'admin_dashboard_records',args:{_from:null,_to:null}}]){
   try{const r=await executeCloudQuery(db,actor,{...input,requestId:crypto.randomUUID()});console.log(JSON.stringify({query:input.table??input.name,count:Array.isArray(r.data)?r.data.length:undefined,metrics:input.kind==='rpc'?r.data:undefined,error:r.error}));}catch(e){console.log(JSON.stringify({query:input.table??input.name,error:e.message,code:e.code}));}
  }
 }
 const counts=await db.begin('read only',async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;const [r]=await tx`select (select count(*) from sales) sales,(select sum(total) from sales) total,(select count(*) from wholesale_orders) wholesale_orders,(select count(*) from inventory_batches) batches`;return r;});
 console.log(JSON.stringify({nativeDatabase:counts}));
}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}