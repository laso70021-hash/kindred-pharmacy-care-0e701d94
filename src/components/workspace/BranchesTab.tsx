import { LiveBranchMonitoring } from './LiveBranchMonitoring';
import { ShiftSettings } from './ShiftSettings';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GitBranch, Plus, Star, MapPin, Phone, Pencil, Power } from 'lucide-react';
import { EntryForm } from './EntryForm';
import { BrandingService, EntryService, WorkspaceService } from '@/lib/pharmacy-service';
import type { Workspace, WsBranch } from '@/lib/pharmacy-types';
import { can, limitLabel, limitReached } from '@/lib/workspace';
import { hasAnyPermission, hasPermission } from '@/lib/access';
import { isReadOnly } from '@/lib/workspace';
import { cardCls, Empty, Field, Modal, SectionHeader, errorText, ghostBtn, inputCls, primaryBtn } from './ws-ui';

export function BranchesTab({ ws }: { ws: Workspace }) {
  const pid = ws.id;
  const qc = useQueryClient();
  const editable = ws.access ? hasAnyPermission(ws,'branches.manage') && !isReadOnly(ws.status,ws.role) : can(ws, 'manageBranches', ws.status);
  const canCreate = ws.access ? hasPermission(ws,'branches.create',null,true) : editable;
  const organizationEditable = ws.access ? hasPermission(ws,'branches.manage',null,true) : editable;
  const { data: branches = [], isLoading } = useQuery({ queryKey: ['ws', pid, 'branches'], queryFn: () => WorkspaceService.getBranches(pid) });
  const { data: products = [] } = useQuery({ queryKey: ['ws', pid, 'products'], queryFn: () => WorkspaceService.getProducts(pid) });
  const entriesQuery = useQuery({ queryKey: ['entry', pid, 'branches'], queryFn: () => EntryService.list(pid, 'branches'), enabled:editable||canCreate });
  const entryRows = entriesQuery.data ?? [];
  const refsQuery = useQuery({ queryKey: ['entry-refs', pid, 'branches', ws.access?.revision], queryFn: () => EntryService.references(pid,'branches'), enabled:editable||canCreate });
  const refs = refsQuery.data ?? {manager_id:[]};
  const { data: logos } = useQuery({ queryKey: ['logos', pid], queryFn: () => BrandingService.getLogoUrls(pid) });
  const [editing, setEditing] = useState<Partial<WsBranch> | null>(null);
  const [busy, setBusy] = useState(false);
  const full = ws.role !== 'admin' && limitReached(branches.length, ws.limits.max_branches);

  const refresh = () => void qc.invalidateQueries({ queryKey: ['ws', pid, 'branches'] });

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      refresh();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const unitsAt = (branchId: string) => products.reduce((a, p) => a + (p.stock_by_branch[branchId] || 0), 0);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Branches"
        subtitle={`Main shop and other branches · ${limitLabel(branches.length, ws.limits.max_branches)} on the ${ws.plan_name} plan`}
        action={
          canCreate && (
            <button className={primaryBtn} disabled={full} onClick={() => setEditing({})} title={full ? 'Upgrade your plan to add more branches' : undefined}>
              <Plus className="w-3.5 h-3.5" /> Add branch
            </button>
          )
        }
      />
      {ws.role === 'owner' && <><LiveBranchMonitoring ws={ws}/><p className="text-sm text-slate-500">Business Hours are configured centrally in Settings → Business Hours and apply to every branch.</p><details className={`${cardCls} p-4`}><summary className="cursor-pointer font-bold">Employee working hours &amp; reminders</summary><div className="mt-4"><ShiftSettings ws={ws} section="shifts"/></div></details></>}
      {full && editable && (
        <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 font-semibold">
          You&apos;ve used all branches on the {ws.plan_name} plan. Upgrade from My Account to open more.
        </div>
      )}

      {isLoading ? (
        <Empty>Loading branches…</Empty>
      ) : branches.length === 0 ? (
        <Empty>No branches yet. {editable ? 'Add your main branch to start receiving stock.' : ''}</Empty>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {branches.map((b) => (
            <div key={b.id} className={`${cardCls} p-4 space-y-3 ${b.is_active ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <label title={editable ? 'Upload branch logo' : b.name} className={`w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center overflow-hidden ${editable ? 'cursor-pointer' : ''}`}>
                    {(logos?.branches[b.id] || logos?.main) ? <img src={logos?.branches[b.id] || logos?.main || ''} alt={`${b.name} logo`} className="w-full h-full object-cover" /> : <GitBranch className="w-4 h-4" />}
                    {editable && <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(() => BrandingService.uploadLogo(pid, f, b.id).then(() => qc.invalidateQueries({ queryKey: ['logos', pid] })), 'Branch logo updated'); }} />}
                  </label>
                  <div>
                    <div className="font-black text-slate-900 text-sm">{b.name}</div>
                    <div className="text-[11px] text-slate-400 font-semibold">{b.code || 'No code'}</div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {b.is_main && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white flex items-center gap-1">
                      <Star className="w-3 h-3" /> Main
                    </span>
                  )}
                  {!b.is_active && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">Closed</span>}
                </div>
              </div>
              <div className="text-xs text-slate-500 space-y-1">
                <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> {b.address || 'No address'}</div>
                <div className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {b.phone || 'No phone'}</div>
              </div>
              <div className="text-xs font-bold text-slate-700 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200/80">
                {unitsAt(b.id).toLocaleString()} units in stock
              </div>
              {can({...ws,active_branch_id:b.id},'manageBranches',ws.status) && (
                <div className="flex flex-wrap gap-2">
                  <button className={ghostBtn} disabled={busy} onClick={() => setEditing(b)}>
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  {organizationEditable && !b.is_main && b.is_active && (
                    <button className={ghostBtn} disabled={busy} onClick={() => void run(() => WorkspaceService.setMainBranch(pid, b.id), `${b.name} is now the main branch`)}>
                      <Star className="w-3 h-3" /> Make main
                    </button>
                  )}
                  {organizationEditable && !b.is_main && (
                    <button
                      className={ghostBtn}
                      disabled={busy}
                      onClick={() => void run(() => WorkspaceService.setBranchActive(b.id, !b.is_active), b.is_active ? 'Branch closed' : 'Branch reopened')}
                    >
                      <Power className="w-3 h-3" /> {b.is_active ? 'Close' : 'Reopen'}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editing && (refsQuery.isError || entriesQuery.isError ? <Modal title="Branches" onClose={()=>setEditing(null)}><p role="alert">{errorText(refsQuery.error ?? entriesQuery.error)}</p><button className={ghostBtn} onClick={()=>{void refsQuery.refetch();void entriesQuery.refetch();}}>Try again</button></Modal> : refsQuery.isPending || entriesQuery.isPending ? <Modal title="Branches" onClose={()=>setEditing(null)}><p role="status">Loading branch details…</p></Modal> : <EntryForm module="branches" initial={editing.id ? entryRows.find(r=>r.id===editing.id) : undefined} references={refs} existing={entryRows} onClose={()=>setEditing(null)} onSave={async row=>{await EntryService.save(pid,'branches',row,editing.id);refresh();void qc.invalidateQueries({queryKey:['entry',pid]});void qc.invalidateQueries({queryKey:['entry-refs',pid]});}} />)}

    </div>
  );
}
