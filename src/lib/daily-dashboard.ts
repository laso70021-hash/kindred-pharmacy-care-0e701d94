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
  const financialRole = ws.role === "owner" || ws.role === "admin" || ws.role === "manager";
  const wholesaleSales =
    supplier &&
    hasPermission(ws, "procurement.view", null) &&
    hasPermission(ws, "prices.selling", null);
  const posSales =
    financialRole &&
    hasPermission(ws, "sales.history", branch) &&
    hasPermission(ws, "prices.selling", branch);
  const sales = posSales || wholesaleSales;
  return {
    sales,
    posSales,
    wholesaleSales,
    team:
      (posSales && hasPermission(ws, "reports.finance", branch)) ||
      (wholesaleSales && hasPermission(ws, "reports.finance", null)),
    staff: hasPermission(ws, "staff.view", at),
    inventory: hasPermission(ws, "inventory.view", branch),
    prescriptions: !supplier && hasPermission(ws, "prescriptions.view", branch),
    rider: ws.role === "delivery_rider",
  };
}
export interface DailySale {
  source?: "pos" | "wholesale";
  id: string;
  number: string;
  total: number;
  tax?: number;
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
    unitCost?: number | null;
    totalCost?: number | null;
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
  posAllowed?: boolean;
  wholesaleAllowed?: boolean;
  scopeNote?: string;
  sales: DailySale[];
  payments: DailyPayment[];
  team: boolean;
  salesAllowed: boolean;
  profitAllowed?: boolean;
  prescriptions: { pending: number; dispensed: number };
  deliveries: { id: string; label: string; status: string; createdAt: string; updatedAt: string }[];
}
/** Gross profit uses recorded sale costs and proportionally allocated invoice discounts. */
export function dailyProductProfit(sales: DailySale[], names = new Map<string, string>()) {
  const products = new Map<
    string,
    { id: string; name: string; revenue: bigint; cost: bigint; complete: boolean }
  >();
  const cents = (value: number) => BigInt(Math.round(value * 100));
  let missingLines = 0;
  for (const sale of sales) {
    if (["refunded", "cancelled", "rejected", "draft", "pending", "void"].includes(sale.status))
      continue;
    const weights = sale.items.map((item) =>
      Number.isFinite(item.amount) && item.amount >= 0 ? cents(item.amount) : 0n,
    );
    const gross = weights.reduce((sum, value) => sum + value, 0n);
    const tax = sale.tax ?? 0;
    const net =
      Number.isFinite(sale.total) && Number.isFinite(tax) && tax >= 0 && sale.total >= tax
        ? cents(sale.total - tax)
        : null;
    const invoiceValid = sale.items.every(
      (item) =>
        Number.isFinite(item.amount) &&
        item.amount >= 0 &&
        Number.isFinite(item.quantity) &&
        item.quantity >= 0,
    );
    const allocated = weights.map((weight) =>
      net !== null && gross > 0n ? (net * weight) / gross : 0n,
    );
    if (net !== null && gross > 0n) {
      let remainder = net - allocated.reduce((sum, value) => sum + value, 0n);
      const order = weights
        .map((weight, index) => ({ index, remainder: (net * weight) % gross }))
        .sort((a, b) =>
          a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
        );
      for (const item of order)
        if (remainder-- > 0n) allocated[item.index] = allocated[item.index]! + 1n;
    }
    for (const [index, item] of sale.items.entries()) {
      const row = products.get(item.productId) ?? {
        id: item.productId,
        name: item.name || names.get(item.productId) || "Unnamed recorded product",
        revenue: 0n,
        cost: 0n,
        complete: true,
      };
      const known =
        invoiceValid &&
        net !== null &&
        (gross > 0n || net === 0n) &&
        Number.isFinite(item.amount) &&
        item.amount >= 0 &&
        Number.isFinite(item.quantity) &&
        item.quantity >= 0 &&
        (item.totalCost != null
          ? Number.isFinite(item.totalCost) && item.totalCost >= 0
          : item.unitCost != null && Number.isFinite(item.unitCost) && item.unitCost >= 0);
      if (!known) {
        row.complete = false;
        missingLines++;
      } else {
        row.revenue += allocated[index] ?? 0n;
        row.cost += cents(item.totalCost ?? item.unitCost! * item.quantity);
      }
      products.set(item.productId, row);
    }
  }
  return {
    missingLines,
    incompleteProducts: [...products.values()].filter((row) => !row.complete).length,
    products: [...products.values()]
      .filter((row) => row.complete)
      .map((row) => ({
        id: row.id,
        name: row.name,
        revenue: Number(row.revenue) / 100,
        cost: Number(row.cost) / 100,
        profit: Number(row.revenue - row.cost) / 100,
      }))
      .sort((a, b) => b.profit - a.profit || a.name.localeCompare(b.name))
      .slice(0, 10),
  };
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
