import { useEffect, useRef, useState } from 'react';
import { useShiftState } from '@/hooks/useShiftState';
import { closingReminder, shiftHours } from '@/lib/shift-management';
import { toast } from 'sonner';
import { Play, Coffee, Clock, Square } from 'lucide-react';
import type { Workspace } from '@/lib/pharmacy-types';
import { ShiftService } from '@/lib/shift-service';
import { canAdjustShiftTime, hasPermission } from '@/lib/access';
import { clock, plannedMinutes, workedSeconds } from '@/lib/shifts';
import { BlindShiftCloseModal as CloseShiftModal } from './BlindShiftCloseModal';

/** Header never interprets a failed or stale lookup as confirmed Off Shift. */
export function ShiftHeaderWidget({ ws, userId, onOpen, employeeName = 'Your shift', compact = false }: { ws: Workspace; userId: string; onOpen: () => void; employeeName?: string; compact?: boolean }) {
  const state = useShiftState(ws.id, userId, ws.active_branch_id ?? null);
  const mine = state.mine;

  const [resuming, setResuming] = useState(false);
  const resumePending = useRef(false);
  const label = state.isLoading ? 'Loading shift…' : state.isError && !state.snapshot ? 'Shift unavailable — retry' :
    state.stale ? 'Shift status offline / stale' : !mine ? 'Off Shift' : mine.status === 'on_break' ? 'On Break' : 'On Shift';
  const next = state.snapshot?.shifts.filter(s => s.status === 'transferred' && !s.accepted_at);
  const active = state.snapshot?.shifts.filter(s => !s.ended_at) ?? [];
  const anotherBranch = mine?.branch_id && ws.active_branch_id && mine.branch_id !== ws.active_branch_id;
  const known = Boolean(state.snapshot && !state.isLoading && !state.stale && !state.isError && !state.snapshot.scope_warning);
  const paused = mine?.status === 'on_break';
  const resume = async () => {
    if (resumePending.current) return;
    resumePending.current = true; setResuming(true);
    try {
      await ShiftService.act(ws.id, 'resume');
      await state.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not resume your shift. Try again.');
    } finally { resumePending.current = false; setResuming(false); }
  };
  return <><div className="inline-flex max-w-sm flex-wrap items-center gap-1.5 text-[10px] text-slate-600"><button disabled={resuming || state.changing} onClick={() => { if (known && mine) { if (paused) void resume(); else void state.changeShift("end"); } else onOpen(); }} title={`My shift · ${employeeName} · ${label}${anotherBranch?' · another branch':''}`} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-bold disabled:cursor-wait disabled:opacity-60 ${mine&&known&&!paused?'border-red-200 bg-red-50 text-red-600':'border-blue-200 bg-blue-50 text-blue-700'}`}>
    {mine&&known&&!paused?<Square aria-hidden="true" className="w-3 h-3" />:<Play aria-hidden="true" className="w-3 h-3" />}<span>{employeeName} · {resuming?'Resuming…':known?mine?paused?'Resume Shift':'End Shift':'Start Shift':label}</span></button>{anotherBranch&&<span>Another branch</span>}
    {mine && state.now !== null && <span className="tabular-nums">{clock(workedSeconds(mine, state.now))}</span>}
    {!compact && hasPermission(ws,'shifts.manage',ws.active_branch_id ?? null) && known && state.snapshot && <span className="w-full text-left text-[10px] font-semibold">{active.length} on shift · Next: {next?.length ? next.map(s => s.handover_name || 'Unresolved employee').join(', ') : 'No pending handover'}</span>}
  </div>{state.reconcile&&<CloseShiftModal ws={ws} userId={userId} shift={state.reconcile} mode="end" onClose={()=>state.setReconcileId(null)} />}</>;
}

/** The database owns the deadline. Rendering a reminder never closes a shift. */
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
  if (!disabled && state.reconcile) return <CloseShiftModal ws={ws} userId={userId}
    shift={state.reconcile} mode="end" onClose={()=>state.setReconcileId(null)} />;
  if (disabled || !state.mine || state.now === null || !state.snapshot || state.stale) return null;
  if (state.window?.warning || state.window?.expired) return (
    <section role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <div className="flex-1 min-w-48">
        <strong>{state.window.expired ? "Shift time is up" : "Final 30 minutes of your shift"}</strong>
        <p>{state.window.expired ? "Sales have stopped. Check Shifts for your cash count." :
          `Your shift ends automatically in ${clock(Math.ceil(state.window.remaining / 1000))}.`}</p>
      </div>
      <button type="button" className="rounded-lg bg-rose-700 px-3 py-2 font-semibold text-white" disabled={state.changing} onClick={()=>void state.changeShift("end")}>End shift now</button>
      {state.window.warning && canAdjustShiftTime(ws,state.mine.branch_id) && <button type="button" className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white" disabled={state.changing} onClick={()=>void state.changeShift("continue")}>Extend 30 minutes</button>}
    </section>
  );
  const metrics = shiftHours(state.mine, state.now, state.snapshot.rules);
  const complete = metrics.worked >= plannedMinutes(state.mine) * 60;
  const closing = closingReminder(state.now, state.snapshot.rules, state.mine.branch_id);
  if (!complete && !idle && !closing) return null;
  return <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
    {metrics.review ? 'This shift requires owner review. Recorded hours remain provisional.' : metrics.unapproved >= state.snapshot.rules.overtime_minutes * 60 ? 'You have unapproved overtime. End your shift when finished or request an extension.' : complete ? 'Planned hours reached. End your shift when finished or request an extension.' : idle ? 'Are you still working? Take a break or end the shift when appropriate.' : 'Business closing time is approaching. Remember to end your shift.'}
  </div>;
}

/** All employees declare independently; management reconciles after submission. */
export { BlindShiftCloseModal as CloseShiftModal } from './BlindShiftCloseModal';
