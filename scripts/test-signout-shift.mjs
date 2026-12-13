// Development-only integration test. Every account, sale and shift is rolled back.
import postgres from 'postgres';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){try{return next(specifier,context);}catch(error){
 if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!specifier.endsWith('.ts'))return next(specifier+'.ts',context);throw error;
}}});
const {nativeAccounts}=await import('../src/lib/native-accounts.server.ts');
const {createPrimarySessions}=await import('../src/lib/primary-session.server.ts');
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
assert.equal(process.env.CLOUDHIKE_AUTH_DEVELOPMENT,'1');
const url=process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL;
assert.ok(url);assert.notEqual(url,process.env.CLOUDHIKE_DIRECT_URL);
const db=postgres(url,{max:1,prepare:false,onnotice(){}}),rollback=new Error('ROLLBACK_SIGNOUT');
let checks=0;
try{
 await db.begin(async tx=>{
  const [marker]=await tx`select current_database() name,runtime_environment from afyadawa_primary.workspace_state where singleton`;
  assert.equal(marker.name,'p_d9be6e059372');assert.equal(marker.runtime_environment,'development');
  const nested=new Proxy(tx,{get:(target,key)=>key==='begin'?(callback)=>tx.savepoint(callback):Reflect.get(target,key)});
  const config={db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,isActive:async()=>true};
  const mail=[],accounts=nativeAccounts({...config,origin:'http://127.0.0.1:5173',send:async(...args)=>mail.push(args)});
  const sessions=createPrimarySessions(config);
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const adminSignup=await accounts.signUp({email:randomUUID()+'@signout-admin.invalid',password:randomUUID()+'Aa9!',fullName:'Rollback admin'});
  const admin={user_id:adminSignup.user.id};
  await tx`insert into public.user_roles(user_id,role) values(${admin.user_id},'super_admin') on conflict do nothing`;
  const actorContext=async uid=>tx`select set_config('afyadawa.rpc_definer','on',true),set_config('request.jwt.claim.sub',${uid},true),set_config('request.jwt.claim.role','authenticated',true),set_config('request.jwt.claims',${JSON.stringify({sub:uid,role:'authenticated'})},true)`;
  async function fixture(type){
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [plan]=await tx`select slug from public.subscription_plans where is_active is not false order by slug limit 1`;
   const email=randomUUID()+'@signout-test.invalid',password=randomUUID()+'Aa9!';
   const signup=await accounts.signUp({email,password,fullName:'Logout test',registration:{business_name:'Rollback '+type,business_type:type,plan_slug:plan.slug,billing_choice:'trial'}});
   const identity=await accounts.redeem(mail.at(-1)[2].split('#native_verify=')[1]);
   await actorContext(admin.user_id);
   const [business]=await tx`update public.pharmacies set status='trial',trial_ends_at=now()+interval '30 days' where owner_id=${identity.id} returning id`;
   let [branch]=await tx`select id from public.branches where pharmacy_id=${business.id} limit 1`;
   if(!branch)[branch]=await tx`insert into public.branches(pharmacy_id,name,code,is_active) values(${business.id},'Rollback','TEST',true) returning id`;
   const noShift=await sessions.password(email,password,'no-shift-test');
   await sessions.logout(noShift.token,noShift.csrf);
   assert.equal((await tx`select count(*)::int n from public.employee_shifts where user_id=${identity.id}`)[0].n,0);checks++;
   await actorContext(identity.id);
   const [shift]=await tx`select public.manual_start_shift(${business.id},${branch.id},480,0,'Rollback only') id`;
   return {uid:signup.user.id,pid:business.id,bid:branch.id,sid:shift.id,email,password};
  }
  const pharmacy=await fixture('pharmacy'),supplier=await fixture('supplier');
  const login=await sessions.password(pharmacy.email,pharmacy.password,'logout-test');
  const second=await sessions.password(pharmacy.email,pharmacy.password,'logout-test');
  const staleActor=await sessions.authenticate(login.token,login.csrf);
  await actorContext(pharmacy.uid);
  const [product]=await tx`insert into public.products(pharmacy_id,name,sku,selling_price,cost_price) values(${pharmacy.pid},'Rollback medicine','LOGOUT-TEST',100,40) returning id`;
  await tx`insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) values(${pharmacy.pid},${pharmacy.bid},${product.id},'LOGOUT',10,40,current_date+365)`;
  await tx`select public.create_sale(${pharmacy.pid},${pharmacy.bid},${tx.json([{product_id:product.id,quantity:2}])},'cash',0,'Rollback logout sale')`;
  const [before]=await tx`select to_jsonb(s) value from public.employee_shifts s where id=${pharmacy.sid}`;
  const [otherBefore]=await tx`select to_jsonb(s) value from public.employee_shifts s where id=${supplier.sid}`;
  const salesBefore=await tx`select to_jsonb(s) value from public.sales s where pharmacy_id=${pharmacy.pid} order by id`;
  const stockBefore=await tx`select to_jsonb(s) value from public.inventory_batches s where pharmacy_id=${pharmacy.pid} order by id`;
  const reportCount=async()=>tx`select (select count(*)::int from public.shift_report_deliveries) reports`;
  const reportsBefore=await reportCount();
  await assert.rejects(sessions.logout(login.token,'not-a-valid-csrf',true),e=>e.code==='CSRF_REJECTED');checks++;
  assert.equal((await tx`select status from public.employee_shifts where id=${pharmacy.sid}`)[0].status,'active');checks++;
  await sessions.logout(login.token,login.csrf,true);
  const [paused]=await tx`select to_jsonb(s) value from public.employee_shifts s where id=${pharmacy.sid}`;
  assert.equal(paused.value.status,'on_break');assert.ok(paused.value.break_started_at);assert.equal(paused.value.ended_at,null);checks++;
  const mutable=['status','break_started_at','updated_at'];
  const stable=row=>Object.fromEntries(Object.entries(row).filter(([key])=>!mutable.includes(key)));
  assert.deepEqual(stable(paused.value),stable(before.value));checks++;
  assert.deepEqual((await tx`select to_jsonb(s) value from public.employee_shifts s where id=${supplier.sid}`)[0],otherBefore);checks++;
  assert.deepEqual(await tx`select to_jsonb(s) value from public.sales s where pharmacy_id=${pharmacy.pid} order by id`,salesBefore);checks++;
  assert.deepEqual(await tx`select to_jsonb(s) value from public.inventory_batches s where pharmacy_id=${pharmacy.pid} order by id`,stockBefore);checks++;
  assert.deepEqual(await reportCount(),reportsBefore);checks++;
  await assert.rejects(sessions.authenticate(login.token),e=>e.code==='INVALID_SESSION');
  await assert.rejects(sessions.authenticate(second.token),e=>e.code==='INVALID_SESSION');checks+=2;
  await assert.rejects(executeCloudQuery(nested,staleActor,{requestId:randomUUID(),kind:'rpc',name:'shift_action',args:{_pharmacy:pharmacy.pid,_action:'resume'}}),e=>e.code==='INVALID_SESSION');checks++;
  const fresh=await sessions.password(pharmacy.email,pharmacy.password,'logout-test');
  assert.equal((await tx`select status from public.employee_shifts where id=${pharmacy.sid}`)[0].status,'on_break');checks++;
  await sessions.logout(fresh.token,fresh.csrf);
  assert.deepEqual((await tx`select to_jsonb(s) value from public.employee_shifts s where id=${pharmacy.sid}`)[0],paused);checks++;
  assert.equal((await tx`select count(*)::int n from public.shift_events where shift_id=${pharmacy.sid} and action='break'`)[0].n,1);checks++;
  const resumeLogin=await sessions.password(pharmacy.email,pharmacy.password,'logout-test');
  const resumeActor=await sessions.authenticate(resumeLogin.token,resumeLogin.csrf);
  // A fixed past break proves resume excludes paused time, without waiting/backdating a real employee.
  await actorContext(pharmacy.uid);
  await tx`update public.employee_shifts set break_started_at=now()-interval '5 minutes' where id=${pharmacy.sid}`;
  await executeCloudQuery(nested,resumeActor,{requestId:randomUUID(),kind:'rpc',name:'shift_action',args:{_pharmacy:pharmacy.pid,_action:'resume'}});
  const [resumed]=await tx`select status,break_seconds,break_started_at,ended_at from public.employee_shifts where id=${pharmacy.sid}`;
  assert.equal(resumed.status,'active');assert.ok(resumed.break_seconds>=300);assert.equal(resumed.break_started_at,null);assert.equal(resumed.ended_at,null);checks++;
  await assert.rejects(executeCloudQuery(nested,resumeActor,{requestId:randomUUID(),kind:'rpc',name:'shift_action',args:{_pharmacy:supplier.pid,_action:'break'}}));checks++;
  // Expired plans still allow an own-shift logout pause, but do not permit resume.
  await actorContext(admin.user_id);
  await tx`update public.pharmacies set trial_ends_at=now()-interval '1 day' where id=${pharmacy.pid}`;
  await sessions.logout(resumeLogin.token,resumeLogin.csrf);
  assert.equal((await tx`select status from public.employee_shifts where id=${pharmacy.sid}`)[0].status,'on_break');checks++;
  const expired=await sessions.password(pharmacy.email,pharmacy.password,'logout-test');
  await assert.rejects(executeCloudQuery(nested,await sessions.authenticate(expired.token,expired.csrf),{requestId:randomUUID(),kind:'rpc',name:'shift_action',args:{_pharmacy:pharmacy.pid,_action:'resume'}}));checks++;
  const supplierLogin=await sessions.password(supplier.email,supplier.password,'supplier-logout-test');
  // Fault injection: a failed canonical pause rolls back session revocation as well.
  await tx.unsafe(`create function pg_temp.reject_logout_pause() returns trigger language plpgsql as $$ begin if new.action='break' then raise exception 'Rollback injected pause failure'; end if; return new; end $$`);
  await tx.unsafe(`create trigger rollback_logout_failure before insert on public.shift_events for each row execute function pg_temp.reject_logout_pause()`);
  await assert.rejects(sessions.logout(supplierLogin.token,supplierLogin.csrf),/Rollback injected pause failure/);checks++;
  assert.equal((await sessions.authenticate(supplierLogin.token)).id,supplier.uid);checks++;
  assert.equal((await tx`select status from public.employee_shifts where id=${supplier.sid}`)[0].status,'active');checks++;
  await tx.unsafe('drop trigger rollback_logout_failure on public.shift_events');
  await sessions.logout(supplierLogin.token,supplierLogin.csrf);
  assert.equal((await tx`select status from public.employee_shifts where id=${supplier.sid}`)[0].status,'on_break');checks++;
  // The helper is not a callable browser RPC and has no client grants.
  const [grant]=await tx`select coalesce(bool_or(a.grantee=0 and a.privilege_type='EXECUTE'),false) public_execute from pg_proc p cross join lateral aclexplode(p.proacl) a where p.oid='afyadawa_auth_impl.pause_own_shift_for_logout()'::regprocedure`;
  assert.equal(grant.public_execute,false);checks++;
  throw rollback;
 });
}catch(error){if(error!==rollback)throw error;}finally{await db.end({timeout:2});}
console.log(JSON.stringify({passed:checks,rolledBack:true,realEmailsSent:0}));
