import { Temporal } from "@js-temporal/polyfill";

export const REPORT_THEMES = [
  "light-navy",
  "midnight-blue",
  "electric-indigo",
  "graphite-dark",
  "sunset-orange",
  "turquoise-contrast",
  "purple-gradient",
] as const;
export type ReportTheme = (typeof REPORT_THEMES)[number];
export type ReportGrouping = "auto" | "hour" | "day" | "week" | "month" | "quarter" | "year";
export type RankingMetric =
  | "revenue"
  | "transactions"
  | "amp"
  | "atv"
  | "units"
  | "revenue_per_hour"
  | "target_achievement"
  | "profit";
export interface IntelligenceFilters {
  starts_on: string;
  ends_on: string;
  branch_id?: string | null;
  employee_ids?: string[];
  shift_ids?: string[];
  category_ids?: string[];
  product_groups?: string[];
  channels?: string[];
  grouping?: ReportGrouping;
  ranking_metric?: RankingMetric;
  starts_at?: string;
  ends_at?: string;
}
export interface IntelligenceItem {
  id: string;
  product_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  total: number;
  unit_cost: number | null;
  classification: "medicine" | "other" | "unknown";
  unit_multiplier: number | null;
  base_unit: string | null;
  category_id: string | null;
  category: string;
  group: string;
  historical_attributes: boolean;
  refunded_quantity?: number;
  refund_net?: number;
}
export interface IntelligenceSale {
  id: string;
  branch_id: string | null;
  branch_name: string;
  employee_id: string | null;
  employee_name: string;
  avatar_url: string | null;
  shift_id: string | null;
  created_at: string;
  local_at: string;
  channel: string;
  status: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  items: IntelligenceItem[];
  recognized_net?: number;
}
export interface IntelligenceShift {
  id: string;
  timezone?: string;
  branch_id: string | null;
  branch_name: string;
  user_id: string;
  employee_name: string;
  avatar_url: string | null;
  role: string | null;
  status: string;
  started_at: string;
  ended_at: string | null;
  shift_number: string | null;
  opening_cash: number;
  counted_cash: number | null;
  expected_cash: number | null;
  cash_difference: number | null;
  review_status: string | null;
  review_note: string | null;
  break_seconds: number;
  break_started_at: string | null;
  last_activity_at: string | null;
  scheduled_minutes: number;
  extended_minutes: number;
  reconciliation: {
    recorded: Record<string, number>;
    variances: Record<string, number>;
    status: string;
    revision: number;
    exceptions: string[];
    declared: Record<string, number | string> | null;
  } | null;
  deliveries: {
    id: string;
    revision: number;
    status: string;
    attempts: number;
    last_error: string | null;
    sent_at: string | null;
  }[];
}
export interface IntelligenceTarget {
  id: string;
  name: string;
  branch_id: string | null;
  employee_id: string | null;
  amount: number;
  period: string;
  starts_on: string;
  ends_on: string;
  status: string;
  revision: number;
  actual?: number;
}
export interface IntelligenceSource {
  business: { id: string; name: string; business_type: "pharmacy" | "supplier"; currency: string };
  timezone: string;
  as_of: string;
  scope: { branch_id: string | null; branch_ids: string[]; organization: boolean; profit: boolean };
  sales: IntelligenceSale[];
  shifts: IntelligenceShift[];
  staff: {
    id: string;
    name: string;
    avatar_url: string | null;
    role: string;
    branch_ids: string[] | null;
    branch_id: string | null;
  }[];
  targets: IntelligenceTarget[];
  expenses: { id: string; date: string; amount: number; category: string }[] | null;
  coverage: Record<string, string | boolean>;
}
export interface ReportMetrics {
  revenue: number;
  transactions: number;
  amp: number | null;
  app: number | null;
  atv: number | null;
  units: number;
  profit: number | null;
  medicine_units: number | null;
  medicine_revenue: number | null;
  base_unit: string | null;
}
export interface ReportEmployee extends ReportMetrics {
  id: string;
  name: string;
  avatar_url: string | null;
  contribution: number | null;
  hours: number | null;
  revenue_per_hour: number | null;
  target_achievement: number | null;
  rank: number;
}
export interface ReportMatrixRow extends ReportMetrics {
  id: string;
  name: string;
  kind: "branch" | "employee" | "shift";
  children: ReportMatrixRow[];
}
export interface IntelligenceReport {
  metrics: ReportMetrics;
  top_three: ReportMetrics;
  employees: ReportEmployee[];
  trend: { key: string; revenue: number; transactions: number }[];
  grouping: Exclude<ReportGrouping, "auto">;
  groups: { id: string; name: string; value: number }[];
  channels: { id: string; name: string; value: number }[];
  categories: { id: string; name: string; value: number }[];
  matrix: ReportMatrixRow[];
  targets: (IntelligenceTarget & {
    actual: number;
    achievement: number | null;
    remaining: number;
    complete_period: boolean;
  })[];
  warnings: string[];
  unassigned_revenue: number;
  expenses: number | null;
  net_profit: number | null;
}

/** Integer minor units; refuse values whose cents were already lost in JSON number parsing. */
function money(value: number): bigint {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 100)
    throw new Error("Amount exceeds reliable report precision");
  return BigInt(Math.round((value + Number.EPSILON * Math.sign(value)) * 100));
}
const amount = (value: bigint) => Number(value) / 100;
const ratio = (n: number, d: number) => (d > 0 ? n / d : null);
function allocate(total: bigint, weights: bigint[]) {
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum <= 0n) return weights.map(() => 0n);
  const result = weights.map((w) => (total * w) / sum);
  let remaining = total - result.reduce((a, b) => a + b, 0n);
  const remainders = weights
    .map((w, i) => ({ i, r: (total * w) % sum }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (const r of remainders) {
    if (remaining <= 0n) break;
    result[r.i] = (result[r.i] ?? 0n) + 1n;
    remaining--;
  }
  return result;
}
/** Shared by reports and dashboard: invoice discounts/tax reconcile to line revenue. */
export function allocateSaleNet(total: number, tax: number, lineAmounts: number[]) {
  return allocate(money(Math.max(0, total - tax)), lineAmounts.map(v => money(Math.max(0, v)))).map(amount);
}
interface Accumulator {
  revenue: bigint;
  transactions: Set<string>;
  units: number;
  baseUnits: number;
  cost: bigint;
  costKnown: boolean;
  medicineRevenue: bigint;
  medicineUnits: number;
  allUnitsKnown: boolean;
  bases: Set<string>;
}
const accumulator = (): Accumulator => ({
  revenue: 0n,
  transactions: new Set(),
  units: 0,
  baseUnits: 0,
  cost: 0n,
  costKnown: true,
  medicineRevenue: 0n,
  medicineUnits: 0,
  allUnitsKnown: true,
  bases: new Set(),
});
function metrics(a: Accumulator, profit: boolean): ReportMetrics {
  const medicineKnown = a.medicineUnits > 0;
  return {
    revenue: amount(a.revenue),
    transactions: a.transactions.size,
    units: a.units,
    amp: medicineKnown ? ratio(amount(a.medicineRevenue), a.medicineUnits) : null,
    app: a.allUnitsKnown && a.bases.size === 1 ? ratio(amount(a.revenue), a.baseUnits) : null,
    atv: ratio(amount(a.revenue), a.transactions.size),
    profit: profit && a.costKnown ? amount(a.revenue - a.cost) : null,
    medicine_units: medicineKnown ? a.medicineUnits : null,
    medicine_revenue: medicineKnown ? amount(a.medicineRevenue) : null,
    base_unit: medicineKnown ? "recorded selling unit" : null,
  };
}
function merge(target: Accumulator, source: Accumulator) {
  target.revenue += source.revenue;
  target.cost += source.cost;
  target.units += source.units;
  target.baseUnits += source.baseUnits;
  target.medicineRevenue += source.medicineRevenue;
  target.medicineUnits += source.medicineUnits;
  target.costKnown &&= source.costKnown;
  target.allUnitsKnown &&= source.allUnitsKnown;
  source.transactions.forEach((id) => target.transactions.add(id));
  source.bases.forEach((x) => target.bases.add(x));
}
function localDateTime(value: string) {
  return Temporal.PlainDateTime.from(value.replace(" ", "T"));
}
export function reportBucket(value: string, grouping: Exclude<ReportGrouping, "auto">) {
  const d = localDateTime(value),
    day = d.toPlainDate();
  if (grouping === "hour") return `${day} ${String(d.hour).padStart(2, "0")}:00`;
  if (grouping === "day") return day.toString();
  if (grouping === "week") return day.subtract({ days: day.dayOfWeek - 1 }).toString();
  if (grouping === "month") return `${d.year}-${String(d.month).padStart(2, "0")}`;
  if (grouping === "quarter") return `${d.year} Q${Math.ceil(d.month / 3)}`;
  return String(d.year);
}
export function resolveReportGrouping(f: IntelligenceFilters): Exclude<ReportGrouping, "auto"> {
  if (f.grouping && f.grouping !== "auto") return f.grouping;
  const days = Temporal.PlainDate.from(f.starts_on).until(Temporal.PlainDate.from(f.ends_on)).days;
  return days < 2
    ? "hour"
    : days < 93
      ? "day"
      : days < 367
        ? "week"
        : days < 1096
          ? "month"
          : "quarter";
}
function shiftHours(
  s: IntelligenceShift,
  f: IntelligenceFilters,
  source: IntelligenceSource,
): number | null {
  const beginning = f.starts_at
    ? Date.parse(f.starts_at)
    : Date.parse(
        Temporal.PlainDate.from(f.starts_on)
          .toZonedDateTime({ timeZone: s.timezone ?? source.timezone, plainTime: "00:00" })
          .toInstant()
          .toString(),
      );
  const ending = f.ends_at
    ? Date.parse(f.ends_at)
    : Date.parse(
        Temporal.PlainDate.from(f.ends_on)
          .add({ days: 1 })
          .toZonedDateTime({ timeZone: s.timezone ?? source.timezone, plainTime: "00:00" })
          .toInstant()
          .toString(),
      );
  const start = Date.parse(s.started_at),
    end = Math.min(Date.parse(s.ended_at ?? source.as_of), Date.parse(source.as_of));
  const a = Math.max(start, beginning),
    b = Math.min(end, ending);
  if (b <= a) return 0;
  // A total break counter cannot reliably locate breaks inside a clipped overnight interval.
  if ((a > start || b < end) && s.break_seconds > 0) return null;
  const openBreak = s.break_started_at
    ? Math.max(0, b - Math.max(a, Date.parse(s.break_started_at))) / 1000
    : 0;
  return Math.max(0, (b - a) / 1000 - s.break_seconds - openBreak) / 3600;
}

/** One deterministic engine for authenticated server handlers, exports and AI facts.
 * Revenue is exclusive of tax; whole-invoice discounts are allocated using largest remainder cents.
 */
export function calculateIntelligence(
  source: IntelligenceSource,
  filters: IntelligenceFilters,
): IntelligenceReport {
  const grouping = resolveReportGrouping(filters),
    warnings = new Set<string>(),
    total = accumulator(),
    rankAcc = new Map<string, Accumulator>();
  const names = new Map<string, { name: string; avatar_url: string | null }>(),
    matrixAcc = new Map<
      string,
      {
        acc: Accumulator;
        name: string;
        kind: "branch" | "employee" | "shift";
        parent: string | null;
      }
    >();
  const trend = new Map<string, { key: string; acc: Accumulator }>(),
    groups = new Map<string, bigint>(),
    channels = new Map<string, bigint>(),
    categories = new Map<string, { name: string; lines: Set<string> }>();
  const filteredProducts = !!(filters.category_ids?.length || filters.product_groups?.length);
  const start = Temporal.PlainDate.from(filters.starts_on),
    end = Temporal.PlainDate.from(filters.ends_on);
  const days = start.until(end).days;
  if (days < 0 || days > 3660) throw new Error("Invalid reporting period");
  if (grouping === "hour" && days > 60)
    throw new Error("Choose a shorter period for hourly grouping");
  for (let day = start; Temporal.PlainDate.compare(day, end) <= 0; day = day.add({ days: 1 })) {
    const hours = grouping === "hour" ? 24 : 1;
    for (let h = 0; h < hours; h++) {
      const key = reportBucket(`${day}T${String(h).padStart(2, "0")}:00:00`, grouping);
      if (!trend.has(key)) trend.set(key, { key, acc: accumulator() });
    }
  }
  const matrixNode = (
    id: string,
    name: string,
    kind: "branch" | "employee" | "shift",
    parent: string | null,
  ) => {
    if (!matrixAcc.has(id)) matrixAcc.set(id, { acc: accumulator(), name, kind, parent });
    return matrixAcc.get(id)!;
  };
  let unassigned = 0n;
  for (const sale of source.sales) {
    if (filters.branch_id && sale.branch_id !== filters.branch_id) continue;
    if (!["paid", "completed", "refunded"].includes(sale.status)) continue;
    if (filters.channels?.length && !filters.channels.includes(sale.channel)) continue;
    if (
      filters.employee_ids?.length &&
      (!sale.employee_id || !filters.employee_ids.includes(sale.employee_id))
    )
      continue;
    if (filters.shift_ids?.length && (!sale.shift_id || !filters.shift_ids.includes(sale.shift_id)))
      continue;
    const net = sale.status === "refunded" ? 0n : money(Math.max(0, sale.total - sale.tax));
    const weights = sale.items.map((i) => money(Math.max(0, i.total))),
      allocated = allocate(net, weights),
      a = accumulator();
    let lines = 0;
    for (const [index, item] of sale.items.entries()) {
      if (
        filters.category_ids?.length &&
        !filters.category_ids.includes(item.category_id ?? "unclassified")
      )
        continue;
      if (filters.product_groups?.length && !filters.product_groups.includes(item.group)) continue;
      lines++;
      const refunded = sale.status === "refunded";
      const qty = refunded ? 0 : Math.max(0, item.quantity - (item.refunded_quantity ?? 0));
      const revenue = refunded ? 0n : (allocated[index] ?? 0n) - money(item.refund_net ?? 0);
      if (revenue < 0n)
        throw new Error("Refund exceeds eligible line revenue; review source records");
      a.revenue += revenue;
      a.units += qty;
      if (item.unit_cost === null && qty > 0) a.costKnown = false;
      else if (item.unit_cost !== null) a.cost += money(item.unit_cost * qty);
      const converted =
        item.unit_multiplier !== null && item.unit_multiplier > 0 && !!item.base_unit;
      if (!converted && qty > 0) a.allUnitsKnown = false;
      else if (converted && qty > 0) {
        a.bases.add(item.base_unit!);
        a.baseUnits += qty * item.unit_multiplier!;
      }
      if (item.classification === "unknown" && qty > 0) {
        warnings.add(
          "Unclassified product lines are excluded from average medicine price; classify linked products to include them.",
        );
      }
      if (item.classification === "medicine") {
        a.medicineRevenue += revenue;
        a.medicineUnits += qty;
        if (item.historical_attributes && qty > 0)
          warnings.add(
            "Historical medicine classification uses linked product/category details; it may reflect current catalogue corrections.",
          );
      }
      groups.set(item.group, (groups.get(item.group) ?? 0n) + revenue);
      if (qty > 0) {
        const category = item.category_id ?? "unclassified";
        if (!categories.has(category))
          categories.set(category, { name: item.category, lines: new Set() });
        categories.get(category)!.lines.add(`${sale.id}:${item.product_id ?? item.id}`);
      }
    }
    if (filteredProducts && !lines) continue;
    if (!filteredProducts) {
      a.revenue =
        sale.status === "refunded"
          ? 0n
          : sale.recognized_net !== undefined
            ? money(sale.recognized_net)
            : net - money(sale.items.reduce((n, i) => n + (i.refund_net ?? 0), 0));
      if (!sale.items.length) {
        a.costKnown = false;
        a.allUnitsKnown = false;
        groups.set("Missing line details", (groups.get("Missing line details") ?? 0n) + a.revenue);
      }
    }
    a.transactions.add(sale.id);
    merge(total, a);
    const key = reportBucket(sale.local_at, grouping);
    if (!trend.has(key)) trend.set(key, { key, acc: accumulator() });
    merge(trend.get(key)!.acc, a);
    channels.set(sale.channel, (channels.get(sale.channel) ?? 0n) + a.revenue);
    const branch = `branch:${sale.branch_id ?? "unassigned"}`,
      employee = `${branch}:employee:${sale.employee_id ?? "unassigned"}`,
      shift = `${employee}:shift:${sale.shift_id ?? "unassigned"}`;
    merge(matrixNode(branch, sale.branch_name, "branch", null).acc, a);
    merge(matrixNode(employee, sale.employee_name, "employee", branch).acc, a);
    merge(
      matrixNode(
        shift,
        sale.shift_id
          ? (source.shifts.find((s) => s.id === sale.shift_id)?.shift_number ?? sale.shift_id)
          : "Unassigned historical shift",
        "shift",
        employee,
      ).acc,
      a,
    );
    if (sale.employee_id && sale.shift_id) {
      if (!rankAcc.has(sale.employee_id)) rankAcc.set(sale.employee_id, accumulator());
      merge(rankAcc.get(sale.employee_id)!, a);
      names.set(sale.employee_id, { name: sale.employee_name, avatar_url: sale.avatar_url });
    } else unassigned += a.revenue;
  }
  if (total.medicineUnits > 0)
    warnings.add(
      "Average medicine price is net classified medicine sales divided by recorded quantity sold, across selling units (for example tablets, strips and bottles); it is not a clinical dose price.",
    );
  if (!total.costKnown)
    warnings.add(
      "Historical cost snapshots are incomplete. Gross profit is unavailable; current product prices are not substituted.",
    );
  if (channels.has("unclassified"))
    warnings.add("Historical sales without a recorded channel remain unclassified.");
  if (unassigned > 0n)
    warnings.add(
      "Sales without reliable employee-and-shift attribution are included in revenue but excluded from employee ranking.",
    );
  if (source.coverage["partial_refunds_recorded"] === false)
    warnings.add(
      "Historical partial-refund amounts are not recorded in the current source; only recorded full refunds can be recognized.",
    );
  const targetRows = source.targets.map((t) => {
    const rows = source.sales.filter(
      (s) =>
        ["paid", "completed"].includes(s.status) &&
        (!t.branch_id || s.branch_id === t.branch_id) &&
        (!t.employee_id || s.employee_id === t.employee_id) &&
        s.local_at.slice(0, 10) >= t.starts_on &&
        s.local_at.slice(0, 10) <= t.ends_on,
    );
    const actual =
      t.actual ??
      amount(
        rows.reduce((n, s) => n + money(s.recognized_net ?? Math.max(0, s.total - s.tax)), 0n),
      );
    return {
      ...t,
      actual,
      achievement: t.amount > 0 ? (actual / t.amount) * 100 : null,
      remaining: Math.max(0, t.amount - actual),
      complete_period:
        t.actual !== undefined ||
        (filters.starts_on <= t.starts_on && filters.ends_on >= t.ends_on),
    };
  });
  // Actual attendance qualifies an employee even when no sale was linked to their shift.
  // A roster assignment or a staff record alone never creates ranking activity.
  const permittedShifts = source.shifts.filter(
    (s) =>
      (!filters.branch_id || s.branch_id === filters.branch_id) &&
      (!filters.employee_ids?.length || filters.employee_ids.includes(s.user_id)) &&
      (!filters.shift_ids?.length || filters.shift_ids.includes(s.id)) &&
      shiftHours(s, filters, source) !== 0,
  );
  for (const shift of permittedShifts) {
    if (!rankAcc.has(shift.user_id)) rankAcc.set(shift.user_id, accumulator());
    const profile = source.staff.find((person) => person.id === shift.user_id);
    names.set(shift.user_id, {
      name:
        profile?.name ??
        shift.employee_name ??
        names.get(shift.user_id)?.name ??
        "Historical employee",
      avatar_url:
        profile?.avatar_url ?? shift.avatar_url ?? names.get(shift.user_id)?.avatar_url ?? null,
    });
  }
  let employees: ReportEmployee[] = [...rankAcc].map(([id, a]) => {
    const relevant = permittedShifts.filter((s) => s.user_id === id),
      hours = relevant.map((s) => shiftHours(s, filters, source));
    const h = hours.some((x) => x === null)
      ? null
      : hours.reduce<number>((n, x) => n + (x ?? 0), 0);
    const targets = targetRows.filter((t) => t.employee_id === id && t.complete_period);
    const target = targets.reduce((n, t) => n + t.amount, 0),
      actual = targets.reduce((n, t) => n + t.actual, 0);
    const m = metrics(a, source.scope.profit);
    return {
      ...m,
      id,
      name: names.get(id)?.name ?? "Historical employee",
      avatar_url: names.get(id)?.avatar_url ?? null,
      rank: 0,
      contribution:
        ratio(m.revenue, total.revenue > 0n ? amount(total.revenue) : 0) === null
          ? null
          : (m.revenue / amount(total.revenue)) * 100,
      hours: h,
      revenue_per_hour: h !== null ? ratio(m.revenue, h) : null,
      target_achievement: target > 0 ? (actual / target) * 100 : null,
    };
  });
  const metric = filters.ranking_metric ?? "revenue";
  const value = (e: ReportEmployee): number | null =>
    metric === "revenue_per_hour"
      ? e.revenue_per_hour
      : metric === "target_achievement"
        ? e.target_achievement
        : e[metric];
  employees = employees
    .filter((e) => value(e) !== null)
    .sort(
      (a, b) =>
        (value(b) ?? 0) - (value(a) ?? 0) || b.revenue - a.revenue || a.id.localeCompare(b.id),
    )
    .map((e, i) => ({ ...e, rank: i + 1 }));
  const top = accumulator();
  employees.slice(0, 3).forEach((e) => merge(top, rankAcc.get(e.id)!));
  const buildMatrix = (parent: string | null): ReportMatrixRow[] =>
    [...matrixAcc]
      .filter(([, n]) => n.parent === parent)
      .map(([id, n]) => ({
        ...metrics(n.acc, source.scope.profit),
        id,
        name: n.name,
        kind: n.kind,
        children: buildMatrix(id),
      }))
      .sort((a, b) => b.revenue - a.revenue || a.id.localeCompare(b.id));
  const list = (m: Map<string, bigint>) =>
    [...m]
      .map(([id, n]) => ({ id, name: id, value: amount(n) }))
      .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  const expense =
    source.expenses !== null && !filteredProducts
      ? amount(source.expenses.reduce((n, e) => n + money(e.amount), 0n))
      : null;
  const main = metrics(total, source.scope.profit);
  return {
    metrics: main,
    top_three: metrics(top, source.scope.profit),
    employees,
    grouping,
    trend: [...trend.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((p) => ({
        key: p.key,
        revenue: amount(p.acc.revenue),
        transactions: p.acc.transactions.size,
      })),
    groups: list(groups),
    channels: list(channels),
    categories: [...categories]
      .map(([id, c]) => ({ id, name: c.name, value: c.lines.size }))
      .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id)),
    matrix: buildMatrix(null),
    targets: targetRows,
    warnings: [...warnings],
    unassigned_revenue: amount(unassigned),
    expenses: expense,
    net_profit: main.profit !== null && expense !== null ? main.profit - expense : null,
  };
}
