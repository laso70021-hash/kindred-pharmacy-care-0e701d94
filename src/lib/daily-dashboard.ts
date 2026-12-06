import { Temporal } from "@js-temporal/polyfill";
import type { BusinessHoursSnapshot } from "./business-hours-contract";
import type { Workspace } from "./pharmacy-types";
import { hasPermission } from "./access";

export interface DayConfig {
  effective_day: string;
  timezone: string;
  turnover_time: string;
}
export interface DashboardPeriod {
  day: string;
  start: string;
  end: string;
  timezone: string;
  endTimezone: string;
}
export function shiftDay(day: string, days: number) {
  return Temporal.PlainDate.from(day).add({ days }).toString();
}
function boundary(day: string, config: DayConfig) {
  // PostgreSQL AT TIME ZONE resolves overlaps/gaps to the later instant.
  return Temporal.PlainDateTime.from(`${day}T${config.turnover_time}`).toZonedDateTime(
    config.timezone,
    { disambiguation: "later" },
  ).epochMilliseconds;
}
export function dashboardPeriod(
  snapshot: BusinessHoursSnapshot,
  selected?: string | null,
  now = Date.parse(snapshot.server_time),
): DashboardPeriod {
  now = Math.floor(now);
  const history: DayConfig[] = snapshot.reporting_history.length
    ? snapshot.reporting_history
    : [
        {
          effective_day: "0001-01-01",
          timezone: snapshot.configuration.timezone,
          turnover_time: snapshot.configuration.turnover_time,
        },
      ];
  const sorted = [...history].sort((a, b) => a.effective_day.localeCompare(b.effective_day));
  const forDay = (day: string) =>
    sorted.filter((config) => config.effective_day <= day).at(-1) ?? sorted[0]!;
  const active =
    sorted.filter((config) => boundary(config.effective_day, config) <= now).at(-1) ?? sorted[0]!;
  const local = Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(active.timezone)
    .toPlainDateTime();
  const [h = 0, m = 0] = active.turnover_time.split(":").map(Number);
  let day = selected || local.subtract({ hours: h, minutes: m }).toPlainDate().toString();
  for (let i = 0; i < 6; i++) {
    const startConfig = forDay(day),
      endConfig = forDay(shiftDay(day, 1));
    const start = boundary(day, startConfig),
      end = boundary(shiftDay(day, 1), endConfig);
    if (end <= start) throw new Error("Invalid reporting-day boundary");
    if (selected || (start <= now && now < end))
      return {
        day,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        timezone: startConfig.timezone,
        endTimezone: endConfig.timezone,
      };
    day = shiftDay(day, start > now ? -1 : 1);
  }
  throw new Error("Could not resolve reporting day");
}
export function dailyCapabilities(ws: Workspace, branch: string | null) {
  const supplier = ws.business_type === "supplier";
  const at = supplier ? null : branch;
  const financialRole =
    supplier || ws.role === "owner" || ws.role === "admin" || ws.role === "manager";
  const pos =
    hasPermission(ws, "sales.history", branch) && hasPermission(ws, "prices.selling", branch);
  const wholesale =
    supplier &&
    hasPermission(ws, "procurement.view", null) &&
    hasPermission(ws, "prices.selling", null);
  const sales = financialRole && (pos || wholesale);
  return {
    sales,
    team:
      sales &&
      (!pos || hasPermission(ws, "reports.finance", branch)) &&
      (!wholesale || hasPermission(ws, "reports.finance", null)),
    staff: hasPermission(ws, "staff.view", at),
    inventory: hasPermission(ws, "inventory.view", branch),
    prescriptions: !supplier && hasPermission(ws, "prescriptions.view", branch),
    rider: ws.role === "delivery_rider",
  };
}
export interface DailySale {
  channel?: "pos" | "wholesale";
  id: string;
  number: string;
  total: number;
  at: string;
  userId: string | null;
  customerId: string | null;
  method: string;
  status: string;
  shiftId: string | null;
  items: {
    productId: string;
    name?: string;
    amount: number;
    quantity: number;
    netAmount?: number;
    cost?: number | null;
  }[];
}
export interface DailyPayment {
  id: string;
  saleId: string;
  number: string;
  amount: number;
  method: string;
  at: string;
  status: string;
}
export interface DailyDashboardData {
  sales: DailySale[];
  payments: DailyPayment[];
  team: boolean;
  salesAllowed: boolean;
  profitAllowed?: boolean;
  prescriptions: { pending: number; dispensed: number };
  deliveries: { id: string; label: string; status: string; createdAt: string; updatedAt: string }[];
}
export function dailySalesByUser(sales: DailySale[], permittedUserIds: readonly string[] = []) {
  const users = new Map<string, { id: string; total: number; transactions: number }>();
  const total = sales.reduce((sum, sale) => sum + sale.total, 0);
  for (const sale of sales) {
    const id = sale.userId ?? "unassigned";
    const row = users.get(id) ?? { id, total: 0, transactions: 0 };
    row.total += sale.total;
    row.transactions++;
    users.set(id, row);
  }
  for (const id of new Set(permittedUserIds)) {
    if (id && id !== "unassigned" && !users.has(id))
      users.set(id, { id, total: 0, transactions: 0 });
  }
  return [...users.values()]
    .sort((a, b) => b.total - a.total)
    .map((row) => ({
      id: row.id,
      total: row.total,
      transactions: row.transactions,
      customers: row.transactions,
      percent: total ? (row.total / total) * 100 : 0,
    }));
}
export function isWithinDay(at: string, period: DashboardPeriod) {
  return Date.parse(at) >= Date.parse(period.start) && Date.parse(at) < Date.parse(period.end);
}
export function dailyTrend(sales: DailySale[], period: DashboardPeriod) {
  const buckets = new Map<number, number>();
  const start = Date.parse(period.start);
  for (const sale of sales) {
    if (!isWithinDay(sale.at, period)) continue;
    const at = start + Math.floor((Date.parse(sale.at) - start) / 3600000) * 3600000;
    buckets.set(at, (buckets.get(at) ?? 0) + sale.total);
  }
  return [...buckets]
    .sort(([a], [b]) => a - b)
    .map(([at, amount]) => ({ at: new Date(at).toISOString(), amount }));
}
export function trialCountdown(end: string | null | undefined, now: number | null) {
  if (!end || !Number.isFinite(Date.parse(end))) return "Expiry unavailable";
  if (now === null) return "Checking time…";
  const seconds = Math.max(0, Math.ceil((Date.parse(end) - now) / 1000));
  if (!seconds) return "Trial ended";
  return `${Math.floor(seconds / 86400)}d ${String(Math.floor(seconds / 3600) % 24).padStart(2, "0")}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")} left`;
}
