import postgres from 'postgres';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return n(s+'.ts',c);throw e;}}});
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,connection:{statement_timeout:15000},onnotice(){}});
try{
const businesses=await db.begin('read only',async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;return tx`select p.id,p.owner_id,p.business_type,(select count(*)::int from sales s where s.pharmacy_id=p.id and s.payment_status is distinct from 'refunded') sales,(select coalesce(sum(total),0) from sales s where s.pharmacy_id=p.id and s.payment_status is distinct from 'refunded') total from pharmacies p order by id`;});
let checks=0;
for(const b of businesses){
 const args={_pharmacy:b.id,_branches:null,_starts_at:'1900-01-01T00:00:00Z',_ends_at:'2100-01-01T00:00:00Z',_include_costs:true};
 const actor={id:b.owner_id,email:'',version:'readonly-report-check',method:'password'};
 const run=(a,args)=>executeCloudQuery(db,a,{kind:'rpc',name:'dashboard_pos_records',args,requestId:crypto.randomUUID()});
 const start=performance.now(),r=await run(actor,args);assert.equal(r.error,null);assert.equal(r.data.sales.length,b.sales);assert.equal(r.data.sales.reduce((s,r)=>s+Number(r.total),0),Number(b.total));checks+=3;
 const blind=await run(actor,{...args,_include_costs:false});assert.equal(blind.error,null);assert.ok(blind.data.sales.every(s=>s.sale_items.every(i=>!('report_unit_cost' in i))));checks+=2;
 const empty=await run(actor,{...args,_branches:[]});assert.equal(empty.data.sales.length,0);assert.equal(empty.data.payments.length,0);checks+=2;
 const foreign=await db.begin('read only',async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;return tx`select id from branches where pharmacy_id<>${b.id} limit 1`;});
 await assert.rejects(run(actor,{...args,_branches:[foreign[0].id]}));checks++;
 await assert.rejects(run({...actor,id:crypto.randomUUID()},args));checks++;
 console.log(JSON.stringify({business:b.id,type:b.business_type,completeSales:r.data.sales.length,total:Number(b.total),elapsedMs:Math.round(performance.now()-start),unauthorizedDenied:true}));
}
console.log(JSON.stringify({passed:checks,businessDataWrites:false}));
}catch(e){console.error({message:e.message,code:e.code});process.exitCode=1;}finally{await db.end({timeout:2});}
