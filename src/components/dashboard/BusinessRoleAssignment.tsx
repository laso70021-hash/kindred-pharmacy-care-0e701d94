import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PharmacyService } from '@/lib/pharmacy-service';
import { DASHBOARD_ROLES, type DashboardRole } from '@/lib/dashboard-roles';
import type { UserProfile } from '@/lib/pharmacy-types';
import { Field, Modal, inputCls, primaryBtn, errorText } from '@/components/workspace/ws-ui';

export function BusinessRoleAssignment({ user, initialRole, users, actorId, onClose, onSaved }: {
  user: UserProfile; initialRole: DashboardRole; users: UserProfile[]; actorId: string; onClose: () => void; onSaved: () => void;
}) {
  const qc=useQueryClient();
  const context=useQuery({queryKey:['admin-role-context',user.id],queryFn:()=>PharmacyService.businessRoleContext(user.id)});
  const [business,setBusiness]=useState('');const [role,setRole]=useState(initialRole);
  const [branches,setBranches]=useState<string[]>([]);const [organization,setOrganization]=useState(false);const [active,setActive]=useState(true);
  const [replacement,setReplacement]=useState('');const [confirmedFor,setConfirmedFor]=useState('');const [removeAdmin,setRemoveAdmin]=useState(false);const [busy,setBusy]=useState(false);
  const confirmationScope=business+':'+role;
  const confirmed=Boolean(business)&&confirmedFor===confirmationScope;
  const setConfirmed=(value:boolean)=>setConfirmedFor(value?confirmationScope:'');
  const selected=context.data?.find(b=>b.id===business);
  const owner=role==='pharmacy_owner'||role==='supplier';
  const transfers=Boolean(selected && (owner ? selected.owner_id!==user.id : selected.owner_id===user.id));
  useEffect(()=>{if(!context.data)return;const assigned=context.data.filter(b=>b.current_role);if(assigned.length===1)setBusiness(assigned[0]!.id);},[context.data]);
  useEffect(()=>{setBranches(selected?.branch_ids??[]);setOrganization(selected?.organization_access??false);setActive(true);setReplacement('');},[selected?.id]);
  return <Modal title={`Assign dashboard role — ${user.full_name || user.email}`} onClose={onClose} contained>
    <form className="min-h-0 flex flex-col" onSubmit={async e=>{e.preventDefault();setBusy(true);try{
      await PharmacyService.assignBusinessRole({userId:user.id,pharmacyId:business,role,branchIds:owner?[]:branches,organization:owner?true:organization,active:owner?true:active,replacementOwnerId:replacement,removePlatformAdmin:removeAdmin});
      void qc.invalidateQueries({queryKey:['workspaces']});void qc.invalidateQueries({queryKey:['my-business']});void qc.invalidateQueries({queryKey:['admin-role-context',user.id]});
      toast.success('Business assignment saved. Open dashboards are refreshing automatically.');onSaved();onClose();
    }catch(err){toast.error(errorText(err));}finally{setBusy(false);}}}>
      <div className="min-h-0 overflow-y-auto p-4 space-y-4">
        <p className="text-xs text-slate-500">Dashboard access is assigned per business. Changing this assignment does not change roles in other businesses. Staff role changes apply the selected role’s default access profile and clear stale branch overrides.</p>
        {context.error&&<p role="alert">{errorText(context.error)}</p>}
        <Field label="Business"><select className={inputCls} required value={business} onChange={e=>{setConfirmed(false);setBusiness(e.target.value);}}><option value="">Choose business</option>{context.data?.map(b=><option key={b.id} value={b.id}>{b.name} · {b.business_type}</option>)}</select></Field>
        {selected&&<p className="text-xs">Current dashboard role: <strong>{selected.current_role || 'Not assigned'}</strong>{selected.profile_name&&` · ${selected.profile_name}`} · Current owner: {selected.owner_name || selected.owner_id || 'Not assigned'}</p>}
        <Field label="Dashboard role"><select className={inputCls} value={role} onChange={e=>{setRole(e.target.value as DashboardRole);setConfirmed(false);}}>{DASHBOARD_ROLES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></Field>
        {!owner&&<><label className="block text-sm"><input type="checkbox" checked={organization} onChange={e=>setOrganization(e.target.checked)}/> All branches / organization-wide scope</label>
          {!organization&&<fieldset className="space-y-2"><legend className="text-xs font-bold">Assigned branches (required)</legend>{selected?.branches.map(b=><label key={b.id} className="block text-sm"><input type="checkbox" checked={branches.includes(b.id)} onChange={e=>setBranches(e.target.checked?[...branches,b.id]:branches.filter(id=>id!==b.id))}/> {b.name}</label>)}</fieldset>}
          <label className="block text-sm"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> Active assignment (inactive users cannot open this business dashboard)</label>
        </>}
        {!owner&&selected?.owner_id===user.id&&<Field label="Replacement business owner (required)"><select className={inputCls} required value={replacement} onChange={e=>setReplacement(e.target.value)}><option value="">Choose confirmed account</option>{users.filter(u=>u.id!==user.id).map(u=><option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}</select></Field>}
        {transfers&&<label className="block text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm transferring ownership of this business. The former owner retains only any existing staff membership. Historical sales and shifts are not reassigned.</label>}
        {user.is_super_admin&&<div className="text-xs text-amber-900">This account also has platform administrator access. {user.id===actorId?'You cannot remove your own platform access.':<label className="block mt-2"><input type="checkbox" checked={removeAdmin} onChange={e=>setRemoveAdmin(e.target.checked)}/> Remove platform administrator access so the business dashboard becomes the default</label>}</div>}
      </div>
      <div className="shrink-0 border-t p-4"><button className={primaryBtn} disabled={busy || !selected || (transfers&&!confirmed) || (!owner&&!organization&&!branches.length)} type="submit">{busy?'Saving…':'Save business dashboard assignment'}</button></div>
    </form>
  </Modal>;
}

export function PlatformAdminAssignment({user,onClose,onSaved}:{user:UserProfile;onClose:()=>void;onSaved:()=>void}){
  const [confirmed,setConfirmed]=useState(false);const [busy,setBusy]=useState(false);
  return <Modal title="Grant platform administrator access" onClose={onClose} contained>
    <div className="p-4 space-y-3"><p className="text-sm">{user.full_name || user.email} will be able to administer the platform across businesses. This is separate from a business-owner or staff assignment. The account must have a confirmed email.</p>
      <label className="block text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I confirm granting platform-wide administrator access</label></div>
    <div className="border-t p-4 shrink-0"><button className={primaryBtn} disabled={busy||!confirmed} onClick={async()=>{setBusy(true);try{await PharmacyService.setUserRole(user.id,'super_admin');toast.success('Verified platform administrator access granted');onSaved();onClose();}catch(err){toast.error(errorText(err));}finally{setBusy(false);}}}>{busy?'Saving…':'Grant platform access'}</button></div>
  </Modal>;
}
