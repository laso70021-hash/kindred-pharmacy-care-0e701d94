import postgres from 'postgres';
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,connect_timeout:15,onnotice(){}});
try {
 const result=await db.begin('read only',async tx=>{
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [state]=await tx`select (select count(*) from pharmacies)::int businesses,(select count(*) from sales)::int sales,(select count(*) from products)::int products,(select count(*) from afyadawa_primary.credentials)::int credentials,(select status from wholesale_orders where order_number='WO-261203-2B93A') selected_order_status,(select count(*) from wholesale_order_allocations a join wholesale_orders o on o.id=a.order_id where o.order_number='WO-261203-2B93A' and a.warehouse_status<>'legacy') selected_order_nonlegacy_allocations`;
  return state;
 });
 console.log(JSON.stringify({backend:'CloudHike development',...result}));
}catch(error){console.error(JSON.stringify({code:error.code,message:error.message}));process.exitCode=1;}finally{await db.end({timeout:2});}
