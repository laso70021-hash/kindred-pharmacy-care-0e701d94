import postgres from 'postgres';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!s.endsWith('.ts'))return n(s+'.ts',c);throw e;}}});
const {createPrimaryPermissions}=await import('../src/lib/primary-permissions.server.ts');
const db=postgres(process.env.CLOUDHIKE_DEVELOPMENT_DATABASE_URL,{max:2,prepare:false,onnotice(){}});
try{
 const actors=await db.begin(async tx=>{await tx`select set_config('afyadawa.rpc_definer','on',true)`;return tx`select r.user_id id,u.email from public.user_roles r join auth.users u on u.id=r.user_id where r.role='super_admin'`;});
 for(const actor of actors){
  const b=await createPrimaryPermissions(db).bootstrap({...actor,version:'test',method:'password'});
  const scope=await createPrimaryPermissions(db).check({...actor,version:'test',method:'password'},'e4d9a6e3-ce6d-41e4-8ec4-acdd95e33200','bfcfe7b2-0a41-44d1-a265-5d4516b08353','sales.history',false);
  console.log({profilePresent:!!b.profile,profileNamed:!!b.profile?.full_name,roles:b.roles,canReadSales:scope});
 }
 await db.begin(async tx=>{await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;const [r]=await tx`select public.get_public_delivery_tracking('00000000-0000-4000-8000-000000000000') result`;console.log({publicTrackingUnavailableId:r.result===null});});
 const rollback=Error('Rollback contact test');
 try{await db.begin(async tx=>{
  await tx`select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claim.role','anon',true),set_config('afyadawa.rpc_definer','off',true)`;
  await tx`insert into public.contact_submissions(full_name,email,message) values('Rollback test','test@example.invalid','Rollback only; no email sent')`;
  console.log({anonymousContactInsert:true});throw rollback;
 });}catch(e){if(e!==rollback)throw e;}
}catch(e){console.error({code:e.code,message:e.message});process.exitCode=1;}finally{await db.end({timeout:2});}

