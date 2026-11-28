import type { OperatingHours, ShiftRules } from "./shift-management";

export interface DayHours {
  enabled: boolean;
  open: string;
  close: string;
  always_open: boolean;
  break_start?: string;
  break_end?: string;
}
export interface BusinessDayReport {
  day: string;
  start_at: string;
  end_at: string;
  timezone: string;
  end_timezone: string;
  turnover_time: string;
  transactions: number;
  sales: number;
  discounts: number;
  tax: number;
  server_time: string;
  provisional: boolean;
  configuration_history: {
    effective_day: string;
    timezone: string;
    turnover_time: string;
    updated_at?: string;
  }[];
}
export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export function weeklyHours(hours: OperatingHours): DayHours[] {
  return (
    hours.weekly ??
    WEEKDAYS.map((_, day) => ({
      enabled: hours.days.includes(day),
      open: hours.open,
      close: hours.close,
      always_open: hours.always_open,
    }))
  );
}
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Evaluate the business clock, including the previous day's overnight opening. Never changes shifts. */
export function operatingStatus(now: number, rules: ShiftRules, branch?: string | null) {
  if (rules.hours_enabled === false) return { label: "Business hours disabled", closing: false };
  const hours = (!rules.centralized_hours && branch && rules.branches?.[branch]) || rules;
  if (!rules.operating_configured && !hours.weekly)
    return { label: "Operating hours not configured", closing: false };
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: rules.timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday"));
  const current = Number(part("hour")) * 60 + Number(part("minute"));
  const week = weeklyHours(hours),
    today = week[day]!,
    yesterday = week[(day + 6) % 7]!;
  const windows: { end: number; full: boolean; schedule: DayHours; offset: number }[] = [];
  if (
    yesterday.enabled &&
    !yesterday.always_open &&
    minutes(yesterday.close) < minutes(yesterday.open) &&
    current < minutes(yesterday.close)
  )
    windows.push({
      end: minutes(yesterday.close),
      full: false,
      schedule: yesterday,
      offset: -1440,
    });
  if (today.enabled) {
    const open = minutes(today.open),
      close = minutes(today.close);
    if (today.always_open) windows.push({ end: 1440, full: true, schedule: today, offset: 0 });
    else if (open !== close && current >= open && (close < open || current < close))
      windows.push({
        end: close < open ? close + 1440 : close,
        full: false,
        schedule: today,
        offset: 0,
      });
  }
  const available = windows.filter(({ schedule, offset }) => {
    if (!schedule.break_start || !schedule.break_end) return true;
    const opening = schedule.always_open ? 0 : minutes(schedule.open);
    let start = minutes(schedule.break_start),
      end = minutes(schedule.break_end);
    if (start < opening) start += 1440;
    if (end <= start % 1440) end += 1440;
    if (end < opening) end += 1440;
    return current < start + offset || current >= end + offset;
  });
  if (windows.length && !available.length) return { label: "On break", closing: false };
  if (available.length) {
    const until = Math.max(...available.map((w) => w.end)) - current;
    const closing = !available.some((w) => w.full) && until <= rules.closing_reminder_minutes;
    return {
      label: closing ? "Closing soon" : available.some((w) => w.full) ? "Open 24 hours" : "Open",
      closing,
    };
  }
  const openingSoon =
    today.enabled &&
    !today.always_open &&
    minutes(today.open) > current &&
    minutes(today.open) - current <= rules.closing_reminder_minutes;
  return { label: openingSoon ? "Opening soon" : "Closed", closing: false };
}
