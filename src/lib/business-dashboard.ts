import { Temporal } from "@js-temporal/polyfill";
import { dashboardPeriod, shiftDay, type DailySale, type DashboardPeriod } from "./daily-dashboard";
import type { BusinessHoursSnapshot } from "./business-hours-contract";
import type { WsBatch, WsProduct } from "./pharmacy-types";

export type DashboardSpan = "day" | "week" | "month";
/** Latest activity is derived only from the already-authorized reporting rows. */
export function latestDashboardActivity(
  sales: DailySale[],
  snapshot: BusinessHoursSnapshot,
): string | null {
  const latest = sales.reduce((max, sale) => {
    const at = Date.parse(sale.at);
    return Number.isFinite(at) ? Math.max(max, at) : max;
  }, -Infinity);
  return Number.isFinite(latest) ? dashboardPeriod(snapshot, null, latest).day : null;
}
/** Reporting boundaries always use the owner's historical timezone/cutoff configuration. */
export function businessDashboardPeriods(
  snapshot: BusinessHoursSnapshot,
  selected: string | null,
  span: DashboardSpan,
) {
  const anchor = dashboardPeriod(snapshot, selected).day;
  const date = Temporal.PlainDate.from(anchor);
  const from =
    span === "month"
      ? date.with({ day: 1 })
      : span === "week"
        ? date.subtract({ days: date.dayOfWeek - 1 })
        : date;
  const until =
    span === "month" ? from.add({ months: 1 }) : from.add({ days: span === "week" ? 7 : 1 });
  const previousFrom = span === "month" ? from.subtract({ months: 1 }) : from.subtract({ days: 7 });
  const previousUntil = span === "day" ? previousFrom.add({ days: 1 }) : from;
  const window = (first: string, end: string): DashboardPeriod => {
    const a = dashboardPeriod(snapshot, first),
      b = dashboardPeriod(snapshot, shiftDay(end, -1));
    return { ...a, end: b.end, endTimezone: b.endTimezone };
  };
  return {
    anchor,
    from: from.toString(),
    to: until.subtract({ days: 1 }).toString(),
    current: window(from.toString(), until.toString()),
    previous: window(previousFrom.toString(), previousUntil.toString()),
    demand: window(
      shiftDay(dashboardPeriod(snapshot).day, -29),
      shiftDay(dashboardPeriod(snapshot).day, 1),
    ),
  };
}
export function changePercent(current: number, previous: number): number | null {
  return previous === 0
    ? current === 0
      ? 0
      : null
    : ((current - previous) / Math.abs(previous)) * 100;
}
export function dashboardProducts(sales: DailySale[], products: WsProduct[]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const rows = new Map<
    string,
    {
      id: string;
      name: string;
      units: number;
      revenue: number;
      cost: number;
      costKnown: boolean;
      stock: number | null;
      rx: boolean | null;
    }
  >();
  for (const sale of sales) {
    for (const item of sale.items) {
      const product = byId.get(item.productId);
      const row = rows.get(item.productId) ?? {
        id: item.productId,
        name: item.name || product?.name || "Unlisted product",
        units: 0,
        revenue: 0,
        cost: 0,
        costKnown: true,
        stock: product?.stock ?? null,
        rx: product?.is_prescription_required ?? null,
      };
      row.units += item.quantity;
      row.revenue += item.netAmount ?? item.amount;
      if (item.quantity > 0 && item.cost == null) row.costKnown = false;
      else row.cost += item.cost ?? 0;
      rows.set(item.productId, row);
    }
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      profit: row.costKnown ? row.revenue - row.cost : null,
      margin:
        row.costKnown && row.revenue > 0 ? ((row.revenue - row.cost) / row.revenue) * 100 : null,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function dashboardProfit(sales: DailySale[]) {
  const rows = dashboardProducts(sales, []);
  const revenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const cost = rows.reduce((sum, row) => sum + row.cost, 0);
  const complete = rows.every((row) => row.costKnown) && sales.every((s) => s.items.length > 0);
  return {
    revenue,
    cost,
    complete,
    profit: complete ? revenue - cost : null,
    margin: complete && revenue > 0 ? ((revenue - cost) / revenue) * 100 : null,
  };
}
/** Current usable stock, observed 30-day demand, 10-day target + minimum safety stock. */
export function dashboardReorders(
  products: WsProduct[],
  demand: DailySale[],
  onOrder: Record<string, number> = {},
) {
  const units = new Map<string, number>();
  for (const sale of demand)
    for (const item of sale.items)
      units.set(item.productId, (units.get(item.productId) ?? 0) + item.quantity);
  return products
    .filter((p) => p.is_active)
    .map((p) => {
      const daily = (units.get(p.id) ?? 0) / 30;
      const ordered = onOrder[p.id] ?? 0;
      const cover = daily > 0 ? p.stock / daily : null;
      const quantity = Math.max(0, Math.ceil(daily * 10 + p.min_stock_level - p.stock - ordered));
      return { ...p, daily, cover, quantity, ordered };
    })
    .filter((p) => p.stock <= p.min_stock_level || (p.cover !== null && p.cover < 10))
    .sort(
      (a, b) =>
        Number(a.stock > 0) - Number(b.stock > 0) ||
        b.daily - a.daily ||
        a.name.localeCompare(b.name),
    );
}
export function expiryWindows(batches: WsBatch[]) {
  return [
    { label: "Expired", min: -Infinity, max: -1 },
    { label: "≤ 30 days", min: 0, max: 30 },
    { label: "31–60 days", min: 31, max: 60 },
    { label: "61–90 days", min: 61, max: 90 },
  ].map((w) => {
    const rows = batches.filter(
      (b) => b.quantity > 0 && b.days_to_expiry >= w.min && b.days_to_expiry <= w.max,
    );
    return {
      ...w,
      batches: rows.length,
      value: rows.reduce((sum, b) => sum + b.quantity * b.cost_per_unit, 0),
    };
  });
}
