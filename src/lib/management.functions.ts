import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireCloudHikeAuth } from '@/lib/cloudhike-auth-middleware';
import { recordInput, safeRecordValues,guardAdminDeletion } from './management';

export const manageRecord=createServerFn({method:'POST'}).middleware([requireCloudHikeAuth]).inputValidator((v:unknown)=>recordInput.parse(v)).handler(async({data,context})=>{
 const {data:admin}=await context.cloudhike.rpc('is_platform_admin');
 if((data.kind==='profiles'||data.kind==='pharmacies')&&!admin)throw new Error('Administrator access required.');
 if(data.kind==='profiles'&&data.action==='delete'){
  const {data:roles,error}=await context.cloudhike.from('user_roles').select('user_id').eq('role','super_admin');if(error)throw error;
  guardAdminDeletion(context.userId,data.id,(roles??[]).some(r=>r.user_id===data.id),new Set((roles??[]).map(r=>r.user_id)).size);
  // Only accounts without operational history can be permanently removed.
  const {cloudhikeAdmin}=await import('@/lib/cloudhike-server-client.server');
  if((roles??[]).some(r=>r.user_id===data.id))throw new Error('Remove this administrator role before deleting the account.');
  const history=await Promise.all([
   cloudhikeAdmin.from('pharmacies').select('id',{count:'exact',head:true}).eq('owner_id',data.id),
   cloudhikeAdmin.from('pharmacy_memberships').select('id',{count:'exact',head:true}).eq('user_id',data.id),
   cloudhikeAdmin.from('sales').select('id',{count:'exact',head:true}).eq('cashier_id',data.id),
   cloudhikeAdmin.from('audit_logs').select('id',{count:'exact',head:true}).eq('user_id',data.id),
  ]);
  for(const h of history){if(h.error)throw h.error;if(h.count)throw new Error('This account has business or audit history. Remove workspace access instead of deleting it.');}
  const {error:e}=await cloudhikeAdmin.auth.admin.deleteUser(data.id);if(e)throw new Error('Account could not be deleted. It may have linked records.');
 }else{
  if(data.kind==='pharmacies'&&data.action==='delete'){
   const linked=await Promise.all([
    context.cloudhike.from('branches').select('id',{count:'exact',head:true}).eq('pharmacy_id',data.id),
    context.cloudhike.from('sales').select('id',{count:'exact',head:true}).eq('pharmacy_id',data.id),
    context.cloudhike.from('pharmacy_memberships').select('id',{count:'exact',head:true}).eq('pharmacy_id',data.id),
    context.cloudhike.from('products').select('id',{count:'exact',head:true}).eq('pharmacy_id',data.id),
    context.cloudhike.from('wholesale_orders').select('id',{count:'exact',head:true}).or(`buyer_pharmacy_id.eq.${data.id},supplier_id.eq.${data.id}`),
   ]);
   if(linked.some(r=>r.error||r.count))throw new Error('This business has linked records. Suspend it from the business list instead of deleting its history.');
  }
  const values=safeRecordValues(data.kind,data.values);
  if(data.action==='deactivate'&&data.kind!=='suppliers')throw new Error('This record cannot be deactivated here.');
  const result=data.action==='delete'?await context.cloudhike.from(data.kind).delete().eq('id',data.id).select('id'):
   data.kind==='suppliers'?await context.cloudhike.from('suppliers').update(data.action==='deactivate'?{is_active:false}:values).eq('id',data.id).select('id'):
   data.kind==='customers'?await context.cloudhike.from('customers').update({
    ...('full_name' in values?{full_name:z.string().parse(values['full_name'])}:{}),
    ...('email' in values?{email:values['email']??null}:{}),...('phone' in values?{phone:values['phone']??null}:{}),...('address' in values?{address:values['address']??null}:{}),...('allergies' in values?{allergies:values['allergies']??null}:{}),...('chronic_conditions' in values?{chronic_conditions:values['chronic_conditions']??null}:{})
   }).eq('id',data.id).select('id'):
   data.kind==='profiles'?await context.cloudhike.from('profiles').update({...('full_name' in values?{full_name:values['full_name']??null}:{}),...('phone' in values?{phone:values['phone']??null}:{})}).eq('id',data.id).select('id'):
   await context.cloudhike.from('pharmacies').update({
    ...('name' in values?{name:z.string().parse(values['name'])}:{}),...('owner_name' in values?{owner_name:values['owner_name']??null}:{}),...('email' in values?{email:values['email']??null}:{}),...('phone' in values?{phone:values['phone']??null}:{}),...('address' in values?{address:values['address']??null}:{}),...('city' in values?{city:values['city']??null}:{}),...('registration_number' in values?{registration_number:values['registration_number']??null}:{}),...('tax_number' in values?{tax_number:values['tax_number']??null}:{})
   }).eq('id',data.id).select('id');
  if(result.error){if(result.error.code==='23503')throw new Error('Linked records prevent deletion. Keep the history and deactivate this record instead.');throw new Error(result.error.message);}
  if(!result.data?.length)throw new Error('Record not found or permission denied.');
 }
 if(admin){await context.cloudhike.from('audit_logs').insert({user_id:context.userId,action:`record_${data.action}`,entity:data.kind,entity_id:data.id});}
 return {ok:true};
});

export const setPharmacyOwnerTemporaryPassword=createServerFn({method:'POST'}).middleware([requireCloudHikeAuth]).inputValidator((v:unknown)=>z.object({pharmacyId:z.string().uuid(),temporaryPassword:z.string().min(8).max(128)}).parse(v)).handler(async({data,context})=>{
 const {data:isAdmin,error:adminError}=await context.cloudhike.rpc('is_platform_admin');
 if(adminError)throw adminError;
 if(!isAdmin)throw new Error('Administrator access required.');
 const {data:pharmacy,error:pharmacyError}=await context.cloudhike.from('pharmacies').select('owner_id').eq('id',data.pharmacyId).eq('business_type','pharmacy').maybeSingle();
 if(pharmacyError)throw pharmacyError;
 if(!pharmacy?.owner_id)throw new Error('Pharmacy owner account not found.');
 if(pharmacy.owner_id===context.userId)throw new Error('Use your account settings to change your own password.');
 const {cloudhikeAdmin}=await import('@/lib/cloudhike-server-client.server');
 const {data:adminRole,error:roleError}=await cloudhikeAdmin.from('user_roles').select('user_id').eq('user_id',pharmacy.owner_id).eq('role','super_admin').maybeSingle();
 if(roleError)throw roleError;
 if(adminRole)throw new Error('Platform administrator passwords cannot be changed here.');
 const {data:previousOnboarding,error:onboardingReadError}=await cloudhikeAdmin.from('account_onboarding').select('password_required').eq('user_id',pharmacy.owner_id).maybeSingle();
 if(onboardingReadError)throw onboardingReadError;
 const {error:onboardingError}=await cloudhikeAdmin.from('account_onboarding').upsert({user_id:pharmacy.owner_id,password_required:true});
 if(onboardingError)throw onboardingError;
 const {error:passwordError}=await cloudhikeAdmin.auth.admin.updateUserById(pharmacy.owner_id,{password:data.temporaryPassword});
 if(passwordError){
  const {error:restoreError}=await cloudhikeAdmin.from('account_onboarding').upsert({user_id:pharmacy.owner_id,password_required:previousOnboarding?.password_required??false});
  if(restoreError)throw new Error('Password could not be set, and the account setup state could not be restored. Contact support.');
  throw new Error('Could not set the temporary password.');
 }
 const {error:auditError}=await context.cloudhike.from('audit_logs').insert({user_id:context.userId,action:'admin_set_temporary_password',entity:'pharmacies',entity_id:data.pharmacyId});
 if(auditError)throw new Error('Temporary password was set, but the audit log could not be saved. Contact support before sharing it.');
 return {ok:true};
});

export const sendRecordEmail=createServerFn({method:'POST'}).middleware([requireCloudHikeAuth]).inputValidator((v:unknown)=>z.object({kind:z.enum(['customers','suppliers','pharmacies','pharmacy_invites']),id:z.string().uuid(),invite:z.boolean().default(false)}).parse(v)).handler(async({data,context})=>{
 const {data:record,error}=await context.cloudhike.from(data.kind).select('*').eq('id',data.id).single();if(error||!record)throw new Error('Record not found or permission denied.');
 const {data:admin}=await context.cloudhike.rpc('is_platform_admin');
 const pid='pharmacy_id' in record?record.pharmacy_id:data.kind==='pharmacies'?record.id:null;
 if(!admin){if(!pid)throw new Error('Permission denied.');const {data:allowed}=await context.cloudhike.rpc('can_write_pharmacy',{_pharmacy_id:pid,_roles:data.kind==='customers'?['manager','cashier','pharmacist']:['manager','inventory_manager']});if(!allowed)throw new Error('Permission denied.');if(data.kind==='pharmacy_invites'){const {data:owner}=await context.cloudhike.rpc('is_pharmacy_owner',{_pharmacy_id:pid});if(!owner)throw new Error('Only the business owner can send team invitations.');}}
 const email=z.string().email().parse(record.email?.trim().toLowerCase());
 const {sendAppEmail}=await import('./cloudhike-email.server');
 const origin=process.env['CLOUDHIKE_AUTH_ORIGIN']||process.env['APP_ORIGIN']||'https://www.afyadawa.co.tz';
 if(!data.invite&&data.kind!=='pharmacy_invites')return sendAppEmail(email,'Your details were added — Afyadawa','Your contact details have been added to Afyadawa. If you did not expect this, contact info@swahivo.com.',`record-confirm:${data.kind}:${data.id}`);
 if(data.kind==='pharmacy_invites'&&'status' in record&&record.status!=='pending')throw new Error('This invitation is no longer pending.');
 const {cloudhikeAdmin}=await import('@/lib/cloudhike-server-client.server');
 // generateLink prepares a verification link; only clicking the email confirms ownership.
 const generated=await cloudhikeAdmin.auth.admin.generateLink({type:'invite',email,options:{redirectTo:`${origin}/set-password`}});
 if(generated.error){
  if(!['email_exists','user_already_exists'].includes(generated.error.code??''))throw new Error('Could not generate the account invitation.');
  const {data:profile}=await cloudhikeAdmin.from('profiles').select('id').eq('email',email).maybeSingle();
  if(profile){const {data:onboarding}=await cloudhikeAdmin.from('account_onboarding').select('password_required').eq('user_id',profile.id).maybeSingle();
   if(onboarding?.password_required){const recovery=await cloudhikeAdmin.auth.admin.generateLink({type:'recovery',email,options:{redirectTo:`${origin}/set-password`}});if(recovery.error)throw new Error('Could not regenerate the invitation.');return sendAppEmail(email,'Set your password — Afyadawa',`Verify your email and set your password: ${recovery.data.properties.action_link}`,`invite-recovery:${data.kind}:${data.id}:${Math.floor(Date.now()/86400000)}`);}
  }
  return sendAppEmail(email,'You are invited — Afyadawa',`Sign in to Afyadawa at ${origin}/auth to view your invitations. Your existing password has not changed.`,`existing-invite:${data.kind}:${data.id}`);
 }
 const invited=generated.data.user;if(!invited||!generated.data.properties.action_link)throw new Error('Could not generate the account invitation.');
 const {error:onboardError}=await cloudhikeAdmin.from('account_onboarding').upsert({user_id:invited.id,password_required:true});if(onboardError)throw onboardError;
 return sendAppEmail(email,'Confirm your invitation and set your password — Afyadawa',`You have been invited to Afyadawa. Verify your email and set your password: ${generated.data.properties.action_link}. This invitation does not grant workspace access until the team association is accepted.`,`new-invite:${data.kind}:${data.id}`);
});

export const completePasswordSetup=createServerFn({method:'POST'}).middleware([requireCloudHikeAuth]).inputValidator((v:unknown)=>z.object({password:z.string().min(8).max(128)}).parse(v)).handler(async({data,context})=>{
 const {data:pending}=await context.cloudhike.from('account_onboarding').select('password_required').eq('user_id',context.userId).single();if(!pending?.password_required)throw new Error('No password setup is pending.');
 const {cloudhikeAdmin}=await import('@/lib/cloudhike-server-client.server');
 const {error}=await cloudhikeAdmin.auth.admin.updateUserById(context.userId,{password:data.password});if(error)throw new Error('Password could not be updated.');
 const {error:e}=await cloudhikeAdmin.from('account_onboarding').update({password_required:false}).eq('user_id',context.userId);if(e)throw e;return {ok:true};
});
