import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, Copy, List, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Workspace, WsBranch, WsStaff } from "@/lib/pharmacy-types";
import { hasPermission } from "@/lib/access";
import { workspaceBranchIds } from "@/lib/inventory-scope";
import { ShiftScheduleService } from "@/lib/shift-schedule-service";
import {
  WEEKDAYS,
  copyScheduleInput,
  rosterDayName,
  rotationDayDate,
  formatRosterInstant,
  localDateAt,
  moveScheduleAnchor,
  scheduleCalendar,
  schedulePeriodLabel,
  type RotationDayRule,
  type ScheduleView,
  type ShiftLabel,
  type ShiftScheduleEntry,
  type ShiftScheduleInput,
} from "@/lib/shift-schedule";
import { Empty, Field, Modal, cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

const statusTone: Record<ShiftScheduleEntry["status"], string> = {
  working: "bg-primary/10 text-primary border-primary/20",
  off: "bg-muted text-muted-foreground border-border",
  leave: "bg-accent text-accent-foreground border-accent",
  cancelled: "bg-destructive/10 text-destructive border-destructive/20 line-through",
};
const statusLabel = {
  working: "Working",
  off: "OFF",
  leave: "Leave",
  cancelled: "Cancelled",
} as const;

interface Props {
  ws: Workspace;
  userId: string;
  canManage: boolean;
  branches: WsBranch[];
  staff: WsStaff[];
  defaultTimezone: string;
}

interface EditorState {
  input: ShiftScheduleInput;
  entry: ShiftScheduleEntry | null;
  key: string;
  cancelReason: string;
  copiedFrom?: string;
  saveError?: string;
}

function employeeHasBranch(person: WsStaff, branchId: string): boolean {
  if (!person.is_active) return false;
  if (person.branch_ids?.length) return person.branch_ids.includes(branchId);
  return !person.branch_id || person.branch_id === branchId;
}

function initialWeeklyDays() {
  return [] as ShiftScheduleInput["weekly_days"];
}

function initialRotation(): RotationDayRule[] {
  return [
    { day_offset: 0, status: "working", start: "08:00", end: "16:00" },
    { day_offset: 1, status: "off" },
  ];
}

export function ShiftSchedulePanel({
  ws,
  userId,
  canManage,
  branches,
  staff,
  defaultTimezone,
}: Props) {
  const qc = useQueryClient();
  const [view, setView] = useState<ScheduleView>("week");
  const [anchor, setAnchor] = useState<string | null>(null);
  const [branch, setBranch] = useState(ws.active_branch_id ?? "");
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [busy, setBusy] = useState(false);
  const availableBranches = useMemo(() => {
    const allowedIds = workspaceBranchIds(ws);
    return branches.filter(
      (b) => b.is_active && (allowedIds === null || allowedIds.includes(b.id)),
    );
  }, [branches, ws]);
  const clock = useQuery({
    queryKey: ["shift-schedule-clock", ws.id, userId],
    queryFn: () => ShiftScheduleService.serverTime(),
    refetchInterval: 60_000,
  });
  useEffect(() => {
    if (clock.data && !anchor) setAnchor(localDateAt(clock.data, defaultTimezone));
  }, [clock.data, anchor, defaultTimezone]);
  useEffect(() => {
    if (availableBranches.length === 1 && branch !== availableBranches[0]!.id)
      setBranch(availableBranches[0]!.id);
    else if (branch && !availableBranches.some((b) => b.id === branch)) setBranch("");
  }, [availableBranches, branch]);
  const range = anchor ? scheduleCalendar(anchor, view) : null;
  const schedule = useQuery({
    queryKey: [
      "shift-schedule",
      ws.id,
      userId,
      ws.role,
      ws.access?.revision ?? "",
      branch,
      range?.from,
      range?.to,
    ],
    queryFn: () =>
      ShiftScheduleService.list(
        ws.id,
        range!.from,
        range!.to,
        branch || null,
        canManage ? null : userId,
      ),
    enabled: Boolean(range && clock.data),
    refetchInterval: 60_000,
  });
  const entries = useMemo(() => schedule.data ?? [], [schedule.data]);
  const reusableSchedules = Array.from(
    new Map(
      entries
        .filter(
          (entry) =>
            entry.schedule_status !== "cancelled" &&
            hasPermission(ws, "shifts.manage", entry.branch_id, true),
        )
        .map((entry) => [entry.schedule_id, entry]),
    ).values(),
  );
  const openCopy = (entry: ShiftScheduleEntry) => {
    if (!canManage || !hasPermission(ws, "shifts.manage", entry.branch_id, true)) return;
    setEditor({
      entry: null,
      key: crypto.randomUUID(),
      cancelReason: "",
      copiedFrom: entry.employee_name ?? "Employee",
      input: copyScheduleInput(entry.schedule),
    });
  };
  const byDate = useMemo(() => {
    const grouped = new Map<string, ShiftScheduleEntry[]>();
    for (const entry of entries) {
      const rows = grouped.get(entry.occurrence_date) ?? [];
      rows.push(entry);
      grouped.set(entry.occurrence_date, rows);
    }
    return grouped;
  }, [entries]);
  const openNew = () => {
    if (!anchor || !availableBranches.length) return;
    const branchId = branch || availableBranches[0]!.id;
    const employee = staff.find((person) => employeeHasBranch(person, branchId));
    if (!employee) {
      toast.error("No active employee with access to the selected branch is available.");
      return;
    }
    setEditor({
      entry: null,
      key: crypto.randomUUID(),
      cancelReason: "",
      input: {
        pharmacy_id: ws.id,
        branch_id: branchId,
        user_id: employee.user_id,
        timezone: defaultTimezone,
        recurrence: "once",
        start_date: anchor,
        end_date: anchor,
        shift_label: null,
        occurrence_status: "working",
        start_time: "08:00",
        end_time: "16:00",
        weekly_days: initialWeeklyDays(),
        rotation: initialRotation(),
        rotation_anchor_date: anchor,
        notes: null,
      },
    });
  };
  const openEdit = (entry: ShiftScheduleEntry) => {
    if (!canManage || entry.status === "cancelled" || entry.schedule_status === "cancelled") return;
    const definition = entry.schedule;
    setEditor({
      entry,
      key: crypto.randomUUID(),
      cancelReason: "",
      input: {
        id: definition.id,
        pharmacy_id: definition.pharmacy_id,
        branch_id: definition.branch_id,
        user_id: definition.user_id,
        timezone: definition.timezone,
        recurrence: definition.recurrence,
        start_date: definition.start_date,
        end_date: definition.end_date,
        shift_label: definition.shift_label,
        occurrence_status: definition.occurrence_status,
        start_time: definition.start_time,
        end_time: definition.end_time,
        weekly_days: definition.weekly_days.map((day) => ({ ...day })),
        rotation: definition.rotation.map((day) => ({ ...day })),
        rotation_anchor_date: definition.rotation_anchor_date,
        notes: definition.notes,
      },
    });
  };
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["shift-schedule", ws.id] }),
      qc.invalidateQueries({ queryKey: ["shift-schedule-team", ws.id] }),
      qc.invalidateQueries({ queryKey: ["notifications", userId] }),
    ]);
  };
  const save = async () => {
    if (!editor || busy) return;
    setBusy(true);
    try {
      const result = await ShiftScheduleService.save(
        editor.input,
        editor.entry?.schedule_revision ?? null,
        editor.key,
      );
      toast.success(
        `Schedule saved with ${result.occurrence_count} dated occurrence${result.occurrence_count === 1 ? "" : "s"}. Attendance was not changed.`,
      );
      setEditor(null);
      await refresh();
    } catch (error) {
      const message = errorText(error);
      setEditor({ ...editor, saveError: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };
  const cancel = async (series: boolean) => {
    if (!editor?.entry || !editor.cancelReason.trim() || busy) return;
    setBusy(true);
    try {
      if (series)
        await ShiftScheduleService.cancelSchedule(
          editor.entry.schedule_id,
          editor.entry.schedule_revision,
          editor.cancelReason.trim(),
          crypto.randomUUID(),
        );
      else
        await ShiftScheduleService.cancelOccurrence(
          editor.entry.occurrence_id,
          editor.entry.occurrence_revision,
          editor.cancelReason.trim(),
          crypto.randomUUID(),
        );
      toast.success(
        series
          ? "Future occurrences cancelled. Attendance history is unchanged."
          : "Scheduled date cancelled. Attendance history is unchanged.",
      );
      setEditor(null);
      await refresh();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (series: boolean) => {
    if (!editor?.entry || editor.cancelReason.trim().length < 3 || busy) return;
    if (
      !window.confirm(
        series
          ? "Delete this schedule from the calendar? Attendance and audit history will be retained."
          : "Delete this date from the calendar? Attendance and audit history will be retained.",
      )
    )
      return;
    setBusy(true);
    try {
      await ShiftScheduleService.remove(
        editor.entry.schedule_id,
        series ? null : editor.entry.occurrence_id,
        series ? editor.entry.schedule_revision : editor.entry.occurrence_revision,
        editor.cancelReason.trim(),
      );
      toast.success("Removed from the calendar. Attendance history is unchanged.");
      setEditor(null);
      await refresh();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-black text-foreground">
            {canManage ? "Staff Schedule" : "My Schedule"}
          </h3>
          <p className="text-xs text-muted-foreground">
            Saved roster only — it does not start attendance or count worked hours. Times use{" "}
            {defaultTimezone}.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {reusableSchedules.length > 0 && (
              <select
                aria-label="Copy existing schedule"
                className={`${inputCls} max-w-64`}
                value=""
                onChange={(event) => {
                  const source = reusableSchedules.find(
                    (entry) => entry.schedule_id === event.target.value,
                  );
                  if (source) openCopy(source);
                }}
              >
                <option value="">Copy existing schedule…</option>
                {reusableSchedules.map((entry) => (
                  <option key={entry.schedule_id} value={entry.schedule_id}>
                    {entry.employee_name ?? "Employee"} · {entry.schedule.start_date} —{" "}
                    {entry.schedule.end_date}
                  </option>
                ))}
              </select>
            )}
            <button
              className={primaryBtn}
              onClick={openNew}
              disabled={
                !anchor || !availableBranches.length || !staff.some((person) => person.is_active)
              }
            >
              <Plus className="h-4 w-4" /> New schedule
            </button>
          </div>
        )}
      </div>
      <div
        className={`${cardCls} flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            className={ghostBtn}
            aria-label="Previous schedule period"
            onClick={() => anchor && setAnchor(moveScheduleAnchor(anchor, view, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            className={ghostBtn}
            onClick={() => clock.data && setAnchor(localDateAt(clock.data, defaultTimezone))}
          >
            Today
          </button>
          <button
            className={ghostBtn}
            aria-label="Next schedule period"
            onClick={() => anchor && setAnchor(moveScheduleAnchor(anchor, view, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="px-2 text-xs font-bold text-foreground">
            {anchor ? schedulePeriodLabel(anchor, view) : "Checking server date…"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {availableBranches.length > 1 && (
            <select
              aria-label="Schedule branch"
              className={`${inputCls} max-w-52`}
              value={branch}
              onChange={(event) => setBranch(event.target.value)}
            >
              <option value="">All permitted branches</option>
              {availableBranches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex rounded-lg bg-muted p-1" aria-label="Schedule view">
            {(["week", "month", "list"] as const).map((option) => (
              <button
                key={option}
                aria-pressed={view === option}
                className={`rounded-md px-3 py-1.5 text-xs font-bold capitalize ${view === option ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                onClick={() => setView(option)}
              >
                {option === "list" ? (
                  <List className="mr-1 inline h-3.5 w-3.5" />
                ) : (
                  <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
                )}
                {option}
              </button>
            ))}
          </div>
        </div>
      </div>
      {(clock.isError || schedule.isError) && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          {errorText(clock.error ?? schedule.error)}
        </p>
      )}
      {(clock.isPending || schedule.isPending) && (
        <p role="status" className="text-xs text-muted-foreground">
          Loading the authoritative roster…
        </p>
      )}
      {range && !schedule.isPending && !schedule.isError && view !== "list" && (
        <div className={`${cardCls} overflow-x-auto`}>
          <div className="min-w-[700px]">
            <div className="grid grid-cols-7 border-b border-border bg-muted/50 text-center text-[10px] font-bold uppercase text-muted-foreground">
              {WEEKDAYS.map((day) => (
                <span key={day.value} className="px-1 py-2">
                  {day.label}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {range.dates.map((date, index) => {
                const rows = byDate.get(date) ?? [];
                const outsideMonth = view === "month" && date.slice(0, 7) !== anchor?.slice(0, 7);
                return (
                  <div
                    key={date}
                    className={`min-h-28 border-b border-r border-border p-1.5 sm:min-h-36 sm:p-2 ${outsideMonth ? "bg-muted/40 text-muted-foreground" : "bg-background"}`}
                  >
                    <time
                      dateTime={date}
                      className="text-[10px] font-bold sm:text-xs"
                      title={`${rosterDayName(date)}, ${date}`}
                    >
                      {date.slice(8)}
                      {date.slice(8) === "01" ? ` ${date.slice(5, 7)}` : ""}
                    </time>
                    {!rows.length && (
                      <p className="mt-2 text-[10px] text-muted-foreground">No assignment</p>
                    )}
                    <div className="mt-1 space-y-1">
                      {rows.slice(0, 3).map((entry) => (
                        <button
                          key={entry.occurrence_id}
                          type="button"
                          disabled={!canManage || entry.status === "cancelled"}
                          onClick={() => openEdit(entry)}
                          aria-label={`${statusLabel[entry.status]} ${entry.employee_name ?? "Employee"} ${date}`}
                          className={`block w-full rounded border px-1 py-1 text-left text-[9px] font-semibold sm:text-[10px] ${statusTone[entry.status]}`}
                        >
                          <span className="block truncate">
                            {statusLabel[entry.status]} ·{" "}
                            {entry.shift_label ??
                              (entry.status === "working"
                                ? formatRosterInstant(entry.starts_at, entry.timezone, false)
                                : "All day")}
                          </span>
                          <span className="hidden truncate sm:block">
                            {canManage ? (entry.employee_name ?? "Employee") : entry.branch_name}
                          </span>
                        </button>
                      ))}
                      {rows.length > 3 && (
                        <button
                          className="text-[9px] font-bold text-primary"
                          onClick={() => setView("list")}
                        >
                          +{rows.length - 3} more
                        </button>
                      )}
                    </div>
                    {index === range.dates.length - 1 && (
                      <span className="sr-only">End of visible schedule</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {range && view === "list" && !schedule.isPending && (
        <div className={`${cardCls} p-3`}>
          {!entries.length ? (
            <Empty>No saved roster occurrences in this period.</Empty>
          ) : (
            <ul className="space-y-2" aria-label="Scheduled occurrences">
              {entries.map((entry) => (
                <li
                  key={entry.occurrence_id}
                  className={`rounded-xl border p-3 ${statusTone[entry.status]}`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-xs font-black">
                        {rosterDayName(entry.occurrence_date)} · {statusLabel[entry.status]}{" "}
                        {entry.shift_label ? `· ${entry.shift_label}` : ""} ·{" "}
                        {entry.employee_name ?? "Employee"}
                      </p>
                      <p className="mt-1 text-[11px] font-medium">
                        {entry.branch_name} · {entry.timezone}
                      </p>
                      <p className="mt-1 text-[11px]">
                        Start:{" "}
                        <time dateTime={entry.starts_at}>
                          {formatRosterInstant(entry.starts_at, entry.timezone)}
                        </time>
                      </p>
                      <p className="text-[11px]">
                        End:{" "}
                        <time dateTime={entry.ends_at}>
                          {formatRosterInstant(entry.ends_at, entry.timezone)}
                        </time>
                        {entry.local_end_date !== entry.occurrence_date && (
                          <span className="ml-1 font-bold">(next-day end)</span>
                        )}
                      </p>
                    </div>
                    {canManage &&
                      entry.status !== "cancelled" &&
                      entry.schedule_status !== "cancelled" && (
                        <button className={ghostBtn} onClick={() => openEdit(entry)}>
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {editor && (
        <ScheduleEditor
          editor={editor}
          setEditor={setEditor}
          ws={ws}
          branches={availableBranches}
          staff={staff}
          busy={busy}
          onSave={save}
          onCancel={cancel}
          onDelete={remove}
          onCopy={openCopy}
        />
      )}
    </div>
  );
}

function ScheduleEditor({
  editor,
  setEditor,
  ws,
  branches,
  staff,
  busy,
  onSave,
  onCancel,
  onDelete,
  onCopy,
}: {
  editor: EditorState;
  setEditor: (value: EditorState | null) => void;
  ws: Workspace;
  branches: WsBranch[];
  staff: WsStaff[];
  busy: boolean;
  onSave: () => void;
  onCancel: (series: boolean) => void;
  onDelete: (series: boolean) => void;
  onCopy: (entry: ShiftScheduleEntry) => void;
}) {
  const { input, entry } = editor;
  const update = (patch: Partial<ShiftScheduleInput>) =>
    setEditor({ ...editor, saveError: "", input: { ...input, ...patch } });
  const eligibleStaff = staff.filter((person) => employeeHasBranch(person, input.branch_id));
  const canWrite = hasPermission(ws, "shifts.manage", input.branch_id, true);
  const once = input.recurrence === "once";
  const workingOnce = once && input.occurrence_status === "working";
  const setWeekday = (weekday: number, status: "working" | "off" | "") => {
    const existing = input.weekly_days.filter((day) => day.weekday !== weekday);
    const previous = input.weekly_days.find((day) => day.weekday === weekday);
    update({
      weekly_days: status
        ? [
            ...existing,
            { weekday, status, start: previous?.start ?? "08:00", end: previous?.end ?? "16:00" },
          ]
        : existing,
    });
  };
  const setWeeklyRule = (
    weekday: number,
    patch: Partial<ShiftScheduleInput["weekly_days"][number]>,
  ) =>
    update({
      weekly_days: input.weekly_days.map((day) =>
        day.weekday === weekday ? { ...day, ...patch } : day,
      ),
    });
  const setRotationRule = (offset: number, patch: Partial<RotationDayRule>) =>
    update({
      rotation: input.rotation.map((day) =>
        day.day_offset === offset ? { ...day, ...patch } : day,
      ),
    });
  return (
    <Modal
      title={
        entry
          ? "Edit schedule"
          : editor.copiedFrom
            ? "Copy schedule to another employee"
            : "Create schedule"
      }
      onClose={() => !busy && setEditor(null)}
      contained
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          void onSave();
        }}
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">
            This saves a future roster only. It never starts or stops an attendance shift and does
            not change business opening hours.
          </p>
          <p className="text-xs text-muted-foreground">
            Recurring schedules preserve existing Leave/OFF dates. For one-off work, edit or cancel
            the conflicting date first.
          </p>
          {editor.saveError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {editor.saveError}
            </p>
          )}
          {entry && (
            <button
              type="button"
              className={ghostBtn}
              disabled={busy || !canWrite}
              onClick={() => onCopy(entry)}
            >
              <Copy className="h-4 w-4" /> Copy saved schedule to another employee
            </button>
          )}
          {editor.copiedFrom && (
            <p role="status" className="text-xs text-muted-foreground">
              Copied from {editor.copiedFrom}. Choose an employee and review the dates, working days
              and OFF pattern before saving. Separate date cancellations or exceptions are not
              copied.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Employee">
              <select
                required
                className={inputCls}
                value={input.user_id}
                onChange={(event) => update({ user_id: event.target.value })}
              >
                <option value="" disabled>
                  Choose an employee
                </option>
                {eligibleStaff.map((person) => (
                  <option key={person.user_id} value={person.user_id}>
                    {person.full_name} · {person.role.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Branch">
              <select
                required
                className={inputCls}
                value={input.branch_id}
                onChange={(event) => {
                  const branchId = event.target.value;
                  const current = staff.find((person) => person.user_id === input.user_id);
                  const keepEmployee = Boolean(current && employeeHasBranch(current, branchId));
                  update({
                    branch_id: branchId,
                    ...(keepEmployee
                      ? {}
                      : {
                          user_id:
                            staff.find((person) => employeeHasBranch(person, branchId))?.user_id ??
                            "",
                        }),
                  });
                }}
              >
                {branches.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Business timezone">
              <input
                required
                className={inputCls}
                value={input.timezone}
                onChange={(event) => update({ timezone: event.target.value.trim() })}
              />
            </Field>
            <Field label="Shift label">
              <select
                className={inputCls}
                value={input.shift_label ?? ""}
                onChange={(event) =>
                  update({ shift_label: (event.target.value || null) as ShiftLabel | null })
                }
              >
                <option value="">No label</option>
                {(["morning", "afternoon", "evening", "night"] as const).map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Recurrence">
              <select
                className={inputCls}
                value={input.recurrence}
                onChange={(event) => {
                  const recurrence = event.target.value as ShiftScheduleInput["recurrence"];
                  update({
                    recurrence,
                    occurrence_status: recurrence === "once" ? input.occurrence_status : "working",
                    end_date: recurrence === "once" ? input.start_date : input.end_date,
                  });
                }}
              >
                <option value="once">One date / exception</option>
                <option value="weekly">Recurring weekly days</option>
                <option value="rotation">Rotating pattern</option>
              </select>
            </Field>
            {once && (
              <Field label="Occurrence type">
                <select
                  className={inputCls}
                  value={input.occurrence_status}
                  onChange={(event) =>
                    update({
                      occurrence_status: event.target
                        .value as ShiftScheduleInput["occurrence_status"],
                    })
                  }
                >
                  <option value="working">Working</option>
                  <option value="off">OFF exception</option>
                  <option value="leave">Leave exception</option>
                </select>
              </Field>
            )}
            <Field label={once ? "Actual date" : "Range start date"}>
              <input
                type="date"
                required
                className={inputCls}
                value={input.start_date}
                onChange={(event) =>
                  update({
                    start_date: event.target.value,
                    ...(once ? { end_date: event.target.value } : {}),
                    ...(input.recurrence === "rotation" && !input.rotation_anchor_date
                      ? { rotation_anchor_date: event.target.value }
                      : {}),
                  })
                }
              />
            </Field>
            {!once && (
              <Field label="Range end date" hint="Recurrences are limited to 366 calendar days.">
                <input
                  type="date"
                  required
                  min={input.start_date}
                  className={inputCls}
                  value={input.end_date}
                  onChange={(event) => update({ end_date: event.target.value })}
                />
              </Field>
            )}
            {workingOnce && (
              <>
                <Field label="Local start time">
                  <input
                    type="time"
                    required
                    className={inputCls}
                    value={input.start_time ?? ""}
                    onChange={(event) => update({ start_time: event.target.value })}
                  />
                </Field>
                <Field
                  label="Local end time"
                  hint={
                    input.start_time && input.end_time && input.end_time <= input.start_time
                      ? "Overnight: the end is saved on the next local date."
                      : "End must differ from start."
                  }
                >
                  <input
                    type="time"
                    required
                    className={inputCls}
                    value={input.end_time ?? ""}
                    onChange={(event) => update({ end_time: event.target.value })}
                  />
                </Field>
              </>
            )}
            {input.recurrence === "rotation" && (
              <Field label="Rotation anchor date">
                <input
                  type="date"
                  required
                  className={inputCls}
                  value={input.rotation_anchor_date ?? input.start_date}
                  onChange={(event) => update({ rotation_anchor_date: event.target.value })}
                />
              </Field>
            )}
          </div>
          {input.recurrence === "weekly" && (
            <fieldset className="space-y-2 rounded-xl border border-border p-3">
              <legend className="px-1 text-xs font-black">Selected weekdays and daily times</legend>
              <p className="text-xs text-muted-foreground">
                Choose Working, OFF or No assignment for each named day. Only days you mark OFF are
                saved as days off.
              </p>
              {WEEKDAYS.map((weekday) => {
                const rule = input.weekly_days.find((day) => day.weekday === weekday.value);
                return (
                  <div
                    key={weekday.value}
                    className="grid gap-2 rounded-lg bg-muted/50 p-2 sm:grid-cols-[110px_110px_1fr_1fr] sm:items-center"
                  >
                    <span className="text-xs font-bold">{weekday.label}</span>
                    <select
                      aria-label={`${weekday.label} status`}
                      className={inputCls}
                      value={rule?.status ?? ""}
                      onChange={(event) =>
                        setWeekday(weekday.value, event.target.value as "working" | "off" | "")
                      }
                    >
                      <option value="">No assignment</option>
                      <option value="working">Working</option>
                      <option value="off">OFF</option>
                    </select>
                    {rule ? (
                      <>
                        {rule.status === "working" ? (
                          <>
                            <input
                              aria-label={`${weekday.label} start`}
                              type="time"
                              required
                              className={inputCls}
                              value={rule.start ?? ""}
                              onChange={(event) =>
                                setWeeklyRule(weekday.value, { start: event.target.value })
                              }
                            />
                            <input
                              aria-label={`${weekday.label} end`}
                              type="time"
                              required
                              className={inputCls}
                              value={rule.end ?? ""}
                              onChange={(event) =>
                                setWeeklyRule(weekday.value, { end: event.target.value })
                              }
                            />
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground sm:col-span-2">
                            Weekly OFF day
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground sm:col-span-2">
                        No roster entry; not an OFF day
                      </span>
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}
          {input.recurrence === "rotation" && (
            <fieldset className="space-y-2 rounded-xl border border-border p-3">
              <legend className="px-1 text-xs font-black">Rotation pattern</legend>
              <p className="text-xs text-muted-foreground">
                Day names below show the first cycle from the anchor date. The pattern repeats every{" "}
                {input.rotation.length} days, so weekdays can change in later cycles. Use recurring
                weekly days for fixed weekday days off.
              </p>
              {input.rotation.map((rule, index) => (
                <div
                  key={rule.day_offset}
                  className="grid gap-2 rounded-lg bg-muted/50 p-2 sm:grid-cols-[80px_110px_1fr_1fr] sm:items-center"
                >
                  <span className="text-xs font-bold">
                    Day {index + 1}
                    {(input.rotation_anchor_date || input.start_date) && (
                      <span className="block font-normal">
                        {rosterDayName(
                          rotationDayDate(
                            input.rotation_anchor_date || input.start_date,
                            rule.day_offset,
                          ),
                        )}
                        <br />
                        {rotationDayDate(
                          input.rotation_anchor_date || input.start_date,
                          rule.day_offset,
                        )}
                      </span>
                    )}
                  </span>
                  <select
                    aria-label={`Rotation day ${index + 1} status`}
                    className={inputCls}
                    value={rule.status}
                    onChange={(event) =>
                      setRotationRule(rule.day_offset, {
                        status: event.target.value as "working" | "off",
                      })
                    }
                  >
                    <option value="working">Working</option>
                    <option value="off">OFF</option>
                  </select>
                  {rule.status === "working" ? (
                    <>
                      <input
                        aria-label={`Rotation day ${index + 1} start`}
                        type="time"
                        required
                        className={inputCls}
                        value={rule.start ?? ""}
                        onChange={(event) =>
                          setRotationRule(rule.day_offset, { start: event.target.value })
                        }
                      />
                      <input
                        aria-label={`Rotation day ${index + 1} end`}
                        type="time"
                        required
                        className={inputCls}
                        value={rule.end ?? ""}
                        onChange={(event) =>
                          setRotationRule(rule.day_offset, { end: event.target.value })
                        }
                      />
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground sm:col-span-2">OFF day</span>
                  )}
                </div>
              ))}
              <button
                type="button"
                className={ghostBtn}
                disabled={input.rotation.length >= 28}
                onClick={() =>
                  update({
                    rotation: [
                      ...input.rotation,
                      { day_offset: input.rotation.length, status: "off" },
                    ],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add rotation day
              </button>
            </fieldset>
          )}
          <Field label="Notes (optional)">
            <textarea
              rows={2}
              maxLength={500}
              className={inputCls}
              value={input.notes ?? ""}
              onChange={(event) => update({ notes: event.target.value || null })}
            />
          </Field>
          {entry && (
            <div className="rounded-xl border border-border p-3">
              <Field
                label="Cancellation or deletion reason"
                hint="Required to cancel or delete a scheduled date or series. Attendance history is retained."
              >
                <input
                  className={inputCls}
                  maxLength={300}
                  value={editor.cancelReason}
                  onChange={(event) => setEditor({ ...editor, cancelReason: event.target.value })}
                />
              </Field>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={ghostBtn}
                  disabled={busy || !editor.cancelReason.trim()}
                  onClick={() => void onCancel(false)}
                >
                  Cancel this date
                </button>
                <button
                  type="button"
                  className={ghostBtn}
                  disabled={busy || !editor.cancelReason.trim()}
                  onClick={() => void onCancel(true)}
                >
                  Cancel future series
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-40"
                  disabled={busy || editor.cancelReason.trim().length < 3}
                  onClick={() => onDelete(false)}
                >
                  Delete this date
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-40"
                  disabled={busy || editor.cancelReason.trim().length < 3}
                  onClick={() => onDelete(true)}
                >
                  Delete whole schedule
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border p-4">
          <span className="text-[11px] text-muted-foreground">
            Revision {entry?.schedule_revision ?? 1} · no attendance side effects
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={ghostBtn}
              disabled={busy}
              onClick={() => setEditor(null)}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={primaryBtn}
              disabled={busy || !canWrite || !input.user_id || !input.branch_id}
            >
              {busy ? "Saving…" : "Save schedule"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
