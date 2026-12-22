export interface ClosingExtension {
  id: string;
  receipts: string[];
  deadline: string;
  approved: boolean;
}
export interface Shift {
  closing_extension?: ClosingExtension;
  auto_end_at?: string;
  awaiting_declaration?: boolean;
  id: string; pharmacy_id: string; branch_id: string | null; user_id: string; status: 'active' | 'on_break' | 'ended' | 'transferred';
  started_at: string; ended_at: string | null; scheduled_minutes: number; extended_minutes: number; break_seconds: number;
  break_started_at: string | null; handover_to: string | null; handover_from_shift: string | null; accepted_at: string | null; note: string | null;
  shift_number?: string | null; drawer_label?: string | null; opening_cash?: number | null;
  expected_cash?: number | null; counted_cash?: number | null; cash_difference?: number | null;
  close_note?: string | null; handover_cash?: number | null; handover_notes?: unknown;
  received_cash?: number | null; received_note?: string | null; review_status?: string | null; review_note?: string | null;
}

export const STANDARD_SHIFT_MINUTES = 12 * 60 + 30;

export function formatShiftDuration(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h} hour${h === 1 ? "" : "s"}`, m && `${m} minute${m === 1 ? "" : "s"}`]
    .filter(Boolean).join(" ");
}

export function shiftWindow(shift: Shift, now: number) {
  const deadline = shift.auto_end_at ? Date.parse(shift.auto_end_at)
    : Date.parse(shift.started_at) + ((shift.scheduled_minutes ?? STANDARD_SHIFT_MINUTES) + (shift.extended_minutes ?? 0)) * 60_000;
  const remaining = deadline - now;
  return { deadline, remaining, warning: !shift.ended_at && remaining > 0 && remaining <= 30 * 60_000,
    expired: !shift.ended_at && remaining <= 0 };
}

/** Seconds worked = elapsed minus breaks (including a break still running). */
export function workedSeconds(s: Pick<Shift, 'started_at' | 'ended_at' | 'break_seconds' | 'break_started_at'>, now?: number): number {
  if (!s.ended_at && (now === undefined || !Number.isFinite(now))) throw new Error('A synchronized server time is required for an open shift');
  const end = s.ended_at ? Date.parse(s.ended_at) : now!;
  const openBreak = s.break_started_at ? Math.max(0, (end - Date.parse(s.break_started_at)) / 1000) : 0;
  return Math.max(0, Math.floor((end - Date.parse(s.started_at)) / 1000 - s.break_seconds - openBreak));
}
export function breakSeconds(s: Pick<Shift, 'ended_at' | 'break_seconds' | 'break_started_at'>, now?: number): number {
  if (!s.ended_at && (now === undefined || !Number.isFinite(now))) throw new Error('A synchronized server time is required for an open shift');
  const end = s.ended_at ? Date.parse(s.ended_at) : now!;
  return s.break_seconds + (s.break_started_at ? Math.max(0, Math.floor((end - Date.parse(s.break_started_at)) / 1000)) : 0);
}
/** Planned minutes including approved extensions. */
export const plannedMinutes = (s: Pick<Shift, 'scheduled_minutes' | 'extended_minutes'>) => s.scheduled_minutes + s.extended_minutes;
export function clock(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
}
export const hours = (sec: number) => (sec / 3600).toFixed(2);

export const PAYMENT_LABELS: Record<string, string> = { cash: 'Cash', mpesa: 'M-Pesa', tigopesa: 'Tigo Pesa', airtel: 'Airtel Money', card: 'Card' };
export interface ShiftSummary {
  sales_count: number; gross: number; discounts: number; net: number;
  cash: number; mobile: number; card: number; bank: number; other: number;
  refunds: number; paid_outs: number; drops: number; opening_cash: number; expected_cash: number;
}
export interface ShiftActivity { sales: number; revenue: number; rx: number; stock: number; unlinkedSales: boolean; }
export function summarizeShiftActivity(sales: { total: number }[], linkedCount: number, rx: number, stock: number): ShiftActivity {
  return {
    sales: sales.length,
    revenue: sales.reduce((total, sale) => total + Number(sale.total || 0), 0),
    rx,
    stock,
    unlinkedSales: sales.length > linkedCount,
  };
}
/** Every payment type in a fixed order, zero when unused, plus any unknown methods. */
export function paymentBreakdown(by: Record<string, number>): { key: string; label: string; amount: number }[] {
  const keys = [...Object.keys(PAYMENT_LABELS), ...Object.keys(by).filter((k) => !(k in PAYMENT_LABELS))];
  return keys.map((k) => ({ key: k, label: PAYMENT_LABELS[k] ?? k, amount: Number(by[k] ?? 0) }));
}
export const cashDifference = (counted: number, expected: number) => counted - expected;
