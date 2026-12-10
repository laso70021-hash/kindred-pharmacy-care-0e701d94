import postgres from 'postgres';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){try{return next(s,c)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return next(s+'.ts',c);throw e}}});
const {nativeAccounts}=await import('../src/lib/native-accounts.server.ts');
const {createPrimarySessions}=await import('../src/lib/primary-session.server.ts');
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
const target=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
if(!target||process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1'||[process.env.CLOUDHIKE_DATABASE_URL,process.env.CLOUDHIKE_DIRECT_URL].includes(target))throw Error('Explicit development database required');
const db=postgres(target,{max:1,prepare:false,connect_timeout:15,onnotice(){}}),probe=postgres(target,{max:1,prepare:false,connect_timeout:15,onnotice(){}}),rollback=Error('Verified staff rollback');
let supplier;
try{
 try{await db.begin(async tx=>{
  assert.equal((await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`)[0]?.runtime_environment,'development');
  const nested=new Proxy(tx,{get(t,k){return k==='begin'?(fn)=>tx.savepoint(fn):Reflect.get(t,k)}});
  const config={db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY};
  const messages=[],accounts=nativeAccounts({...config,origin:'http://127.0.0.1:5173',send:async(...args)=>messages.push(args)}),sessions=createPrimarySessions({...config,isActive:async()=>true}),actors=[];
  for(const name of ['On-shift cashier','Assigned off-shift cashier']){
   const email=`staff-popup-${randomUUID()}@example.invalid`,password=randomBytes(24).toString('base64url');
   await accounts.signUp({email,password,fullName:`Rollback ${name}`});await accounts.redeem(messages.at(-1)[2].split('#native_verify=')[1]);
   const login=await sessions.password(email,password,'rollback-staff-popup');const actor=await sessions.authenticate(login.token,login.csrf);actors.push(actor);
  }
  const rpc=async(actor,name,args)=>executeCloudQuery(nested,actor,{kind:'rpc',name,args,requestId:randomUUID()});
  const call=async(actor,name,args)=>{const r=await rpc(actor,name,args);assert.equal(r.error,null,JSON.stringify(r.error));return r.data};
  for(const actor of actors)assert.equal(await call(actor,'is_platform_admin',{}),false);
  await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('afyadawa.test_staff_a',${actors[0].id},true),set_config('afyadawa.test_staff_b',${actors[1].id},true)`;
  // Reuse the canonical quote/payment setup, stopping before the original test starts checkout.
  let setup=(await readFile('cloudhike/tests/supplier-pos-checkout.sql','utf8')).split(' SELECT count(*) INTO before_sales')[0];
  setup=setup.replace(/ SELECT p.id INTO cashier FROM profiles p[^\n]*;/," cashier:=current_setting('afyadawa.test_staff_a')::uuid;");
  setup+=` PERFORM set_config('request.jwt.claim.sub',owner::text,true);
  INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,organization_access,is_active) VALUES(supplier,current_setting('afyadawa.test_staff_b')::uuid,'cashier',profile,'{}',true,true);
  PERFORM set_config('afyadawa.test_context',jsonb_build_object('supplier',supplier,'owner',owner,'warehouse',warehouse,'order',oid,'product',product,'batch',batch,'revision',(SELECT wo.revision FROM wholesale_orders wo WHERE wo.id=oid))::text,true); END $$;`;
  await tx.unsafe(setup).simple();
  const f=JSON.parse((await tx`select current_setting('afyadawa.test_context') value`)[0].value);supplier=f.supplier;
  const args={_supplier:f.supplier,_warehouse:f.warehouse},[a,b]=actors;
  const entry=async actor=>(await call(actor,'supplier_pos_order_inbox',args)).find(o=>o.id===f.order);
  await call(a,'manual_start_shift',{_pharmacy:f.supplier,_branch:f.warehouse,_minutes:480,_opening_cash:0});
  assert.equal((await entry(a)).eligible,true);assert.equal((await entry(b)).eligible,false);
  await tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${f.owner},true)`;
  await tx`select assign_supplier_pos_order(${f.supplier},${f.warehouse},${f.order},${b.id})`;
  assert.equal((await entry(a)).eligible,false);assert.equal((await entry(b)).eligible,true);
  await call(b,'acknowledge_supplier_orders',{_supplier:f.supplier,_orders:[{id:f.order,revision:f.revision,status:'payment_submitted'}]});
  assert.equal((await entry(b)).opened,true);assert.equal((await entry(a)).opened,false);
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  assert.equal((await tx`select quantity from inventory_batches where id=${f.batch}`)[0].quantity,20);
  assert.equal((await tx`select status from wholesale_orders where id=${f.order}`)[0].status,'payment_submitted');
  console.log('PASS signed-in normal staff: on-shift routing, exclusive off-shift assignment, per-user persistent popup dismissal');
  const checkout={...args,_order:f.order,_revision:f.revision,_request:randomUUID()};
  let offShiftDenied=false;
  try { await call(b,'checkout_supplier_pos_order',checkout); } catch(e) { assert.match(e.message,/Start your assigned shift/); offShiftDenied=true; }
  assert.ok(offShiftDenied,'Off-shift assignee must not confirm payment');
  await call(b,'manual_start_shift',{_pharmacy:f.supplier,_branch:f.warehouse,_minutes:480,_opening_cash:0});
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const before=(await tx`select count(*)::int n from sales where pharmacy_id=${f.supplier}`)[0].n;
  // Keep actor contexts sequential inside the one rollback transaction. A separate
  // connection verifies the real serialization lock that protects concurrent requests.
  const results=[await call(a,'checkout_supplier_pos_order',{...checkout,_request:randomUUID()}),await call(b,'checkout_supplier_pos_order',{...checkout,_request:randomUUID()})];
  assert.deepEqual(results,[f.order,f.order]);
  const lock=(await probe`select pg_try_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||${f.supplier}::text,481)) acquired`)[0];assert.equal(lock.acquired,false,'Another connection must wait for this supplier checkout transaction');
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  assert.equal((await tx`select quantity from inventory_batches where id=${f.batch}`)[0].quantity,17);
  assert.equal((await tx`select count(*)::int n from afyadawa_private.supplier_pos_checkouts where order_id=${f.order}`)[0].n,1);
  assert.equal((await tx`select count(*)::int n from audit_logs where entity_id=${f.order} and action='supplier_pos_order_confirmed'`)[0].n,1);
  assert.equal((await tx`select count(*)::int n from sales where pharmacy_id=${f.supplier}`)[0].n,before,'Incoming order checkout must not create a separate retail sale');
  assert.equal(await entry(a),undefined);assert.equal(await entry(b),undefined);
  console.log('PASS two staff confirmation requests: one original order, one confirmation, stock 20 → 17 once; separate connection cannot acquire checkout lock; both incoming queues cleared');
  throw rollback;
 })}catch(e){if(e!==rollback)throw e}
 assert.equal((await probe`select pg_try_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||${supplier}::text,481)) acquired`)[0].acquired,true);
 console.log('PASS all staff accounts, sessions, memberships, assignments, orders, stock and audit fixtures rolled back; no emails sent');
}catch(e){console.error({code:e.code,message:e.message,where:e.where});process.exitCode=1}finally{await db.end({timeout:2});await probe.end({timeout:2})}
