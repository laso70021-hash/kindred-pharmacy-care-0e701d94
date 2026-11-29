import { useEffect, useRef, useState } from 'react';
import { useShiftState } from '@/hooks/useShiftState';
import { closingReminder, shiftHours } from '@/lib/shift-management';
import { deliverShiftReport } from '@/lib/shift.functions';
import { useServerFn } from '@tanstack/react-start';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Play, Coffee, Clock, Square } from 'lucide-react';
import type { Workspace } from '@/lib/pharmacy-types';
import { WorkspaceService } from '@/lib/pharmacy-service';
import { ShiftService } from '@/lib/shift-service';
import { hasPermission } from '@/lib/access';
import { cashDifference, clock, plannedMinutes, workedSeconds, type Shift } from '@/lib/shifts';
import { formatNumber } from '@/lib/utils';
import { Field, Modal, errorText, ghostBtn, inputCls, primaryBtn } from './ws-ui';

/** Header never interprets a failed or stale lookup as confirmed Off Shift. */
export function ShiftHeaderWidget({ ws, userId, onOpen, employeeName = 'Your shift' }: { ws: Workspace; userId: string; onOpen: () => void; employeeName?: string }) {
  const state = useShiftState(ws.id, userId, ws.active_branch_id ?? null);
  const mine = state.mine;
  const [closing, setClosing] = useState(false);
  const label = state.isLoading ? 'Loading shift…' : state.isError && !state.snapshot ? 'Shift unavailable — retry' :
    state.stale ? 'Shift status offline / stale' : !mine ? 'Off Shift' : mine.status === 'on_break' ? 'On Break' : 'On Shift';
  const next = state.snapshot?.shifts.filter(s => s.status === 'transferred' && !s.accepted_at);
  const active = state.snapshot?.shifts.filter(s => !s.ended_at) ?? [];
  const anotherBranch = mine?.branch_id && ws.active_branch_id && mine.branch_id !== ws.active_branch_id;
  const known = Boolean(state.snapshot && !state.isLoading && !state.stale && !state.isError && !state.snapshot.scope_warning);
  return <><div className="inline-flex max-w-sm flex-wrap items-center gap-1.5 text-[10px] text-slate-600"><button onClick={() => { if (known && mine) setClosing(true); else onOpen(); }} title={`My shift · ${employeeName} · ${label}${anotherBranch?' · another branch':''}`} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold ${mine&&known?'border-red-200 bg-red-50 text-red-600':'border-blue-200 bg-blue-50 text-blue-700'}`}>
    {mine&&known?<Square className="w-3 h-3" />:<Play className="w-3 h-3" />}<span>{employeeName} · {known?mine?'End Shift':'Start Shift':label}</span></button>{anotherBranch&&<span>Another branch</span>}
    {mine && state.now !== null && <span className="tabular-nums">{clock(workedSeconds(mine, state.now))}</span>}
    {hasPermission(ws,'shifts.manage',ws.active_branch_id ?? null) && known && state.snapshot && <span className="w-full text-left text-[10px] font-semibold">{active.length} on shift · Next: {next?.length ? next.map(s => s.handover_name || 'Unresolved employee').join(', ') : 'No pending handover'}</span>}
  </div>{closing&&mine&&known&&<CloseShiftModal ws={ws} userId={userId} shift={mine} mode="end" onClose={()=>setClosing(false)} onClosed={()=>{setClosing(false);void state.refetch();}} />}</>;
}

/** Reminders only. Login, role changes, inactivity and reconnect never start or close shifts. */
export function ShiftReminders({ ws, userId, disabled }: { ws: Workspace; userId: string; disabled?: boolean }) {
  const state = useShiftState(ws.id, userId, ws.active_branch_id ?? null);
  const [idle, setIdle] = useState(false);
  const lastActivity = useRef(performance.now());
  const lastSent = useRef(-Infinity);
  useEffect(() => {
    if (!state.mine || disabled) return;
    const activity = () => {
      lastActivity.current = performance.now(); setIdle(false);
      if (performance.now() - lastSent.current > 60_000) {
        lastSent.current = performance.now(); void ShiftService.heartbeat(ws.id).catch(() => {});
      }
    };
    const check = setInterval(() => setIdle(performance.now() - lastActivity.current > (state.snapshot?.rules.inactivity_minutes ?? 30) * 60_000), 15_000);
    window.addEventListener('pointerdown', activity); window.addEventListener('keydown', activity);
    return () => { clearInterval(check); window.removeEventListener('pointerdown', activity); window.removeEventListener('keydown', activity); };
  }, [ws.id, state.mine?.id, disabled, state.snapshot?.rules.inactivity_minutes]);
  if (disabled || !state.mine || state.now === null || !state.snapshot || state.stale) return null;
  const metrics = shiftHours(state.mine, state.now, state.snapshot.rules);
  const complete = metrics.worked >= plannedMinutes(state.mine) * 60;
  const closing = closingReminder(state.now, state.snapshot.rules, state.mine.branch_id);
  if (!complete && !idle && !closing) return null;
  return <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
    {metrics.review ? 'This shift requires owner review. Recorded hours remain provisional.' : metrics.unapproved >= state.snapshot.rules.overtime_minutes * 60 ? 'Overtime warning: your shift remains open with unapproved extra time. End it when finished or request an extension.' : complete ? 'Planned hours reached. Your shift is still open: end it when finished or request an extension.' : idle ? 'Are you still working? Your shift remains open. Take a break or end the shift when appropriate.' : 'Business closing time is approaching. Your shift will remain open until you end it.'}
  </div>;
}

/** End-of-shift or handover: server totals, payment breakdown and counted cash. */
export function CloseShiftModal({ ws, userId, shift, mode, onClose, onClosed }: { ws: Workspace; userId: string; shift: Shift; mode: 'end' | 'transfer'; onClose: () => void; onClosed?: () => void }) {
  const sendReport = useServerFn(deliverShiftReport);
  const pid = ws.id; const qc = useQueryClient();
  const { data: sum, error, isLoading } = useQuery({ queryKey: ['shift', pid, 'summary', shift.id], queryFn: () => ShiftService.summary(shift.id) });
  const { data: activity, error: activityError } = useQuery({
    queryKey: ['shift', pid, 'activity', shift.id],
    queryFn: () => ShiftService.activity(pid, shift.user_id, shift.started_at, null, shift.id),
  });
  const { data: staff = [] } = useQuery({ queryKey: ['ws', pid, 'staff'], queryFn: () => WorkspaceService.getStaff(pid), enabled: mode === 'transfer' });
  const [counted, setCounted] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [handoverCash, setHandoverCash] = useState('');
  const [handoverNote, setHandoverNote] = useState('');
  const [busy, setBusy] = useState(false);
  const expected = Number(sum?.expected_cash ?? shift.expected_cash ?? 0);
  const diff = counted === '' || !Number.isFinite(Number(counted)) ? null : cashDifference(Number(counted), expected);
  const noteRequired = diff !== null && diff !== 0 && !note.trim();
  const receivedAmount = handoverCash === '' || !Number.isFinite(Number(handoverCash)) ? null : Number(handoverCash);
  const submit = async () => {
    setBusy(true);
    try {
      const options = mode === 'transfer'
        ? { to, note, handoverCash: Number(handoverCash), handoverNotes: handoverNote }
        : { note, handoverCash: 0 };
      await ShiftService.close(Number(counted), options, shift.id);
      try { const delivery = await sendReport({ data: { shiftId: shift.id } }); if (delivery.failed) toast.warning('Shift closed; report email is queued for retry.'); } catch { toast.warning('Shift closed; report email is queued for retry.'); }
      toast.success(mode === 'transfer' ? 'Shift handed over' : 'Shift closed');
      void qc.invalidateQueries({ queryKey: ['shift', pid] }); onClose(); onClosed?.();
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={mode === 'transfer' ? 'Hand over shift' : 'Close shift'} onClose={onClose} contained>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        {error && <p role="alert" className="text-xs text-rose-600">{errorText(error)}</p>}
        {isLoading && <p className="text-xs text-slate-500">Calculating your shift…</p>}
        {sum && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {[
                ['Sales', formatNumber(activity?.sales ?? sum.sales_count)],
                ['Gross sales (TZS)', formatNumber(sum.gross)],
                ['Discounts (TZS)', formatNumber(sum.discounts)],
                ['Net sales (TZS)', formatNumber(sum.net)],
                ['Opening cash', `TZS ${formatNumber(sum.opening_cash)}`],
                ['Refunds', `TZS ${formatNumber(sum.refunds)}`],
                ['Paid out', `TZS ${formatNumber(sum.paid_outs)}`],
                ['Cash drops', `TZS ${formatNumber(sum.drops)}`],
                ['Expected cash', `TZS ${formatNumber(sum.expected_cash)}`],
                ['Prescriptions', formatNumber(activity?.rx ?? 0)],
                ['Stock moves', formatNumber(activity?.stock ?? 0)],
              ].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-slate-50 border border-slate-200 p-2"><div className="text-[10px] font-bold uppercase text-slate-500">{l}</div><div className="font-black text-slate-900">{v}</div></div>))}
            </div>
            {activityError && <p role="alert" className="text-xs text-rose-600">Could not load sales, prescription or stock activity: {errorText(activityError)}</p>}
            {activity?.unlinkedSales && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Some sales in this shift period are not linked to the shift. The server-calculated expected cash and payment breakdown may exclude them; ask an administrator to reconcile this shift.
            </p>}
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">By payment type</div>
              <table className="w-full text-xs"><tbody className="divide-y divide-slate-100">
                {[
                  ['Cash', sum.cash], ['Mobile money', sum.mobile], ['Card', sum.card], ['Bank transfer', sum.bank], ['Other', sum.other],
                ].map(([label, amount]) => <tr key={String(label)}><td className="py-1.5">{label}</td><td className="text-right font-bold tabular-nums">TZS {formatNumber(Number(amount))}</td></tr>)}
              </tbody></table>
            </div>
            <Field label="Counted cash in drawer (TZS)"><input type="number" min={0} step={1} className={inputCls} value={counted} onChange={(e) => setCounted(e.target.value)} placeholder={`Expected ${formatNumber(expected)}`} /></Field>
            {diff !== null && <div className={`text-xs font-bold rounded-lg px-3 py-2 ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              {diff === 0 ? 'Cash matches the expected amount.' : diff < 0 ? `Short by TZS ${formatNumber(-diff)}` : `Over by TZS ${formatNumber(diff)}`}
            </div>}
            <Field label={noteRequired ? 'Explain the cash difference (required)' : 'Close notes (optional)'}><textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            {mode === 'transfer' && <>
              <Field label="Incoming employee"><select className={inputCls} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose…</option>{staff.filter((s) => s.user_id !== userId && s.is_active).map((s) => <option key={s.user_id} value={s.user_id}>{s.full_name}</option>)}</select></Field>
              <Field label="Cash handed over (TZS)"><input type="number" min={0} step={1} className={inputCls} value={handoverCash} onChange={(e) => setHandoverCash(e.target.value)} /></Field>
              <Field label="Handover details"><textarea className={inputCls} rows={2} value={handoverNote} onChange={(e) => setHandoverNote(e.target.value)} /></Field>
            </>}
          </>)}
      </div>
      <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 p-4">
        <button className={ghostBtn} onClick={onClose}>Cancel</button>
        <button className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50" disabled={busy || !sum || counted === '' || !Number.isFinite(Number(counted)) || Number(counted) < 0 || noteRequired || (mode === 'transfer' && (!to || receivedAmount === null || receivedAmount < 0))} onClick={() => void submit()}>
          <Square className="w-3.5 h-3.5" /> {mode === 'transfer' ? 'Submit handover' : 'Submit & close shift'}
        </button>
      </div>
    </Modal>);
}
