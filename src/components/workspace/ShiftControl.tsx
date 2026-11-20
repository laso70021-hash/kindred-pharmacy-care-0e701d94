import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Play, Coffee, Clock, Square } from 'lucide-react';
import type { Workspace } from '@/lib/pharmacy-types';
import { WorkspaceService } from '@/lib/pharmacy-service';
import { ShiftService } from '@/lib/shift-service';
import { autoStartRemaining, cashDifference, clock, paymentBreakdown, shiftRequired, workedSeconds, type Shift } from '@/lib/shifts';
import { formatNumber } from '@/lib/utils';
import { Field, Modal, errorText, ghostBtn, inputCls, primaryBtn } from './ws-ui';

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return now;
}
const useMine = (pid: string, uid: string) => useQuery({ queryKey: ['shift', pid, 'mine', uid], queryFn: () => ShiftService.mine(pid, uid), refetchInterval: 60_000 });

/** Always-visible status pill in the top bar. */
export function ShiftHeaderWidget({ ws, userId, onOpen }: { ws: Workspace; userId: string; onOpen: () => void }) {
  const { data: mine, isLoading } = useMine(ws.id, userId);
  const now = useNow();
  if (isLoading) return null;
  const state = !mine ? 'off' : mine.status === 'on_break' ? 'break' : 'on';
  const cls = state === 'on' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : state === 'break' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <button onClick={onOpen} title="Open shifts" className={`inline-flex items-center gap-1.5 text-[11px] font-black px-2.5 py-1 rounded-full border ${cls}`}>
      {state === 'on' ? <Clock className="w-3.5 h-3.5" /> : state === 'break' ? <Coffee className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      <span className="hidden sm:inline">{state === 'on' ? 'On Shift' : state === 'break' ? 'On Break' : 'Off Shift'}</span>
      {mine && <span className="tabular-nums">{clock(workedSeconds(mine, now))}</span>}
      {!mine && <span className="sm:hidden">Start</span>}
    </button>);
}

/** 2-minute banner: if staff forget to start, the shift starts on their assigned branch. */
export function ShiftAutoStartBanner({ ws, userId, disabled }: { ws: Workspace; userId: string; disabled?: boolean }) {
  const pid = ws.id; const qc = useQueryClient();
  const { data: mine, isFetched } = useMine(pid, userId);
  const { data: branch } = useQuery({ queryKey: ['shift', pid, 'branch', userId], queryFn: () => ShiftService.assignedBranch(pid, userId) });
  const [loginAt, setLoginAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false); const fired = useRef(false);
  const now = useNow();
  const active = !disabled && shiftRequired(ws.role) && isFetched && !mine;
  useEffect(() => {
    if (!active) return;
    const k = `afyadawa:shift-login:${pid}:${userId}`;
    const saved = Number(sessionStorage.getItem(k));
    const t = saved && Date.now() - saved < 12 * 3600_000 ? saved : Date.now();
    sessionStorage.setItem(k, String(t)); setLoginAt(t);
  }, [active, pid, userId]);
  const left = loginAt ? autoStartRemaining(loginAt, now) : null;
  const start = async (auto: boolean) => {
    if (busy) return; setBusy(true);
    try {
      await ShiftService.act(pid, 'start', { branch: branch ?? null, minutes: 480 });
      if (auto) await ShiftService.markAutoStarted(pid);
      toast.success(auto ? 'Your shift started automatically' : 'Shift started');
      sessionStorage.removeItem(`afyadawa:shift-login:${pid}:${userId}`);
      await qc.invalidateQueries({ queryKey: ['shift', pid] });
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  useEffect(() => { if (active && left === 0 && !fired.current) { fired.current = true; void start(true); } });
  if (!active || left === null) return null;
  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-blue-900">
      <div className="flex items-center gap-2 font-bold"><Clock className="w-4 h-4" />
        You have not started your shift. It starts automatically in <span className="tabular-nums font-black">{clock(left).slice(3)}</span>.
      </div>
      <button className={primaryBtn} disabled={busy} onClick={() => void start(false)}><Play className="w-3.5 h-3.5" /> Start shift now</button>
    </div>);
}

/** End-of-shift or handover: server totals, payment breakdown and counted cash. */
export function CloseShiftModal({ ws, userId, shift, mode, onClose }: { ws: Workspace; userId: string; shift: Shift; mode: 'end' | 'transfer'; onClose: () => void }) {
  const pid = ws.id; const qc = useQueryClient();
  const { data: sum, error } = useQuery({ queryKey: ['shift', pid, 'close', shift.id], queryFn: () => ShiftService.summary(shift.id) });
  const { data: staff = [] } = useQuery({ queryKey: ['ws', pid, 'staff'], queryFn: () => WorkspaceService.getStaff(pid), enabled: mode === 'transfer' });
  const [counted, setCounted] = useState(''); const [to, setTo] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const expected = Number(sum?.by_method?.['cash'] ?? 0);
  const diff = counted === '' ? null : cashDifference(Number(counted), expected);
  const submit = async () => {
    setBusy(true);
    try {
      await ShiftService.close(pid, mode, Number(counted), { to, note });
      toast.success(mode === 'transfer' ? 'Shift handed over' : 'Shift closed');
      void qc.invalidateQueries({ queryKey: ['shift', pid] }); onClose();
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={mode === 'transfer' ? 'Hand over shift' : 'Close shift'} onClose={onClose}>
      <div className="space-y-4">
        {error ? <p className="text-xs text-rose-600">{errorText(error)}</p> : !sum ? <p className="text-xs text-slate-500">Calculating your shift…</p> : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              {[['Sales', formatNumber(sum.sales)], ['Revenue (TZS)', formatNumber(sum.revenue)], ['Prescriptions', formatNumber(sum.rx)], ['Stock moves', formatNumber(sum.stock)]].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-slate-50 border border-slate-200 p-2"><div className="text-[10px] font-bold uppercase text-slate-500">{l}</div><div className="font-black text-slate-900">{v}</div></div>))}
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-500 mb-1">By payment type</div>
              <table className="w-full text-xs"><tbody className="divide-y divide-slate-100">
                {paymentBreakdown(sum.by_method).map((p) => <tr key={p.key}><td className="py-1.5">{p.label}</td><td className="text-right font-bold tabular-nums">TZS {formatNumber(p.amount)}</td></tr>)}
              </tbody></table>
            </div>
            <Field label="Counted cash in drawer (TZS)"><input type="number" min={0} className={inputCls} value={counted} onChange={(e) => setCounted(e.target.value)} placeholder={`Expected ${formatNumber(expected)}`} /></Field>
            {diff !== null && <div className={`text-xs font-bold rounded-lg px-3 py-2 ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
              {diff === 0 ? 'Cash matches the expected amount.' : diff < 0 ? `Short by TZS ${formatNumber(-diff)}` : `Over by TZS ${formatNumber(diff)}`}
            </div>}
            {mode === 'transfer' && <Field label="Incoming employee"><select className={inputCls} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose…</option>{staff.filter((s) => s.user_id !== userId && s.is_active).map((s) => <option key={s.user_id} value={s.user_id}>{s.full_name}</option>)}</select></Field>}
            <Field label={mode === 'transfer' ? 'Handover notes' : 'Notes (optional)'}><textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <button className={ghostBtn} onClick={onClose}>Cancel</button>
              <button className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50" disabled={busy || counted === '' || (mode === 'transfer' && !to)} onClick={() => void submit()}>
                <Square className="w-3.5 h-3.5" /> {mode === 'transfer' ? 'Submit handover' : 'Submit & close shift'}
              </button>
            </div>
          </>)}
      </div>
    </Modal>);
}
