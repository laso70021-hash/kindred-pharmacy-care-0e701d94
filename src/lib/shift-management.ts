import type { Shift } from './shifts';
import { STANDARD_SHIFT_MINUTES, workedSeconds } from './shifts';
import { presetRange, type DateRange } from './date-range';
import { operatingStatus, type DayHours } from './business-hours';

export interface OperatingHours { open: string; close: string; always_open: boolean; days: number[]; weekly?: DayHours[] }
export interface ShiftRules extends OperatingHours {
  hours_enabled?: boolean; centralized_hours?: boolean;
  operating_configured?: boolean; turnover_time?: string;
  default_shift_minutes?: number; employee_minutes?: Record<string, number>;
  branch_shift_minutes?: Record<string, number>;
  timezone: string; overtime_minutes: number; manager_review_minutes: number; forgotten_hours: number;
  inactivity_minutes: number; closing_reminder_minutes: number; branches: Record<string, OperatingHours>;
}
export const DEFAULT_SHIFT_RULES: ShiftRules = {
  default_shift_minutes: STANDARD_SHIFT_MINUTES,
  timezone: 'Africa/Dar_es_Salaam', open: '08:00', close: '20:00', always_open: false,
  days: [0, 1, 2, 3, 4, 5, 6], overtime_minutes: 60, manager_review_minutes: 120,
  forgotten_hours: 24, inactivity_minutes: 30, closing_reminder_minutes: 30, branches: {},
};
export function shiftDuration(rules: ShiftRules, branch: string | null, employee?: string) {
  return (employee ? rules.employee_minutes?.[employee] : undefined)
    ?? (branch ? rules.branch_shift_minutes?.[branch] : undefined)
    ?? rules.default_shift_minutes ?? STANDARD_SHIFT_MINUTES;
}
export interface ManagedShift extends Shift {
  employee_name: string | null; avatar_url: string | null; employee_role: string | null;
  branch_name: string | null; handover_name: string | null; first_transaction: string | null;
  last_transaction: string | null; last_activity_at: string | null; requires_review: boolean;
  sales_count: number; net_sales: number; daily_sales: { day: string; transactions: number; net: number }[];
  events: { action: string; at: string; note: string | null; details?: unknown }[];
}
export interface ShiftSnapshot {
  server_time: string; mine: Shift | null; shifts: ManagedShift[]; rules: ShiftRules;
  owner: boolean; can_manage: boolean; can_reconcile?: boolean; branches: { id: string; name: string; is_active: boolean }[];
  scope_warning?: string | null;
}
export function shiftHours(s: Shift & { requires_review?: boolean }, now: number, rules = DEFAULT_SHIFT_RULES) {
  const worked = workedSeconds(s, now);
  const elapsed = Math.max(0, ((s.ended_at ? Date.parse(s.ended_at) : now) - Date.parse(s.started_at)) / 1000);
  const overtime = Math.max(0, worked - s.scheduled_minutes * 60);
  const approved = Math.min(overtime, s.extended_minutes * 60);
  const unapproved = Math.max(0, overtime - approved);
  const review = s.requires_review || ['pending', 'flagged', 'explanation_requested'].includes(s.review_status ?? '') ||
    (s.review_status !== 'approved' && (elapsed > rules.forgotten_hours * 3600 || unapproved >= rules.manager_review_minutes * 60));
  return { worked, elapsed, approved, unapproved, review: Boolean(review),
    confirmed: s.ended_at && !review ? worked : 0,
    provisional: !s.ended_at && !review ? worked : 0,
    reviewHours: review ? worked : 0 };
}
export function businessDayKey(value: string | number, timezone = DEFAULT_SHIFT_RULES.timezone): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const part = (type: string) => parts.find(p => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function businessDateRange(range: DateRange | null, serverNow: number | null, timezone = DEFAULT_SHIFT_RULES.timezone): DateRange | null {
  if (!range || serverNow === null || range.preset === 'custom' || range.preset === 'all') return range;
  const [year, month, day] = businessDayKey(serverNow, timezone).split('-').map(Number);
  return presetRange(range.preset, new Date(year!, month! - 1, day!));
}
export function closingReminder(now: number, rules: ShiftRules, branchId?: string | null): boolean {
  if(rules.hours_enabled===false)return false;
  if (rules.weekly || branchId && rules.branches[branchId]?.weekly) return operatingStatus(now,rules,branchId).closing;
  const hours = !rules.centralized_hours && branchId && rules.branches[branchId] || rules;
  if (hours.always_open) return false;
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: rules.timezone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', weekday: 'short' }).formatToParts(new Date(now));
  const get = (t: string) => p.find(x => x.type === t)?.value ?? '';
  const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(get('weekday'));
  const minute = Number(get('hour')) * 60 + Number(get('minute'));
  const minutes = (t: string) => Number(t.slice(0,2))*60 + Number(t.slice(3));
  const close = minutes(hours.close), open = minutes(hours.open);
  const operatingDay = close <= open && minute < close ? (day + 6) % 7 : day;
  const distance = (close - minute + 1440) % 1440;
  return hours.days.includes(operatingDay) && distance <= rules.closing_reminder_minutes;
}
