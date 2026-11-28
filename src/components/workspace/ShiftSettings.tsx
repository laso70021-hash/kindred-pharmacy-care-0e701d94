import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { ShiftService } from '@/lib/shift-service';
import { deliverShiftReport } from '@/lib/shift.functions';
import { DEFAULT_SHIFT_RULES, type ShiftRules, type OperatingHours } from '@/lib/shift-management';
import type { Workspace } from '@/lib/pharmacy-types';
import { WorkspaceService } from '@/lib/pharmacy-service';
import { cardCls, Field, inputCls, primaryBtn, ghostBtn, errorText } from './ws-ui';

function HoursFields({ value, onChange }: { value: OperatingHours; onChange: (value: OperatingHours) => void }) {
  return <div className="flex flex-wrap items-end gap-3">
    <Field label="Opening time"><input type="time" className={inputCls} value={value.open} onChange={e => onChange({ ...value, open: e.target.value })} /></Field>
    <Field label="Closing time"><input type="time" className={inputCls} value={value.close} onChange={e => onChange({ ...value, close: e.target.value })} /></Field>
    <label className="text-sm"><input type="checkbox" checked={value.always_open} onChange={e => onChange({ ...value, always_open: e.target.checked })} /> Open 24 hours on operating days</label>
    <fieldset className="flex flex-wrap gap-3 w-full"><legend className="text-xs font-bold mb-1">Operating days</legend>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day,i) => <label key={day} className="text-xs"><input type="checkbox" checked={value.days.includes(i)} onChange={e => onChange({ ...value, days: e.target.checked ? [...value.days,i] : value.days.filter(d => d !== i) })} /> {day}</label>)}</fieldset>
  </div>;
}
export function ShiftSettings({ ws }: { ws: Workspace }) {
  const allowed = ws.role === 'owner';
  const qc = useQueryClient();
  const rules = useQuery({ queryKey: ['shift',ws.id,'rules'], queryFn: () => ShiftService.rules(ws.id), enabled: allowed });
  const history = useQuery({ queryKey: ['shift',ws.id,'emails'], queryFn: () => ShiftService.emailHistory(ws.id), enabled: allowed, refetchInterval: 60_000 });
  const { data: branches = [] } = useQuery({ queryKey: ['ws',ws.id,'branches'], queryFn: () => WorkspaceService.getBranches(ws.id), enabled: allowed });
  const { data: staff = [] } = useQuery({ queryKey: ['ws',ws.id,'staff'], queryFn: () => WorkspaceService.getStaff(ws.id), enabled: allowed });
  const [value, setValue] = useState<ShiftRules>(DEFAULT_SHIFT_RULES);
  const [branch, setBranch] = useState('');
  const [busy, setBusy] = useState(false);
  const email = useServerFn(deliverShiftReport);
  useEffect(() => { if (rules.data) setValue(rules.data); }, [rules.data]);
  if (!allowed) return null;
  const hours = branch ? value.branches[branch] : value;
  return <section className={`${cardCls} p-5 space-y-4`}>
    <h3 className="font-black">Business operating hours &amp; shift reminders</h3>
    <p className="text-xs text-slate-500">Owner-controlled settings. Overnight hours are supported. Closing time and planned shift duration only trigger reminders; neither closes shifts. Daily sales always use calendar midnight in the business timezone.</p>
    {rules.isLoading && <p>Loading settings…</p>}{rules.error && <p role="alert">{errorText(rules.error)}</p>}
    <div className="border rounded-xl p-4 space-y-3"><h4 className="font-bold">Employee planned working hours</h4><p className="text-xs text-slate-500">Applies to new shifts and handovers. Employees cannot change these durations. Opening hours and reporting dates remain independent.</p>
      <Field label="Default shift hours"><input type="number" min={1} max={16} step={0.25} className={inputCls} value={(value.default_shift_minutes ?? 480)/60} onChange={e=>setValue({...value,default_shift_minutes:Math.round(Number(e.target.value)*60)})}/></Field>
      {staff.filter(s=>s.user_id).map(person=><Field key={person.user_id} label={`${person.full_name || 'Team member'} — hours (blank inherits default)`}><input type="number" min={1} max={16} step={0.25} className={inputCls} value={value.employee_minutes?.[person.user_id!] == null ? '' : value.employee_minutes[person.user_id!]! / 60} placeholder="Use business default" onChange={e=>{const employee_minutes={...value.employee_minutes};if(e.target.value==='')delete employee_minutes[person.user_id!];else employee_minutes[person.user_id!]=Math.round(Number(e.target.value)*60);setValue({...value,employee_minutes});}}/></Field>)}
    </div>
    <Field label="Business timezone (IANA)"><input className={inputCls} value={value.timezone} onChange={e => setValue({ ...value, timezone: e.target.value })} placeholder="Africa/Dar_es_Salaam" /></Field>
    <Field label="Hours for"><select className={inputCls} value={branch} onChange={e => setBranch(e.target.value)}><option value="">Whole business (default)</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    {branch && <label className="block text-sm"><input type="checkbox" checked={Boolean(hours)} onChange={e => { const overrides = { ...value.branches }; if (e.target.checked) overrides[branch] = { open: value.open, close: value.close, days: [...value.days], always_open: value.always_open }; else delete overrides[branch]; setValue({ ...value, branches: overrides }); }} /> Override inherited branch hours</label>}
    {hours ? <HoursFields value={hours} onChange={h => setValue(branch ? { ...value, branches: { ...value.branches, [branch]: h } } : { ...value, ...h })} /> : <p className="text-xs">This branch inherits the business hours.</p>}
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{([
      ['overtime_minutes','Overtime warning after planned hours (minutes)',1,1440],
      ['manager_review_minutes','Owner review after planned hours (minutes)',1,2880],
      ['forgotten_hours','Forgotten shift elapsed threshold (hours)',8,168],
      ['inactivity_minutes','Inactivity reminder (minutes)',1,480],
      ['closing_reminder_minutes','Reminder before business closing (minutes)',0,240],
    ] as const).map(([key,label,min,max]) => <Field key={key} label={label}><input type="number" min={min} max={max} className={inputCls} value={value[key]} onChange={e => setValue({ ...value, [key]: Number(e.target.value) })} /></Field>)}</div>
    <button className={primaryBtn} disabled={busy || !rules.data} onClick={async () => { setBusy(true); try { await ShiftService.saveRules(ws.id,value); await qc.invalidateQueries({ queryKey: ['shift',ws.id] }); toast.success('Operating hours and reminders saved'); } catch(err) { toast.error(errorText(err)); } finally { setBusy(false); } }}>{busy ? 'Saving…' : 'Save business shift settings'}</button>
    <h4 className="font-bold text-sm">Shift report email delivery history</h4>
    {history.error && <p role="alert">{errorText(history.error)}</p>}
    {!history.data?.length && <p className="text-xs text-slate-500">No new closure reports queued yet. Historical shifts are not emailed retroactively.</p>}
    {history.data?.map(d => <div key={d.id} className="text-xs border-t py-2 flex flex-wrap items-center gap-2"><span>{d.shift_id.slice(0,8)} · revision {d.revision} · {d.status} · {d.attempts} attempts {d.last_error && `· ${d.last_error}`}</span>
      {['pending','failed'].includes(d.status) && <button className={ghostBtn} onClick={async () => { try { const result = await email({ data: { shiftId: d.shift_id } }); toast.info(result.sent ? 'Report sent' : 'Delivery remains queued until retry is due'); await history.refetch(); } catch(err) { toast.error(errorText(err)); } }}>Retry due reports</button>}</div>)}
  </section>;
}
