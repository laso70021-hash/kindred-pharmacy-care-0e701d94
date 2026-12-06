import postgres from 'postgres';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return n(s+'.ts',c);throw e;}}});
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
const {createCloudhikeDataClient}=await import('../src/lib/cloudhike-query-client.ts');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:2,prepare:false,connect_timeout:15,connection:{statement_timeout:15000},onnotice(){}});
try{
const businesses=await db.begin('read only',async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;return tx`select id,owner_id,business_type from pharmacies order by business_type desc,id`;});
let checks=0;
for(const business of businesses){
 console.log(JSON.stringify({checking:business.id,type:business.business_type}));
 const actor={id:business.owner_id,email:'',version:'dashboard-readonly',method:'password'};
 const client=createCloudhikeDataClient(input=>executeCloudQuery(db,actor,input));
 const collect=async(build)=>{const rows=[];for(let from=0;;from+=50){const result=await build(from,from+49);assert.equal(result.error,null);rows.push(...result.data);if(result.data.length<50)return {data:rows,error:null};}};
 const sales=await collect((from,to)=>client.from('sales').select('id,invoice_number,total,tax,created_at,cashier_id,customer_id,payment_method,payment_status,shift_id,sale_items(product_id,total_price,quantity,report_product_name,report_unit_cost)').eq('pharmacy_id',business.id).neq('payment_status','refunded').order('id').range(from,to));assert.equal(sales.error,null);checks++;
 const payments=await collect((from,to)=>client.from('sale_payments').select('id,sale_id,amount,payment_method,paid_at,sales!inner(pharmacy_id,branch_id,cashier_id,invoice_number,payment_status)').eq('sales.pharmacy_id',business.id).order('id').range(from,to));assert.equal(payments.error,null);checks++;
 const branches=await client.from('branches').select('id').eq('pharmacy_id',business.id);assert.equal(branches.error,null);assert.ok(branches.data.length);checks++;
 const access=await client.rpc('business_access_snapshot',{_pharmacy:business.id});assert.equal(access.error,null);checks++;
 const products=await client.rpc('workspace_products',{_pharmacy:business.id,_branches:null,_catalogue:false,_from:0,_to:9});assert.equal(products.error,null);checks++;
 let wholesale=[];
 if(business.business_type==='supplier'){
  const orders=await client.from('wholesale_orders').select('id,order_number,total_amount,reviewed_at,reviewed_by,buyer_pharmacy_id,payment_method,status,wholesale_order_items(id,supplier_product_id,product_name,total_price,quantity)').eq('supplier_id',business.id).in('status',['confirmed','preparing','dispatched','in_transit','delivered','completed']);assert.equal(orders.error,null);wholesale=orders.data;checks++;
  const costs=await client.rpc('wholesale_product_profit_costs',{_pharmacy:business.id,_starts_at:'2026-12-01T00:00:00Z',_ends_at:'2026-12-06T00:00:00Z'});assert.equal(costs.error,null);checks++;
  const pos=await client.rpc('has_business_permission',{_pharmacy:business.id,_branch:branches.data[0].id,_permission:'sales.create',_write:true});assert.equal(pos.error,null);assert.equal(pos.data,true);checks++;
 }
 console.log(JSON.stringify({business:business.id,type:business.business_type,posSales:sales.data.length,posTotal:sales.data.reduce((s,r)=>s+Number(r.total),0),payments:payments.data.length,confirmedWholesale:wholesale.length,wholesaleTotal:wholesale.reduce((s,r)=>s+Number(r.total_amount),0)}));
}
console.log(JSON.stringify({checksPassed:checks,businessDataWrites:false}));
}catch(e){console.error({message:e.message,code:e.code});process.exitCode=1;}finally{await db.end({timeout:2});}
