import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { CalendarClock, Check, Clock, Copy, Globe, RotateCcw, Zap } from "lucide-react";
import { toast } from "sonner";
import { BusinessHoursService } from "@/lib/pharmacy-service";
import {
  businessHoursDraftSchema,
  type BusinessHoursDraft,
  type BusinessHoursStatus,
} from "@/lib/business-hours-contract";
import { WEEKDAYS } from "@/lib/business-hours";
import type { Workspace } from "@/lib/pharmacy-types";
import { cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

const discardMessage = "Discard unsaved Business Hours changes?";
const defaultWeek = () =>
  WEEKDAYS.map(() => ({
    enabled: true,
    open: "08:00",
    close: "20:00",
    always_open: false,
    break_start: "",
    break_end: "",
  }));
function Toggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-blue-600" : "bg-slate-300"}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`}
      />
    </button>
  );
}
function endMinute(start: string) {
  const minute = (Number(start.slice(0, 2)) * 60 + Number(start.slice(3)) + 1439) % 1440;
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
function Preview({ status, receivedAt }: { status: BusinessHoursStatus; receivedAt: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(performance.now() - receivedAt), 1000);
    return () => window.clearInterval(timer);
  }, [receivedAt]);
  const now = Date.parse(status.server_time) + elapsed;
  const format = (time: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: status.timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(time));
  const schedule = status.active_window?.schedule ?? status.today_schedule;
  const change = status.next_change_at
    ? Math.max(0, Date.parse(status.next_change_at) - now)
    : null;
  const minutes = change === null ? null : Math.ceil(change / 60_000);
  const active = status.active_window;
  const progress = active
    ? Math.min(
        100,
        Math.max(
          0,
          ((now - Date.parse(active.start)) / (Date.parse(active.end) - Date.parse(active.start))) *
            100,
        ),
      )
    : status.progress;
  const label = {
    open: "Open now",
    closed: "Closed",
    on_break: "On break",
    disabled: "Business hours disabled",
  }[status.status];
  const color =
    status.status === "open"
      ? "bg-green-100 text-green-800"
      : status.status === "on_break"
        ? "bg-amber-100 text-amber-800"
        : "bg-slate-100 text-slate-600";
  return (
    <section
      className={`${cardCls} p-5 space-y-4`}
      aria-label="Schedule Preview"
      aria-live="polite"
    >
      <h2 className="flex items-center gap-2 font-black">
        <CalendarClock className="h-5 w-5 text-blue-600" />
        Schedule Preview
      </h2>
      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${color}`}>
        {label}
      </span>
      <p className="text-xl font-black">
        {status.status === "disabled"
          ? "Schedule retained"
          : status.continuous_hours
            ? "Open around the clock"
            : status.status === "on_break"
              ? "Reopens after break"
              : status.status === "open" && status.next_closing_at
                ? `Closes ${format(status.next_closing_at)}`
                : status.next_opening_at
                  ? `Opens ${format(status.next_opening_at)}`
                  : "No upcoming opening"}
      </p>
      <progress
        aria-label="Operating hours progress"
        className="h-2 w-full accent-green-600"
        max={100}
        value={progress}
      />
      <dl className="space-y-3 text-sm text-slate-600">
        <div>
          <dt className="inline font-semibold">Local time: </dt>
          <dd className="inline">
            {new Intl.DateTimeFormat("en-GB", {
              timeZone: status.timezone,
              weekday: "long",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            }).format(new Date(now))}
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">Today: </dt>
          <dd className="inline">{WEEKDAYS[status.today]}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">
            {active ? "Current operating period" : "Today’s hours"}:{" "}
          </dt>
          <dd className="inline">
            {schedule.enabled
              ? schedule.always_open
                ? "24 hours"
                : `${schedule.open} – ${schedule.close}${schedule.close < schedule.open ? " (next day)" : ""}`
              : "Closed"}
          </dd>
        </div>
        {active &&
          active.source_day !==
            new Intl.DateTimeFormat("en-CA", { timeZone: status.timezone }).format(
              new Date(now),
            ) && <p className="text-xs">An overnight period may begin on the previous day.</p>}
        {schedule.break_start && schedule.break_end && (
          <div>
            <dt className="inline font-semibold">Break: </dt>
            <dd className="inline">
              {schedule.break_start} – {schedule.break_end}
            </dd>
          </div>
        )}
        {status.next_opening_at && (
          <div>
            <dt className="inline font-semibold">Next opening: </dt>
            <dd className="inline">{format(status.next_opening_at)}</dd>
          </div>
        )}
        {status.next_closing_at && (
          <div>
            <dt className="inline font-semibold">Next closing: </dt>
            <dd className="inline">{format(status.next_closing_at)}</dd>
          </div>
        )}
        {minutes !== null && (
          <div>
            <dt className="inline font-semibold">Next change in: </dt>
            <dd className="inline">
              {Math.floor(minutes / 60)}h {minutes % 60}m
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

export function BusinessHoursDashboard({ ws }: { ws: Workspace }) {
  const qc = useQueryClient();
  const saved = useQuery({
    queryKey: ["business-hours", ws.id],
    queryFn: () => BusinessHoursService.load(ws.id),
  });
  const savedPreview = useMemo(
    () => (saved.data ? { status: saved.data.status, receivedAt: performance.now() } : null),
    [saved.data],
  );
  const [draft, setDraft] = useState<BusinessHoursDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [copyDay, setCopyDay] = useState(1);
  const [tick, setTick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const form = draft ?? saved.data?.configuration;
  const dirty = Boolean(
    draft && JSON.stringify(draft) !== JSON.stringify(saved.data?.configuration),
  );
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const allowLeave = () => {
    if (!dirtyRef.current) return true;
    if (!window.confirm(discardMessage)) return false;
    dirtyRef.current = false;
    setDraft(null);
    return true;
  };
  useBlocker({ shouldBlockFn: () => !allowLeave(), enableBeforeUnload: dirty });
  useEffect(() => {
    const intercept = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Element &&
        !root.current?.contains(target) &&
        target.closest("a,button,select") &&
        !allowLeave()
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    // Workspace tabs, business/role selectors and Settings breadcrumbs use local state.
    document.addEventListener("click", intercept, true);
    document.addEventListener("change", intercept, true);
    return () => {
      document.removeEventListener("click", intercept, true);
      document.removeEventListener("change", intercept, true);
    };
  }, []);
  const serialized = JSON.stringify(form);
  const validation = businessHoursDraftSchema.safeParse(form);
  const preview = useQuery({
    queryKey: ["business-hours-preview", ws.id, serialized, tick],
    queryFn: async () => ({
      status: await BusinessHoursService.preview(ws.id, businessHoursDraftSchema.parse(form)),
      receivedAt: performance.now(),
    }),
    enabled: Boolean(form && validation.success && saved.data?.can_edit),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const currentStatus = preview.data?.status ?? saved.data?.status;
  const canEdit = saved.data?.can_edit;
  const refetchSaved = saved.refetch;
  useEffect(() => {
    const status = currentStatus;
    if (!status) return;
    const wait = status.next_change_at
      ? Math.min(
          60_000,
          Math.max(1000, Date.parse(status.next_change_at) - Date.parse(status.server_time) + 100),
        )
      : 60_000;
    const timer = window.setTimeout(() => {
      if (canEdit) setTick((n) => n + 1);
      else void refetchSaved();
    }, wait);
    return () => window.clearTimeout(timer);
  }, [currentStatus, canEdit, refetchSaved]);
  const zones = useMemo(
    () =>
      [
        ...new Set([
          form?.timezone ?? "Africa/Dar_es_Salaam",
          "Africa/Dar_es_Salaam",
          "UTC",
          ...(Intl.supportedValuesOf?.("timeZone") ?? []),
        ]),
      ].sort(),
    [form?.timezone],
  );
  if (saved.isPending) return <p role="status">Loading Business Hours…</p>;
  if (saved.error || !form)
    return (
      <div role="alert">
        {errorText(saved.error)}{" "}
        <button className={ghostBtn} onClick={() => saved.refetch()}>
          Retry
        </button>
      </div>
    );
  const editable = saved.data?.can_edit && !busy;
  const update = (patch: Partial<BusinessHoursDraft>) => setDraft({ ...form, ...patch });
  const dayUpdate = (index: number, patch: Partial<BusinessHoursDraft["weekly"][number]>) =>
    update({ weekly: form.weekly.map((day, i) => (i === index ? { ...day, ...patch } : day)) });
  const preset = (kind: "all" | "weekdays" | "saturday" | "default") => {
    if (
      kind === "default" &&
      !window.confirm(
        "Replace the weekly schedule with 08:00–20:00 every day, without breaks? Timezone and reporting period will be kept.",
      )
    )
      return;
    update({
      weekly: defaultWeek().map((day, i) => ({
        ...day,
        enabled: kind === "weekdays" ? i >= 1 && i <= 5 : kind === "saturday" ? i >= 1 : true,
        ...(kind === "all" ? { open: "00:00", close: "00:00", always_open: true } : {}),
      })),
    });
  };
  const save = async () => {
    if (!validation.success || !editable) return;
    setBusy(true);
    try {
      await BusinessHoursService.save(ws.id, validation.data);
      // Keep the leave guard armed until the persisted configuration has reloaded.
      const refreshed = await saved.refetch();
      if (refreshed.error)
        throw new Error(
          "Hours were saved, but reloading failed. Retry loading before leaving this page.",
        );
      setDraft(null);
      await Promise.all(
        [
          ["shift", ws.id],
          ["branch-monitor", ws.id],
          ["business-day", ws.id],
          ["ws", ws.id],
        ].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
      toast.success("Business Hours saved for all branches");
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div ref={root} className="space-y-5 text-slate-900">
      <header className="flex gap-4 items-center">
        <span className="rounded-2xl bg-blue-50 p-3 text-blue-600">
          <CalendarClock className="h-8 w-8" />
        </span>
        <div>
          <h1 className="text-2xl font-black">Business Hours</h1>
          <p className="text-sm text-slate-500">
            Set your pharmacy’s operating hours. Configure when your business opens and closes, and
            define the reporting period for daily sales.
          </p>
        </div>
      </header>
      {!saved.data?.can_edit && (
        <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">
          Read-only view. Only the actual business owner with an active account can edit these
          settings. Switching role previews does not grant ownership.
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1.5fr]">
        <section className={`${cardCls} p-4 flex items-center justify-between gap-3`}>
          <div>
            <h2 className="font-bold text-sm">Enable business hours</h2>
            <p className="text-xs text-slate-500 mt-1">
              Define when your business is open and closed.
            </p>
          </div>
          <Toggle
            label="Enable business hours"
            checked={form.enabled}
            disabled={!editable}
            onChange={(enabled) => update({ enabled })}
          />
        </section>
        <section className={`${cardCls} p-4`}>
          <label className="block text-sm font-bold">
            <span className="flex items-center gap-2 mb-2">
              <Globe className="h-4 w-4 text-blue-600" />
              Timezone
            </span>
            <select
              className={inputCls}
              disabled={!editable}
              value={form.timezone}
              onChange={(e) => update({ timezone: e.target.value })}
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone === "Africa/Dar_es_Salaam" ? "Africa/Dar_es_Salaam (EAT, UTC+3)" : zone}
                </option>
              ))}
            </select>
          </label>
        </section>
        <section
          className={`${cardCls} p-4 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 items-end`}
        >
          <label className="text-xs font-bold">
            Daily sales period (Report day)
            <select
              className={`${inputCls} mt-2`}
              disabled={!editable}
              value={form.report_mode}
              onChange={(e) =>
                update({
                  report_mode: e.target.value as "calendar" | "custom",
                  ...(e.target.value === "calendar" ? { turnover_time: "00:00" } : {}),
                })
              }
            >
              <option value="calendar">Calendar day</option>
              <option value="custom">Custom business day</option>
            </select>
          </label>
          <label className="text-xs font-bold">
            From
            <input
              type="time"
              aria-label="Report day from"
              className={`${inputCls} mt-2`}
              disabled={!editable || form.report_mode === "calendar"}
              value={form.turnover_time}
              onChange={(e) => update({ turnover_time: e.target.value })}
            />
          </label>
          <label className="text-xs font-bold">
            To
            <input
              aria-label="Report day to"
              className={`${inputCls} mt-2`}
              value={endMinute(form.turnover_time)}
              readOnly
            />
          </label>
        </section>
      </div>
      <p className="text-xs text-slate-500">
        One business schedule applies to all existing and future branches. Reporting periods are
        independent of opening hours; the “To” minute includes all seconds until the next boundary.{" "}
        {form.turnover_time !== "00:00" && "The reporting period ends the next day."} Reporting
        timezone and cutoff changes take effect on a future business day; finalized history is
        preserved.
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className={`${cardCls} min-w-0 p-4 sm:p-5`}>
          <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
            <div>
              <h2 className="font-black flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-blue-600" />
                Weekly Schedule
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Set opening and closing times for each day of the week.
              </p>
            </div>
            <div className="flex gap-2">
              <select
                aria-label="Day to copy"
                className={`${inputCls} !w-auto`}
                disabled={!editable}
                value={copyDay}
                onChange={(e) => setCopyDay(Number(e.target.value))}
              >
                {WEEKDAYS.map((day, i) => (
                  <option key={day} value={i}>
                    {day}
                  </option>
                ))}
              </select>
              <button
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-600 disabled:opacity-50"
                disabled={!editable}
                onClick={() => {
                  const source = form.weekly[copyDay];
                  if (source) update({ weekly: form.weekly.map(() => ({ ...source })) });
                }}
              >
                <Copy className="h-4 w-4" />
                Copy to all days
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  {[
                    "Day",
                    "Open",
                    "Opening Time",
                    "Closing Time",
                    "Break (Optional)",
                    "Actions",
                  ].map((label) => (
                    <th key={label} scope="col" className="px-2 py-3 font-bold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {form.weekly.map((day, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <th scope="row" className="px-2 py-4 text-left font-bold">
                      {WEEKDAYS[i]}
                    </th>
                    <td className="px-2 py-3">
                      <div className="flex gap-2 items-center">
                        <Toggle
                          label={`${WEEKDAYS[i]} open`}
                          checked={day.enabled}
                          disabled={!editable}
                          onChange={(enabled) => dayUpdate(i, { enabled })}
                        />
                        <span className="text-xs text-slate-500">
                          {day.enabled ? "Open" : "Closed"}
                        </span>
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <input
                        aria-label={`${WEEKDAYS[i]} opening time`}
                        type="time"
                        className={`${inputCls} min-w-[112px]`}
                        value={day.open}
                        disabled={!editable || !day.enabled || day.always_open}
                        onChange={(e) => dayUpdate(i, { open: e.target.value })}
                      />
                    </td>
                    <td className="px-2 py-3">
                      <input
                        aria-label={`${WEEKDAYS[i]} closing time`}
                        type="time"
                        className={`${inputCls} min-w-[112px]`}
                        value={day.close}
                        disabled={!editable || !day.enabled || day.always_open}
                        onChange={(e) => dayUpdate(i, { close: e.target.value })}
                      />
                      {day.enabled && (
                        <span className="block text-[10px] text-blue-600 mt-1">
                          {day.always_open ? "24 hours" : day.close < day.open ? "Next day" : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center gap-1">
                        <input
                          aria-label={`${WEEKDAYS[i]} break start`}
                          type="time"
                          className={`${inputCls} min-w-[105px]`}
                          value={day.break_start ?? ""}
                          disabled={!editable || !day.enabled}
                          onChange={(e) => dayUpdate(i, { break_start: e.target.value })}
                        />
                        <span>–</span>
                        <input
                          aria-label={`${WEEKDAYS[i]} break end`}
                          type="time"
                          className={`${inputCls} min-w-[105px]`}
                          value={day.break_end ?? ""}
                          disabled={!editable || !day.enabled}
                          onChange={(e) => dayUpdate(i, { break_end: e.target.value })}
                        />
                      </div>
                    </td>
                    <td className="px-2 py-3">
                      <details>
                        <summary
                          aria-label={`${WEEKDAYS[i]} actions`}
                          className="cursor-pointer list-none rounded-lg p-2 font-black"
                        >
                          •••
                        </summary>
                        <div className="space-y-2 py-2 text-xs">
                          <label className="flex gap-1">
                            <input
                              type="checkbox"
                              checked={day.always_open}
                              disabled={!editable || !day.enabled}
                              onChange={(e) =>
                                dayUpdate(
                                  i,
                                  e.target.checked
                                    ? { always_open: true, open: "00:00", close: "00:00" }
                                    : { always_open: false, open: "08:00", close: "20:00" },
                                )
                              }
                            />
                            24 hours
                          </label>
                          <button
                            disabled={!editable}
                            className={ghostBtn}
                            onClick={() => dayUpdate(i, { break_start: "", break_end: "" })}
                          >
                            Clear break
                          </button>
                        </div>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Overnight schedules continue into the next day. Closed days retain their time values.
            Select 24 hours in a day’s actions for all-day operation.
          </p>
        </section>
        <aside className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <section className={`${cardCls} p-5 space-y-3`}>
            <h2 className="font-black flex items-center gap-2">
              <Zap className="h-5 w-5 text-blue-600" />
              Quick Options
            </h2>
            {(
              [
                ["all", "Open 24/7"],
                ["weekdays", "Mon – Fri (08:00 – 20:00)"],
                ["saturday", "Mon – Sat (08:00 – 20:00)"],
                ["default", "Reset to default"],
              ] as const
            ).map(([kind, label]) => (
              <button
                key={kind}
                disabled={!editable}
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-left text-xs font-bold hover:bg-blue-50 disabled:opacity-50"
                onClick={() => preset(kind)}
              >
                {kind === "default" ? (
                  <RotateCcw className="h-4 w-4" />
                ) : (
                  <Clock className="h-4 w-4 text-blue-600" />
                )}
                {label}
              </button>
            ))}
          </section>
          {!validation.success ? (
            <p role="alert" className={`${cardCls} p-5 text-sm text-amber-700`}>
              {validation.error.issues
                .map((issue) => issue.message)
                .filter((v, i, list) => list.indexOf(v) === i)
                .join(". ")}
            </p>
          ) : preview.isFetching ? (
            <p className={`${cardCls} p-5 text-sm`} role="status">
              Updating server preview…
            </p>
          ) : preview.error ? (
            <p role="alert" className={`${cardCls} p-5 text-sm text-red-700`}>
              Preview unavailable: {errorText(preview.error)}
            </p>
          ) : (preview.data ?? savedPreview) ? (
            <Preview
              status={(preview.data ?? savedPreview)!.status}
              receivedAt={(preview.data ?? savedPreview)!.receivedAt}
            />
          ) : (
            <p className={`${cardCls} p-5 text-sm`}>Preview requires owner access.</p>
          )}
        </aside>
      </div>
      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 p-4 backdrop-blur">
        <span className="text-xs text-slate-500">
          {dirty ? "Unsaved changes" : "Saved configuration"}
          {saved.data?.updated_at
            ? ` · Updated ${new Intl.DateTimeFormat("en-GB", { timeZone: form.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date(saved.data.updated_at))}`
            : ""}
        </span>
        <div className="flex gap-3">
          <button
            className={`${ghostBtn} px-6 py-3`}
            disabled={busy || !dirty}
            onClick={() => setDraft(null)}
          >
            Cancel
          </button>
          <button
            className={`${primaryBtn} px-6 py-3`}
            disabled={!editable || !dirty || !validation.success}
            onClick={save}
          >
            <Check className="h-4 w-4" />
            {busy ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </footer>
    </div>
  );
}
