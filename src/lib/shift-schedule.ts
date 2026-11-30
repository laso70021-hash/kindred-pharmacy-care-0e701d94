import { Temporal } from '@js-temporal/polyfill';

export type ScheduleView = 'week' | 'month' | 'list';
export type RosterStatus = 'working' | 'off' | 'leave' | 'cancelled';
export type ShiftLabel = 'morning' | 'afternoon' | 'evening' | 'night';

export interface WeeklyDayRule {
  weekday: number;
  status: 'working' | 'off';
  start?: string;
  end?: string;
}
export interface RotationDayRule {
  day_offset: number;
  status: 'working' | 'off';
  start?: string;
  end?: string;
}
export interface ShiftScheduleDefinition {
  id: string;
  pharmacy_id: string;
  branch_id: string;
  user_id: string;
  timezone: string;
  recurrence: 'once' | 'weekly' | 'rotation';
  start_date: string;
  end_date: string;
  shift_label: ShiftLabel | null;
  occurrence_status: 'working' | 'off' | 'leave';
  start_time: string | null;
  end_time: string | null;
  weekly_days: WeeklyDayRule[];
  rotation: RotationDayRule[];
  rotation_anchor_date: string | null;
  notes: string | null;
  revision: number;
}
export interface ShiftScheduleEntry {
  occurrence_id: string;
  schedule_id: string;
  pharmacy_id: string;
  branch_id: string;
  branch_name: string;
  user_id: string;
  employee_name: string | null;
  occurrence_date: string;
  local_end_date: string;
  timezone: string;
  starts_at: string;
  ends_at: string;
  status: RosterStatus;
  shift_label: ShiftLabel | null;
  occurrence_revision: number;
  schedule_revision: number;
  schedule_status: 'active' | 'cancelled';
  schedule: ShiftScheduleDefinition;
}
export interface ShiftScheduleInput {
  id?: string;
  pharmacy_id: string;
  branch_id: string;
  user_id: string;
  timezone: string;
  recurrence: 'once' | 'weekly' | 'rotation';
  start_date: string;
  end_date: string;
  shift_label: ShiftLabel | null;
  occurrence_status: 'working' | 'off' | 'leave';
  start_time: string | null;
  end_time: string | null;
  weekly_days: WeeklyDayRule[];
  rotation: RotationDayRule[];
  rotation_anchor_date: string | null;
  notes: string | null;
}

/** Copy only roster rules. A new employee must be chosen; identity and revisions never carry over. */
export function copyScheduleInput(source: ShiftScheduleDefinition): ShiftScheduleInput {
  return {
    pharmacy_id: source.pharmacy_id, branch_id: source.branch_id, user_id: '',
    timezone: source.timezone, recurrence: source.recurrence,
    start_date: source.start_date, end_date: source.end_date,
    shift_label: source.shift_label, occurrence_status: source.occurrence_status,
    start_time: source.start_time, end_time: source.end_time,
    weekly_days: source.weekly_days.map((day) => ({ ...day })),
    rotation: source.rotation.map((day) => ({ ...day })),
    rotation_anchor_date: source.rotation_anchor_date, notes: source.notes,
  };
}
export interface ShiftScheduleTeamRow {
  user_id: string;
  employee_name: string | null;
  branch_id: string | null;
  current_status: 'working' | 'off' | 'leave' | null;
  current_occurrence_id: string | null;
  next_occurrence_id: string | null;
  next_start: string | null;
  next_end: string | null;
  next_date: string | null;
  next_label: ShiftLabel | null;
  timezone: string | null;
}

export const WEEKDAYS = [
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
  { value: 0, short: 'Sun', label: 'Sunday' },
] as const;

export function localDateAt(serverTime: string, timezone: string): string {
  return Temporal.Instant.from(serverTime).toZonedDateTimeISO(timezone).toPlainDate().toString();
}

export function rosterDayName(date: string): string {
  const weekday = Temporal.PlainDate.from(date).dayOfWeek % 7;
  return WEEKDAYS.find((day) => day.value === weekday)!.label;
}

export function rotationDayDate(anchor: string, offset: number): string {
  return Temporal.PlainDate.from(anchor).add({ days: offset }).toString();
}

export function scheduleCalendar(anchor: string, view: ScheduleView): { dates: string[]; from: string; to: string } {
  const day = Temporal.PlainDate.from(anchor);
  if (view === 'week') {
    const first = day.subtract({ days: day.dayOfWeek - 1 });
    const dates = Array.from({ length: 7 }, (_, i) => first.add({ days: i }).toString());
    return { dates, from: dates[0]!, to: dates[6]! };
  }
  const monthStart = Temporal.PlainDate.from({ year: day.year, month: day.month, day: 1 });
  const monthEnd = monthStart.add({ months: 1 }).subtract({ days: 1 });
  if (view === 'list') return { dates: [], from: monthStart.toString(), to: monthEnd.toString() };
  const first = monthStart.subtract({ days: monthStart.dayOfWeek - 1 });
  const dates = Array.from({ length: 42 }, (_, i) => first.add({ days: i }).toString());
  return { dates, from: dates[0]!, to: dates[41]! };
}

export function moveScheduleAnchor(anchor: string, view: ScheduleView, amount: number): string {
  const day = Temporal.PlainDate.from(anchor);
  return (view === 'week' ? day.add({ weeks: amount }) : day.add({ months: amount })).toString();
}

export function schedulePeriodLabel(anchor: string, view: ScheduleView): string {
  const day = Temporal.PlainDate.from(anchor);
  if (view !== 'week') return day.toPlainYearMonth().toString();
  const { from, to } = scheduleCalendar(anchor, view);
  return `${from} — ${to}`;
}

export function formatRosterInstant(value: string, timezone: string, includeDate = true): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    ...(includeDate ? { day: '2-digit', month: 'short', year: 'numeric' } : {}),
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

export function rosterBadge(row: ShiftScheduleTeamRow | undefined):
  | { kind: 'off' | 'leave'; text: string }
  | { kind: 'upcoming'; text: 'Upcoming Shift'; at: string; timezone: string }
  | null {
  if (!row) return null;
  if (row.current_status === 'off') return { kind: 'off', text: 'OFF Now' };
  if (row.current_status === 'leave') return { kind: 'leave', text: 'On Leave' };
  if (row.next_start && row.next_occurrence_id) {
    return { kind: 'upcoming', text: 'Upcoming Shift', at: row.next_start, timezone: row.timezone ?? 'Africa/Dar_es_Salaam' };
  }
  return null;
}
