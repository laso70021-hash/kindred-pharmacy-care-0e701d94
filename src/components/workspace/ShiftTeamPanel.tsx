import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShiftService } from "@/lib/shift-service";
import { deliverShiftReport } from "@/lib/shift.functions";
import { shiftHours, type ManagedShift, type ShiftSnapshot } from "@/lib/shift-management";
import { breakSeconds, hours } from "@/lib/shifts";
import { formatNumber } from "@/lib/utils";
import { cardCls, Field, Modal, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";

const date = (value: string | null, timezone: string) =>
  value ? new Date(value).toLocaleString("en-GB", { timeZone: timezone }) : "Not recorded";
export function ShiftTeamPanel({
  snapshot,
  now,
  pharmacyId,
  onReport,
  branchId = "",
  canEnd = snapshot.can_manage,
  canExtend = () => snapshot.can_manage,
}: {
  branchId?: string;
  canEnd?: boolean;
  canExtend?: (branch: string | null) => boolean;
  snapshot: ShiftSnapshot;
  now: number;
  pharmacyId: string;
  onReport: (id: string) => void;
}) {
  const [employee, setEmployee] = useState("");
  const [role, setRole] = useState("");
  const branch = branchId;
  const [condition, setCondition] = useState("all");
  const [review, setReview] = useState<ManagedShift | null>(null);
  const [extension, setExtension] = useState<ManagedShift | null>(null);
  const [throughClose, setThroughClose] = useState(false);
  const [minutes, setMinutes] = useState(30);
  const [reason, setReason] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const email = useServerFn(deliverShiftReport);
  const timezone = snapshot.rules.timezone;
  const active = snapshot.shifts.filter((s) => !s.ended_at);
  const endShift = async (shift: ManagedShift) => {
    if (busy) return;
    setBusy(true);
    try {
      await ShiftService.endNow(shift.id);
      toast.success("Shift ended. The employee can submit their cash count from shift history.");
      await qc.invalidateQueries({ queryKey: ["shift", pharmacyId] });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  const matches = (s: ManagedShift) =>
    (!employee ||
      s.employee_name?.toLowerCase().includes(employee.toLowerCase()) ||
      s.user_id.includes(employee)) &&
    (!role || s.employee_role === role) &&
    (condition === "all" ||
      (condition === "review"
        ? shiftHours(s, now, snapshot.rules).review
        : s.status === condition));
  const groups = [
    ...snapshot.branches,
    ...(active.some((s) => !s.branch_id)
      ? [{ id: "", name: "Organization / historical branchless shifts", is_active: false }]
      : []),
  ];
  const submit = async () => {
    if (!review && !extension) return;
    setBusy(true);
    try {
      if (review) {
        // datetime-local is explicitly interpreted in UTC, independently of device timezone.
        await ShiftService.administrativeClose(review.id, `${end}:00Z`, reason);
        try {
          await email({ data: { shiftId: review.id } });
        } catch {
          toast.warning("Shift closed; email remains queued.");
        }
      } else if (extension && throughClose && extension.closing_extension) {
        await ShiftService.approveClosingTime(extension.id, extension.closing_extension.id, reason);
      } else if (extension) await ShiftService.extension(extension.id, minutes, reason, true);
      toast.success(
        review
          ? "Verified closure saved with audit history"
          : throughClose
            ? "Approved. The cashier can sync the saved receipts."
            : "Extension approved",
      );
      setReview(null);
      setExtension(null);
      setReason("");
      await qc.invalidateQueries({ queryKey: ["shift", pharmacyId] });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`${cardCls} p-5 space-y-4`}>
      {snapshot.can_manage &&
        snapshot.shifts
          .filter(
            (s) =>
              s.awaiting_declaration &&
              s.closing_extension &&
              !s.closing_extension.approved &&
              (!branch || s.branch_id === branch),
          )
          .map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm"
            >
              <div>
                <strong>
                  {s.employee_name || s.user_id} · {s.branch_name}
                </strong>
                <p>Shift ended. Saved receipts awaiting approval.</p>
              </div>
              <button
                type="button"
                className={primaryBtn}
                disabled={busy}
                onClick={() => {
                  setExtension(s);
                  setThroughClose(true);
                  setReason("Reconcile saved receipts after shift end");
                }}
              >
                Review saved receipts
              </button>
            </div>
          ))}
      <div>
        <h3 className="text-sm font-black">Currently on shift</h3>
        <p className="text-xs text-slate-500">
          Live recorded hours are provisional. Refreshed every 30 seconds. Times shown in {timezone}
          .
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Filter shift employee"
          className={`${inputCls} sm:w-44`}
          placeholder="Employee name or ID"
          value={employee}
          onChange={(e) => setEmployee(e.target.value)}
        />

        <select
          aria-label="Filter shift role"
          className={`${inputCls} sm:w-40`}
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">All roles</option>
          {[...new Set(active.map((s) => s.employee_role).filter(Boolean))].map((r) => (
            <option key={r} value={r!}>
              {r}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter shift condition"
          className={`${inputCls} sm:w-40`}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
        >
          <option value="all">All conditions</option>
          <option value="active">Working</option>
          <option value="on_break">On break</option>
          <option value="review">Requires Review</option>
        </select>
      </div>
      {groups
        .filter((b) => !branch || branch === b.id)
        .map((b) => {
          const team = active.filter((s) => (s.branch_id ?? "") === b.id && matches(s));
          const next = snapshot.shifts.filter(
            (s) => (s.branch_id ?? "") === b.id && s.status === "transferred" && !s.accepted_at,
          );
          return (
            <div key={b.id} className="border border-slate-200 rounded-xl p-3 space-y-3">
              <div className="flex flex-wrap justify-between gap-1 text-xs">
                <strong>{b.name}</strong>
                <span>
                  Next handover:{" "}
                  {next.length
                    ? next
                        .map((s) => s.handover_name || `Unresolved employee (${s.handover_to})`)
                        .join(", ")
                    : "No pending handover recorded"}
                </span>
              </div>
              {!team.length && (
                <p className="text-xs text-slate-500">No active employees match this view.</p>
              )}
              <div className="grid md:grid-cols-2 gap-3">
                {team.map((s) => {
                  const m = shiftHours(s, now, snapshot.rules);
                  return (
                    <article key={s.id} className="rounded-lg bg-slate-50 p-3 text-xs space-y-2">
                      <div className="flex items-center gap-2">
                        {s.avatar_url ? (
                          <img
                            src={s.avatar_url}
                            alt=""
                            className="size-8 rounded-full object-cover"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="size-8 rounded-full bg-blue-100 flex items-center justify-center font-bold"
                          >
                            {s.employee_name?.slice(0, 1) || "?"}
                          </span>
                        )}
                        <div>
                          <strong>{s.employee_name || `Unresolved employee (${s.user_id})`}</strong>
                          <p className="text-slate-500">{s.employee_role || "Role unresolved"}</p>
                        </div>
                      </div>
                      {(!s.employee_name ||
                        (!s.branch_id && s.employee_role !== "Business owner")) && (
                        <p className="text-amber-800">
                          Identity or historical branch requires review. No assignment has been
                          invented.
                        </p>
                      )}
                      <p>
                        Started {date(s.started_at, timezone)} ·{" "}
                        {s.status === "on_break" ? "On break" : "On shift"}{" "}
                        {m.review && <strong className="text-rose-700">· Requires Review</strong>}
                      </p>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
                        {[
                          ["Planned h", (s.scheduled_minutes / 60).toFixed(2)],
                          ["Recorded worked h", hours(m.worked)],
                          ["Elapsed h", hours(m.elapsed)],
                          ["Break h", hours(breakSeconds(s, now))],
                          ["Approved extra h", (s.extended_minutes / 60).toFixed(2)],
                          ["Unapproved overtime h", hours(m.unapproved)],
                          ...(snapshot.can_reconcile
                            ? [
                                ["Shift net sales", `TZS ${formatNumber(s.net_sales)}`],
                                ["Transactions", String(s.sales_count)],
                              ]
                            : []),
                        ].map(([label, value]) => (
                          <div key={label}>
                            <dt className="text-slate-500">{label}</dt>
                            <dd className="font-bold">{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="text-slate-500">
                        Last recorded activity: {date(s.last_activity_at, timezone)}. Activity is
                        supporting evidence, not proof of worked hours.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {snapshot.can_manage &&
                          s.closing_extension &&
                          (s.closing_extension.approved ? (
                            <p className="w-full font-semibold text-emerald-800">
                              Closing extension approved
                            </p>
                          ) : (
                            <button
                              type="button"
                              className={primaryBtn}
                              onClick={() => {
                                setExtension(s);
                                setThroughClose(true);
                                setReason("Reconcile pending receipts at shift close");
                              }}
                            >
                              Approve closing extension
                            </button>
                          ))}
                        <button className={ghostBtn} onClick={() => onReport(s.id)}>
                          Report
                        </button>
                        {canEnd && (
                          <button
                            className="rounded-lg bg-rose-700 px-3 py-2 font-semibold text-white"
                            type="button"
                            disabled={busy}
                            onClick={() => void endShift(s)}
                          >
                            End shift now
                          </button>
                        )}
                        {snapshot.can_manage && canExtend(s.branch_id) && (
                          <button
                            className={ghostBtn}
                            onClick={() => {
                              setExtension(s);
                              setThroughClose(false);
                              setReason("");
                            }}
                          >
                            Approve extension
                          </button>
                        )}
                        {snapshot.owner && (
                          <button
                            className={ghostBtn}
                            onClick={() => {
                              setReview(s);
                              setReason("");
                              setEnd("");
                            }}
                          >
                            Review / verified closure
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      {(review || extension) && (
        <Modal
          title={
            review
              ? "Owner review — verified administrative closure"
              : throughClose
                ? extension?.ended_at
                  ? "Approve saved receipts"
                  : "Approve closing extension"
                : "Approve shift extension"
          }
          onClose={() => {
            setReview(null);
            setExtension(null);
          }}
          contained
        >
          <div className="p-4 overflow-y-auto min-h-0 space-y-3">
            {review && (
              <>
                <p className="text-xs">
                  Original start: {date(review.started_at, timezone)} · planned{" "}
                  {review.scheduled_minutes / 60} h · breaks {hours(breakSeconds(review, now))} h ·
                  extensions {review.extended_minutes} min · elapsed{" "}
                  {hours(shiftHours(review, now, snapshot.rules).elapsed)} h.
                </p>
                <p className="text-xs">
                  First transaction: {date(review.first_transaction, timezone)} · Last transaction:{" "}
                  {date(review.last_transaction, timezone)} · Last activity:{" "}
                  {date(review.last_activity_at, timezone)}
                </p>
                <p className="text-xs">
                  Status: {review.status}. Handover: {review.handover_name || "None recorded"}.
                </p>
                <details className="text-xs">
                  <summary>Recorded shift events</summary>
                  {review.events.map((e, i) => (
                    <p key={i}>
                      {date(e.at, timezone)} · {e.action} · {e.note}
                    </p>
                  ))}
                </details>
                <Field label="Verified end date and time (UTC)">
                  <input
                    type="datetime-local"
                    className={inputCls}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </Field>
                <p className="text-xs text-slate-500">
                  Enter UTC. Recorded transactions and shift events must fit before this time.
                  Original values are preserved in the audit trail.
                </p>
              </>
            )}
            {extension && throughClose && extension.closing_extension && (
              <div className="space-y-2 text-sm">
                <strong>
                  {extension.employee_name || extension.user_id} · {extension.branch_name}
                </strong>
                {extension.ended_at ? (
                  <p>
                    Shift ended at {date(extension.ended_at, timezone)} ({timezone}). Approval only
                    allows the listed receipts to sync. The recorded end time stays unchanged.
                  </p>
                ) : (
                  <p>
                    Time limit reached at {date(extension.closing_extension.deadline, timezone)} (
                    {timezone}). Extra time will cover the gap through the cashier’s actual shift
                    end. Only these saved receipts can sync.
                  </p>
                )}
                <p className="break-words font-mono">
                  {extension.closing_extension.receipts.map((id) => id.slice(0, 8)).join(", ")}
                </p>
              </div>
            )}
            {extension && !throughClose && (
              <Field label="Approved extra minutes">
                <input
                  type="number"
                  min={1}
                  max={720}
                  className={inputCls}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </Field>
            )}
            <Field label="Mandatory verification / approval reason">
              <textarea
                className={inputCls}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          </div>
          <div className="p-4 border-t shrink-0">
            <button
              className={primaryBtn}
              disabled={
                busy ||
                !reason.trim() ||
                Boolean(review && !end) ||
                Boolean(
                  extension &&
                  (throughClose
                    ? !extension.closing_extension || reason.length > 500
                    : !Number.isInteger(minutes) || minutes < 1 || minutes > 720),
                )
              }
              onClick={() => void submit()}
            >
              {busy
                ? "Saving…"
                : review
                  ? "Save verified closure"
                  : throughClose
                    ? extension?.ended_at
                      ? "Approve receipts"
                      : "Extend to shift end"
                    : "Approve extension"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
