import postgres from 'postgres';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){try{return next(specifier,context);}catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!specifier.endsWith('.ts'))return next(specifier+'.ts',context);throw error;}}});
const {nativeAccounts}=await import('../src/lib/native-accounts.server.ts');
const {executeCloudQuery}=await import('../src/lib/cloudhike-query.server.ts');
import {randomUUID} from 'node:crypto';
if(process.env.CLOUDHIKE_AUTH_DEVELOPMENT!=='1')throw Error('Development only');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:1,prepare:false,onnotice(){}});
const rollback=new Error('ROLLBACK_TEST');let checks=0;
try{
 await db.begin(async tx=>{
  const [marker]=await tx`select runtime_environment from afyadawa_primary.workspace_state where singleton`;
  assert.equal(marker.runtime_environment,'development');
  const nested=new Proxy(tx,{get(target,key){return key==='begin'?callback=>tx.savepoint(callback):Reflect.get(target,key);}});
  const messages=[];const accounts=nativeAccounts({db:nested,project:process.env.CLOUDHIKE_SOURCE_PROJECT_ID,identityKey:process.env.CLOUDHIKE_PRIMARY_IDENTITY_KEY,lookupKey:process.env.CLOUDHIKE_PRIMARY_LOOKUP_KEY,origin:'http://127.0.0.1:8080',send:async(...args)=>messages.push(args)});
  const email='native-rollback-test@example.invalid',password='Test-private-pass-2026!';
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [plan]=await tx`select slug from public.subscription_plans where is_active is not false order by slug limit 1`;
  const signup=await accounts.signUp({email,password,fullName:'Rollback test',registration:{business_name:'Rollback test business',business_type:'pharmacy',plan_slug:plan.slug,billing_choice:'trial'}});
  assert.ok(signup.user.id);checks++;
  const [business]=await tx`select status from public.pharmacies where owner_id=${signup.user.id}`;
  assert.equal(business.status,'pending');checks++;
  const verify=messages[0][2].split('#native_verify=')[1];assert.equal(verify.length,43);checks++;
  const identity=await accounts.redeem(verify);assert.equal(identity.id,signup.user.id);checks++;
  await assert.rejects(accounts.redeem(verify));checks++;
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [role]=await tx`select count(*)::int count from public.user_roles where user_id=${identity.id}`;
  assert.equal(role.count,0);checks++;
  await accounts.requestReset(email);
  const reset=messages.at(-1)[2].split('#native_reset=')[1];
  await accounts.requestReset(email);
  const latestReset=messages.at(-1)[2].split('#native_reset=')[1];
  const changed=await accounts.redeem(latestReset,'Changed-private-pass-2026!');assert.notEqual(changed.version,identity.version);checks++;
  await assert.rejects(accounts.redeem(reset,password));checks++;
  await assert.rejects(accounts.redeem(latestReset,password));checks++;
  const actor={id:identity.id,email,version:changed.version,method:'password'};
  await assert.rejects(accounts.updatePassword(actor,actor.id,'🔒'.repeat(30)));checks++;
  for(const password_required of [true,false]){
   const r=await executeCloudQuery(nested,actor,{kind:'table',table:'account_onboarding',operation:'INSERT',values:{user_id:identity.id,password_required},onConflict:[],requestId:randomUUID()},true);
   assert.equal(r.error,null);assert.equal(r.data[0].password_required,password_required);checks++;
  }
  await assert.rejects(accounts.invitation(actor,'other@example.invalid','http://127.0.0.1:8080/set-password'));checks++;
  await assert.rejects(accounts.updatePassword(actor,'00000000-0000-4000-8000-000000000000',password));checks++;
  await tx`select set_config('afyadawa.rpc_definer','on',true)`;
  const [member]=await tx`select m.*,p.owner_id from public.pharmacy_memberships m join public.pharmacies p on p.id=m.pharmacy_id where p.owner_id is not null and m.access_role_id is not null and m.user_id<>p.owner_id and public.pharmacy_is_current(p.id) limit 1`;
  if(member){
   const input={kind:'table',table:'pharmacy_memberships',operation:'UPDATE',values:{is_active:member.is_active},filters:[{column:'id',op:'eq',value:member.id}],requestId:randomUUID()};
   await assert.rejects(executeCloudQuery(nested,actor,input));checks++;
   const rpc={kind:'rpc',name:'set_staff_access',args:{_pharmacy:member.pharmacy_id,_membership:member.id,_profile:member.access_role_id,_branches:member.branch_ids?.length?member.branch_ids:member.branch_id?[member.branch_id]:[],_organization:member.organization_access,_overrides:member.branch_permissions??{},_active:member.is_active},requestId:randomUUID()};
   await assert.rejects(executeCloudQuery(nested,actor,rpc));checks++;
   const own=await executeCloudQuery(nested,{...actor,id:member.owner_id},{...rpc,requestId:randomUUID()});assert.equal(own.error,null);checks++;
   await tx`select set_config('afyadawa.rpc_definer','on',true)`;
   const [product]=await tx`select id from public.products where pharmacy_id=${member.pharmacy_id} limit 1`;
   if(product){
    const path=member.pharmacy_id+'/'+randomUUID();
    await tx`insert into afyadawa_primary.file_links(bucket,path,object_key,owner_id,sha256,size) values('product-images',${path},${'rollback-only/'+path},${member.owner_id},${'0'.repeat(64)},1)`;
    const image={kind:'rpc',name:'attach_product_image',args:{_pharmacy:member.pharmacy_id,_product:product.id,_path:path,_if_missing:false},requestId:randomUUID()};
    await assert.rejects(executeCloudQuery(nested,actor,image));checks++;
    const owner={...actor,id:member.owner_id};
    assert.equal((await executeCloudQuery(nested,owner,image)).data,true);checks++;
    assert.equal((await executeCloudQuery(nested,owner,{...image,args:{...image.args,_if_missing:true},requestId:randomUUID()})).data,false);checks++;
    await assert.rejects(executeCloudQuery(nested,owner,{...image,args:{...image.args,_path:member.pharmacy_id+'/'+randomUUID()},requestId:randomUUID()}));checks++;
   }
  }
  await accounts.requestReset('unknown@example.invalid');assert.equal(messages.length,3);checks++;
  console.log(`CloudHike account checks passed: ${checks}; no emails sent; test records rolled back`);
  throw rollback;
 });
}catch(error){if(error!==rollback){console.error({code:error.code,message:error.message});process.exitCode=1;}}finally{await db.end({timeout:2});}
