import { ShiftReconciliationPanel } from "./ShiftReconciliationPanel";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Play, Coffee, RotateCcw, Timer, Square, ArrowRightLeft, FileText } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { ShiftService } from "@/lib/shift-service";
import {
  breakSeconds,
  clock,
  hours,
  formatShiftDuration,
  shiftWindow,
  workedSeconds,
  type Shift,
} from "@/lib/shifts";
import { canAdjustShiftTime, hasAnyPermission, hasPermission } from "@/lib/access";
import { ShiftSchedulePanel } from "./ShiftSchedulePanel";
import { formatNumber } from "@/lib/utils";
import { CloseShiftModal } from "./ShiftControl";
import { useShiftState } from "@/hooks/useShiftState";
import { ShiftTeamPanel } from "./ShiftTeamPanel";
import {
  shiftHours,
  shiftDuration,
  DEFAULT_SHIFT_RULES,
  type ShiftRules,
  type ManagedShift,
} from "@/lib/shift-management";
import {
  cardCls,
  Empty,
  Field,
  Modal,
  SectionHeader,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./ws-ui";

const formatShiftTime = (iso: string | null, timezone: string) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        timeZone: timezone,
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const money = (value: number | null | undefined) =>
  value == null ? "—" : `TZS ${formatNumber(Number(value))}`;
function noteText(value: unknown): string {
  if (typeof value === "string") return value || "—";
  if (value && typeof value === "object" && "note" in value && typeof value.note === "string")
    return value.note || "—";
  if (value && typeof value === "object" && Object.keys(value).length === 0) return "—";
  return value == null ? "—" : JSON.stringify(value);
}
const STATUS: Record<Shift["status"], string> = {
  active: "On shift",
  on_break: "On break",
  ended: "Ended",
  transferred: "Handed over",
};

export function ShiftsTab({ ws, userId }: { ws: Workspace; userId: string }) {
  const pid = ws.id;
  const qc = useQueryClient();
  const manager = hasPermission(ws, "shifts.manage", ws.active_branch_id ?? null);
  const state = useShiftState(pid, userId, ws.active_branch_id ?? null);
  const mine = state.mine;
  const { data: pending } = useQuery({
    queryKey: ["shift", pid, "pending", userId],
    queryFn: () => ShiftService.pendingHandover(pid, userId),
  });
  const shifts = state.snapshot?.shifts ?? [];
  const { data: branches = [] } = useQuery({
    queryKey: ["ws", pid, "branches"],
    queryFn: () => WorkspaceService.getBranches(pid),
  });
  const { data: staff = [] } = useQuery({
    queryKey: ["ws", pid, "staff"],
    queryFn: () => WorkspaceService.getStaff(pid),
  });
  const now = state.now ?? 0;
  const rules = state.snapshot?.rules ?? DEFAULT_SHIFT_RULES;
  const fmt = (value: string | null) => formatShiftTime(value, rules.timezone);
  const branch = ws.active_branch_id ?? "";
  const [section, setSection] = useState<"attendance" | "schedule">("attendance");
  const planned = shiftDuration(rules, pending ? pending.branch_id : branch || null, userId);
  const mayExtend = !!mine && canAdjustShiftTime(ws, mine.branch_id);
  const maySetDefault = canAdjustShiftTime(ws, null);
  const maySetBranch = !!branch && canAdjustShiftTime(ws, branch);
  const [editScope, setEditScope] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const editDuration = (scope: string) => {
    setEditScope(scope);
    setDuration(shiftDuration(rules, scope || null));
  };
  const [openingCash, setOpeningCash] = useState("0");
  const [drawer, setDrawer] = useState("");
  const [receivedCash, setReceivedCash] = useState("");
  const [receivedNote, setReceivedNote] = useState("");
  const [dialog, setDialog] = useState<null | "extend">(null);
  const [mins, setMins] = useState(30);
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState<null | "end" | "transfer">(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<string | null>(null);
  useEffect(() => {
    const open = () => {
      if (window.location.hash === "#shifts/schedule") setSection("schedule");
      const match = /^#shifts\/([a-zA-Z0-9-]+)$/.exec(window.location.hash);
      if (match) {
        setSection("attendance");
        setReport(match[1]!);
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  const name = (id: string | null) =>
    shifts.find((s) => s.user_id === id)?.employee_name ||
    staff.find((s) => s.user_id === id)?.full_name ||
    (id === userId ? "You" : `Unresolved employee (${id ?? "missing ID"})`);
  const pendingId = pending?.id;
  useEffect(() => {
    if (pendingId) {
      setReceivedCash("");
      setReceivedNote("");
    }
  }, [pendingId]);

  const act = async (
    a: Parameters<typeof ShiftService.act>[1],
    o: Parameters<typeof ShiftService.act>[2] = {},
    msg = "Saved",
  ) => {
    setBusy(true);
    try {
      await ShiftService.act(pid, a, o);
      toast.success(msg);
      setDialog(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["shift", pid] });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const startShift = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (pending) {
        await ShiftService.acceptHandover(pending.id, Number(receivedCash), receivedNote, planned);
        toast.success("Handover accepted, shift started");
      } else {
        await ShiftService.start(pid, branch || null, planned, Number(openingCash), drawer || null);
        toast.success("Shift started");
      }
      void qc.invalidateQueries({ queryKey: ["shift", pid] });
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const receivedAmount =
    receivedCash === "" || !Number.isFinite(Number(receivedCash)) ? null : Number(receivedCash);
  const receivedNeedsNote = false;
  const openingAmount = Number(openingCash);
  const canStart =
    Boolean(
      state.snapshot &&
      !state.stale &&
      !state.isError &&
      (branch || pending || hasPermission(ws, "shifts.view", null, true)),
    ) &&
    Number.isFinite(planned) &&
    planned >= 60 &&
    planned <= 960 &&
    (pending
      ? receivedAmount !== null && receivedAmount >= 0 && !receivedNeedsNote
      : Number.isFinite(openingAmount) && openingAmount >= 0);

  const visible = manager ? shifts : shifts.filter((s) => s.user_id === userId);
  const worked = mine ? workedSeconds(mine, now) : 0;
  const left = mine ? Math.ceil(shiftWindow(mine, now).remaining / 1000) : 0;
  const saveDuration = async (minutes: number | null) => {
    if (busy || editScope === null || !canAdjustShiftTime(ws, editScope || null)) return;
    setBusy(true);
    try {
      await ShiftService.saveDuration(pid, editScope || null, minutes);
      setEditScope(null);
      toast.success("Planned hours saved for new shifts and handovers.");
      await qc.invalidateQueries({ queryKey: ["shift", pid] });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Shifts"
        subtitle="Actual attendance and the future employee roster stay separate"
      />
      <div className="flex w-fit rounded-xl bg-muted p-1" role="tablist" aria-label="Shift section">
        <button
          role="tab"
          aria-selected={section === "attendance"}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${section === "attendance" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
          onClick={() => {
            setSection("attendance");
            window.history.replaceState(
              null,
              "",
              `${window.location.pathname}${window.location.search}#shifts`,
            );
          }}
        >
          Attendance
        </button>
        <button
          role="tab"
          aria-selected={section === "schedule"}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${section === "schedule" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
          onClick={() => {
            setSection("schedule");
            window.history.replaceState(
              null,
              "",
              `${window.location.pathname}${window.location.search}#shifts/schedule`,
            );
          }}
        >
          {manager ? "Schedule" : "My Schedule"}
        </button>
      </div>
      {section === "schedule" ? (
        <ShiftSchedulePanel
          ws={ws}
          userId={userId}
          canManage={hasAnyPermission(ws, "shifts.manage")}
          branches={branches}
          staff={staff}
          defaultTimezone={rules.timezone}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-slate-50 p-3 text-xs text-slate-700">
            <p className="min-w-48 flex-1">
              Shifts end automatically after the planned hours plus approved extensions. Breaks
              count toward this limit. You can end early and submit cash counts later from shift
              history.
            </p>
            {state.snapshot && (maySetDefault || maySetBranch) && (
              <button
                className={ghostBtn}
                disabled={busy || state.stale || state.isError}
                onClick={() => editDuration(maySetDefault ? "" : branch)}
              >
                Adjust planned hours
              </button>
            )}
          </div>
          {editScope !== null &&
            (editScope ? maySetBranch && editScope === branch : maySetDefault) && (
              <Modal title="Adjust planned hours" onClose={() => setEditScope(null)}>
                <div className="space-y-4">
                  <Field label="Applies to">
                    <select
                      className={inputCls}
                      value={editScope}
                      onChange={(e) => editDuration(e.target.value)}
                    >
                      {maySetDefault && <option value="">Business default</option>}
                      {maySetBranch && (
                        <option value={branch}>
                          {branches.find((b) => b.id === branch)?.name ?? "Current branch"} only
                        </option>
                      )}
                    </select>
                  </Field>
                  <Field label="Planned hours">
                    <input
                      type="number"
                      min={1}
                      max={16}
                      step={0.25}
                      className={inputCls}
                      value={duration ? duration / 60 : ""}
                      onChange={(e) => setDuration(Number(e.target.value) * 60)}
                    />
                  </Field>
                  <p className="text-sm font-semibold">
                    {duration >= 60 && duration <= 960 && duration % 15 === 0
                      ? formatShiftDuration(duration)
                      : "Enter 1 to 16 hours in 15-minute steps."}
                  </p>
                  <p className="text-sm text-slate-600">
                    Applies to new shifts and handovers. Individual employee hours take priority,
                    followed by branch hours and the business default.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={primaryBtn}
                      disabled={
                        busy ||
                        state.stale ||
                        state.isError ||
                        duration < 60 ||
                        duration > 960 ||
                        duration % 15 !== 0
                      }
                      onClick={() => void saveDuration(duration)}
                    >
                      Save planned hours
                    </button>
                    {editScope && rules.branch_shift_minutes?.[editScope] && (
                      <button
                        className={ghostBtn}
                        disabled={busy || state.stale || state.isError}
                        onClick={() => void saveDuration(null)}
                      >
                        Use business default
                      </button>
                    )}
                  </div>
                </div>
              </Modal>
            )}
          {state.isLoading && <p role="status">Loading authoritative shift information…</p>}
          {state.isError && (
            <p role="alert" className="text-sm text-rose-700">
              Shift status could not be verified: {errorText(state.error)}{" "}
              <button className={ghostBtn} onClick={() => void state.refetch()}>
                Retry
              </button>
            </p>
          )}
          {state.snapshot?.scope_warning && (
            <p role="alert" className="text-sm text-amber-800">
              {state.snapshot.scope_warning}
            </p>
          )}
          {state.stale && (
            <p role="status" className="text-sm text-amber-800">
              Offline or stale shift information. Reconnect before starting or changing a shift.
            </p>
          )}
          {pending && !mine && (
            <div className="text-xs bg-blue-50 border border-blue-200 text-blue-900 rounded-xl px-4 py-2.5 font-semibold">
              A shift was handed to you at {fmt(pending.ended_at)}. Confirm the cash received to
              start your shift.
            </div>
          )}
          <div className={`${cardCls} p-5`}>
            {!mine ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  {!pending && (
                    <>
                      <Field label="Opening cash (TZS)">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          className={`${inputCls} w-36`}
                          value={openingCash}
                          onChange={(e) => setOpeningCash(e.target.value)}
                        />
                      </Field>
                      <Field label="Drawer label (optional)">
                        <input
                          className={`${inputCls} w-40`}
                          value={drawer}
                          onChange={(e) => setDrawer(e.target.value)}
                        />
                      </Field>
                    </>
                  )}
                  <Field label="Planned hours (set by owner)">
                    <output className="block px-3 py-2 font-bold">
                      {formatShiftDuration(planned)}
                    </output>
                  </Field>
                  {pending && (
                    <Field label="Cash received (TZS)">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        className={`${inputCls} w-36`}
                        value={receivedCash}
                        onChange={(e) => setReceivedCash(e.target.value)}
                      />
                    </Field>
                  )}
                  <button
                    className={primaryBtn}
                    disabled={busy || !canStart}
                    onClick={() => void startShift()}
                  >
                    <Play className="w-3.5 h-3.5" /> {pending ? "Accept handover" : "Start shift"}
                  </button>
                </div>
                {pending && (
                  <Field label="Handover receipt notes (optional)">
                    <textarea
                      className={inputCls}
                      rows={2}
                      value={receivedNote}
                      onChange={(e) => setReceivedNote(e.target.value)}
                    />
                  </Field>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    {STATUS[mine.status]} · since {fmt(mine.started_at)}
                  </div>
                  <div className="text-3xl font-black text-slate-900 tabular-nums">
                    {clock(worked)}
                  </div>
                  <div className="text-xs text-slate-500">
                    Break {clock(breakSeconds(mine, now))} ·{" "}
                    {left >= 0 ? `${clock(left)} left` : `${clock(-left)} over planned`}
                    {mine.extended_minutes ? ` · extended ${mine.extended_minutes} min` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {mine.status === "on_break" ? (
                    <button
                      className={primaryBtn}
                      disabled={
                        busy ||
                        state.stale ||
                        state.isError ||
                        Boolean(state.snapshot?.scope_warning)
                      }
                      onClick={() => void act("resume", {}, "Shift resumed")}
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Resume shift
                    </button>
                  ) : (
                    <button
                      className={ghostBtn}
                      disabled={
                        busy ||
                        state.stale ||
                        state.isError ||
                        Boolean(state.snapshot?.scope_warning)
                      }
                      onClick={() => void act("break", {}, "Break started")}
                    >
                      <Coffee className="w-3.5 h-3.5" /> Take break
                    </button>
                  )}
                  {state.window?.warning && mayExtend && (
                    <button
                      className={primaryBtn}
                      disabled={busy || state.changing || state.stale}
                      onClick={() => void state.changeShift("continue")}
                    >
                      Extend 30 minutes
                    </button>
                  )}
                  <button className={ghostBtn} disabled={busy} onClick={() => setDialog("extend")}>
                    <Timer className="w-3.5 h-3.5" />{" "}
                    {mayExtend ? "Extend shift" : "Request extension"}
                  </button>
                  <button
                    className={ghostBtn}
                    disabled={busy}
                    onClick={() => setClosing("transfer")}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer shift
                  </button>
                  <button
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    disabled={busy || state.changing || state.offline}
                    onClick={() => void state.changeShift("end")}
                  >
                    <Square className="w-3.5 h-3.5" /> End shift
                  </button>
                </div>
              </div>
            )}
          </div>

          {state.snapshot && state.now !== null && (
            <ShiftTeamPanel
              branchId={ws.active_branch_id ?? ""}
              canEnd={manager || ws.role === "admin"}
              canExtend={(id) => canAdjustShiftTime(ws, id)}
              snapshot={{
                ...state.snapshot,
                shifts: manager ? shifts : shifts.filter((s) => s.user_id === userId),
                can_manage: state.snapshot.can_manage && manager,
                owner: state.snapshot.owner && ws.role === "owner",
              }}
              now={now}
              pharmacyId={pid}
              onReport={setReport}
            />
          )}
          <div className={`${cardCls} p-5 overflow-x-auto`}>
            <h3 className="font-black text-slate-900 text-sm mb-3">
              {manager ? "Team shift history" : "My shift history"}
            </h3>
            {visible.length === 0 ? (
              <Empty>No shifts yet.</Empty>
            ) : (
              <table className="w-full text-left text-xs min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                    <th className="py-2">Employee</th>
                    <th>Branch</th>
                    <th>Start</th>
                    <th>End</th>
                    <th>Planned h</th>
                    <th>Worked h</th>
                    <th>Break h</th>
                    <th>Extra h</th>
                    <th>Handover</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((s) => {
                    const w = workedSeconds(s, now);
                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 font-bold text-slate-900">{name(s.user_id)}</td>
                        <td>{branches.find((b) => b.id === s.branch_id)?.name ?? "—"}</td>
                        <td>{fmt(s.started_at)}</td>
                        <td>{fmt(s.ended_at)}</td>
                        <td>{(s.scheduled_minutes / 60).toFixed(2)}</td>
                        <td className="font-bold">
                          {hours(w)}
                          <span className="block text-[10px] text-amber-700">
                            {shiftHours(s, now, rules).review
                              ? "Requires Review"
                              : !s.ended_at
                                ? "Provisional"
                                : "Confirmed"}
                          </span>
                        </td>
                        <td>{hours(breakSeconds(s, now))}</td>
                        <td>{(s.extended_minutes / 60).toFixed(2)}</td>
                        <td>
                          {s.handover_to
                            ? `→ ${name(s.handover_to)}${s.accepted_at ? ` (accepted ${fmt(s.accepted_at)})` : " (waiting)"}`
                            : s.handover_from_shift
                              ? "Took over"
                              : "—"}
                        </td>
                        <td>
                          {STATUS[s.status]}
                          {s.awaiting_declaration && (
                            <p className="text-amber-800">Cash count pending</p>
                          )}
                        </td>
                        <td className="text-right">
                          {s.awaiting_declaration && s.user_id === userId && (
                            <button
                              type="button"
                              className={primaryBtn}
                              onClick={() => state.setReconcileId(s.id)}
                            >
                              Reconcile
                            </button>
                          )}
                          <button className={ghostBtn} onClick={() => setReport(s.id)}>
                            <FileText className="w-3.5 h-3.5" /> Report
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {manager && <EmployeeSummary shifts={shifts} name={name} now={now} rules={rules} />}

          {dialog === "extend" && (
            <Modal
              title={mayExtend ? "Extend shift" : "Request extension"}
              onClose={() => setDialog(null)}
            >
              <div className="space-y-3">
                <Field label="Extra minutes">
                  <input
                    type="number"
                    min={1}
                    max={720}
                    className={inputCls}
                    value={mins}
                    onChange={(e) => setMins(Number(e.target.value))}
                  />
                </Field>
                <Field label={mayExtend ? "Approval reason" : "Extension request reason"}>
                  <input
                    className={inputCls}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
                <button
                  className={primaryBtn}
                  disabled={
                    busy ||
                    state.stale ||
                    state.isError ||
                    !note.trim() ||
                    !Number.isInteger(mins) ||
                    mins < 1 ||
                    mins > 720
                  }
                  onClick={async () => {
                    if (!mine) return;
                    setBusy(true);
                    try {
                      await ShiftService.extension(mine.id, mins, note, mayExtend);
                      toast.success(
                        mayExtend
                          ? "Extension approved"
                          : "Extension requested — waiting for approval",
                      );
                      setDialog(null);
                      void qc.invalidateQueries({ queryKey: ["shift", pid] });
                    } catch (err) {
                      toast.error(errorText(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {mayExtend ? "Approve extension" : "Request extension"}
                </button>
              </div>
            </Modal>
          )}
          {state.reconcile && (
            <CloseShiftModal
              ws={ws}
              userId={userId}
              shift={state.reconcile}
              mode="end"
              onClose={() => state.setReconcileId(null)}
            />
          )}
          {closing && mine && (
            <CloseShiftModal
              ws={ws}
              userId={userId}
              shift={mine}
              mode={closing}
              onClose={() => setClosing(null)}
            />
          )}
          {report && state.snapshot && !shifts.some((s) => s.id === report) && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"
            >
              This report is not in the current branch’s most recent 500 visible shifts. Select the
              matching branch or ask the owner to review access.{" "}
              <button className={ghostBtn} onClick={() => setReport(null)}>
                Dismiss
              </button>
            </div>
          )}
          {report &&
            !state.snapshot?.can_reconcile &&
            shifts.some((s) => s.id === report && s.user_id === userId) && (
              <AttendanceReport
                ws={ws}
                shift={shifts.find((s) => s.id === report)!}
                onClose={() => setReport(null)}
              />
            )}
          {report && state.snapshot?.can_reconcile && shifts.some((s) => s.id === report) && (
            <ShiftReport
              ws={ws}
              shift={shifts.find((s) => s.id === report)!}
              name={name}
              now={now}
              rules={rules}
              canReview={manager}
              onClose={() => setReport(null)}
            />
          )}
        </>
      )}
    </div>
  );
}

function EmployeeSummary({
  shifts,
  name,
  now,
  rules,
}: {
  shifts: ManagedShift[];
  name: (id: string) => string;
  now: number;
  rules: ShiftRules;
}) {
  const by = new Map<
    string,
    {
      n: number;
      confirmed: number;
      provisional: number;
      review: number;
      approved: number;
      unapproved: number;
    }
  >();
  for (const s of shifts) {
    const r = by.get(s.user_id) ?? {
      n: 0,
      confirmed: 0,
      provisional: 0,
      review: 0,
      approved: 0,
      unapproved: 0,
    };
    const m = shiftHours(s, now, rules);
    r.n++;
    r.confirmed += m.confirmed;
    r.provisional += m.provisional;
    r.review += m.reviewHours;
    r.approved += m.approved;
    r.unapproved += m.unapproved;
    by.set(s.user_id, r);
  }
  return (
    <div className={`${cardCls} p-5 overflow-x-auto`}>
      <h3 className="font-black text-sm mb-2">Hours by employee</h3>
      <p className="text-xs text-slate-500 mb-3">
        Only confirmed closed hours are eligible for finalized reporting. Provisional and
        review-required hours are excluded. Most recent 500 visible shifts; this is not a complete
        payroll export.
      </p>
      <table className="w-full text-left text-xs min-w-[740px]">
        <thead>
          <tr className="border-b text-slate-500">
            <th>Employee</th>
            <th>Shifts</th>
            <th>Confirmed closed h</th>
            <th>Provisional active h</th>
            <th>Requires Review h</th>
            <th>Approved overtime h</th>
            <th>Unapproved overtime h</th>
          </tr>
        </thead>
        <tbody>
          {[...by].map(([id, r]) => (
            <tr key={id} className="border-b">
              <td className="py-3 font-bold">{name(id)}</td>
              <td>{r.n}</td>
              <td>{hours(r.confirmed)}</td>
              <td>{hours(r.provisional)}</td>
              <td className="text-amber-800">{hours(r.review)}</td>
              <td>{hours(r.approved)}</td>
              <td>{hours(r.unapproved)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ShiftReport({
  ws,
  shift,
  name,
  now,
  rules,
  canReview,
  onClose,
}: {
  ws: Workspace;
  shift: ManagedShift;
  name: (id: string | null) => string;
  now: number;
  rules: ShiftRules;
  canReview: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [reviewNote, setReviewNote] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const {
    data: a,
    isLoading,
    error: activityError,
  } = useQuery({
    queryKey: ["shift", ws.id, "activity", shift.id],
    queryFn: () =>
      ShiftService.activity(ws.id, shift.user_id, shift.started_at, shift.ended_at, shift.id),
  });
  const { data: summary, error: summaryError } = useQuery({
    queryKey: ["shift", ws.id, "summary", shift.id],
    queryFn: () => ShiftService.summary(shift.id),
  });
  const fmt = (value: string | null) => formatShiftTime(value, rules.timezone);
  const metrics = useQuery({
    queryKey: ["shift", ws.id, "metrics", shift.id],
    queryFn: () => ShiftService.timeMetrics(shift.id),
  });
  const rows: [string, string][] = [
    ...shift.daily_sales.map(
      (d) =>
        [
          `Sales ${d.day} (${rules.timezone})`,
          `${d.transactions} transactions · TZS ${formatNumber(d.net)}`,
        ] as [string, string],
    ),
    ["Shift number", shift.shift_number || "—"],
    ["Employee", name(shift.user_id)],
    ["Start", fmt(shift.started_at)],
    ["End", fmt(shift.ended_at)],
    [
      "Server-confirmed worked hours",
      metrics.data ? hours(metrics.data.confirmed_seconds) : "Awaiting server verification",
    ],
    [
      "Provisional worked hours",
      metrics.data ? hours(metrics.data.provisional_seconds) : "Awaiting server verification",
    ],
    [
      "Review-required hours",
      metrics.data ? hours(metrics.data.review_seconds) : "Awaiting server verification",
    ],
    ["Void records", "Not tracked by the current sales schema"],
    ["Branch", shift.branch_name || "Historical branch unresolved"],
    [
      "Hours classification",
      shiftHours(shift, now, rules).review
        ? "Requires Review — excluded from finalized calculations"
        : shift.ended_at
          ? "Confirmed closed"
          : "Provisional active",
    ],
    ["Planned hours", (shift.scheduled_minutes / 60).toFixed(2)],
    ["Recorded worked hours", hours(workedSeconds(shift, now))],
    ["Approved overtime hours", hours(shiftHours(shift, now, rules).approved)],
    ["Unapproved overtime hours", hours(shiftHours(shift, now, rules).unapproved)],
    ["Break", clock(breakSeconds(shift, now))],
    ["Extended", `${shift.extended_minutes} min`],
    ["Drawer", shift.drawer_label || "—"],
    ["Opening cash", money(shift.opening_cash ?? summary?.opening_cash)],
    ["Expected cash", money(shift.expected_cash ?? summary?.expected_cash)],
    ["Cash counted", money(shift.counted_cash)],
    ["Cash difference", money(shift.cash_difference)],
    ["Refunds", money(summary?.refunds)],
    ["Paid out", money(summary?.paid_outs)],
    ["Cash drops", money(summary?.drops)],
    [
      "Handover",
      shift.handover_to
        ? `To ${name(shift.handover_to)}`
        : shift.handover_from_shift
          ? "Received from prior shift"
          : "—",
    ],
    ["Cash handed over", money(shift.handover_cash)],
    ["Cash received", money(shift.received_cash)],
    ["Handover details", noteText(shift.handover_notes)],
    ["Receiver note", shift.received_note || "—"],
    ["Sales handled", isLoading ? "…" : String(a?.sales ?? 0)],
    ["Total recorded sales", isLoading ? "…" : money(a?.revenue)],
    ["Gross sales (linked)", money(summary?.gross)],
    ["Discounts (linked)", money(summary?.discounts)],
    ["Net sales (linked)", money(summary?.net)],
    ["Cash sales (linked)", money(summary?.cash)],
    ["Mobile money sales (linked)", money(summary?.mobile)],
    ["Card sales (linked)", money(summary?.card)],
    ["Bank transfer sales (linked)", money(summary?.bank)],
    ["Other sales (linked)", money(summary?.other)],
    ["Prescriptions dispensed", isLoading ? "…" : String(a?.rx ?? 0)],
    ["Stock changes", isLoading ? "…" : String(a?.stock ?? 0)],
    ["Review status", shift.review_status || "—"],
    ["Review note", shift.review_note || "—"],
    ["Close notes", shift.close_note || "—"],
    ["Notes", shift.note || "—"],
  ];
  return (
    <Modal title="Shift report" onClose={onClose} contained>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
        {metrics.error && (
          <p role="alert" className="text-xs text-rose-700">
            Could not verify worked hours: {errorText(metrics.error)}
          </p>
        )}
        {summaryError && (
          <p role="alert" className="mb-3 text-xs text-rose-600">
            Could not load shift totals: {errorText(summaryError)}
          </p>
        )}
        {activityError && (
          <p role="alert" className="mb-3 text-xs text-rose-600">
            Could not load activity totals: {errorText(activityError)}
          </p>
        )}
        {a?.unlinkedSales && (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            Some sales in this shift period are not linked to the shift. Linked sales totals and
            expected cash may be incomplete.
          </p>
        )}
        {canReview && shift.ended_at && (
          <div className="my-3 rounded-lg border border-amber-200 p-3 space-y-2">
            <Field label="Verified review reason (required)">
              <textarea
                className={inputCls}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </Field>
            <p className="text-xs text-slate-500">
              Approving confirms the original recorded hours after verification. It does not shorten
              or rewrite historical timestamps.
            </p>
            <div className="flex flex-wrap gap-2">
              {(["approved", "flagged", "explanation_requested"] as const).map((decision) => (
                <button
                  key={decision}
                  className={ghostBtn}
                  disabled={reviewing || !reviewNote.trim()}
                  onClick={async () => {
                    setReviewing(true);
                    try {
                      await ShiftService.review(shift.id, decision, reviewNote);
                      toast.success("Review and audit record saved");
                      await qc.invalidateQueries({ queryKey: ["shift", ws.id] });
                    } catch (err) {
                      toast.error(errorText(err));
                    } finally {
                      setReviewing(false);
                    }
                  }}
                >
                  {decision === "approved"
                    ? "Approve verified hours"
                    : decision === "flagged"
                      ? "Flag for review"
                      : "Request explanation"}
                </button>
              ))}
            </div>
          </div>
        )}
        <ShiftReconciliationPanel shiftId={shift.id} pharmacyId={ws.id} />
        <dl className="divide-y divide-slate-100 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="py-2 flex justify-between gap-4">
              <dt className="text-slate-500">{k}</dt>
              <dd className="font-bold text-slate-900 text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="shrink-0 flex justify-end border-t border-slate-200 p-4">
        <button className={primaryBtn} onClick={() => window.print()}>
          Print
        </button>
      </div>
    </Modal>
  );
}

function AttendanceReport({
  ws,
  shift,
  onClose,
}: {
  ws: Workspace;
  shift: ManagedShift;
  onClose: () => void;
}) {
  const declaration = useQuery({
    queryKey: ["shift", ws.id, "declaration", shift.id],
    queryFn: () => ShiftService.declaration(shift.id),
  });
  return (
    <Modal title="My shift record" onClose={onClose} contained>
      <div className="p-5 min-h-0 overflow-y-auto space-y-3">
        <p>
          Shift {shift.shift_number || shift.id.slice(0, 8)} · {STATUS[shift.status]}
        </p>
        <p>Started {new Date(shift.started_at).toLocaleString()}</p>
        {shift.ended_at && <p>Ended {new Date(shift.ended_at).toLocaleString()}</p>}
        {declaration.error && <p role="alert">Could not load your declaration.</p>}
        {declaration.data && (
          <>
            <h3 className="font-bold">Your locked declaration</h3>
            {(["cash", "mobile", "card", "bank"] as const).map((k) => (
              <p key={k}>
                {k}: {money(declaration.data![k])}
              </p>
            ))}
            <p>{declaration.data.notes}</p>
          </>
        )}
        <p className="text-xs text-slate-500">
          Recorded sales and reconciliation results are confidential to authorized management.
        </p>
      </div>
      <div className="p-4 border-t">
        <button className={primaryBtn} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
