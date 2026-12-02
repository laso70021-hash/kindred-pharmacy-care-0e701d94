import { Temporal } from "@js-temporal/polyfill";
import {
  allocateReportCents,
  reportAmount,
  reportMoney,
  type IntelligenceSource,
} from "./sales-intelligence";

export type SalesPeriod = "daily" | "weekly" | "monthly" | "annual";
export interface ProductSalesRow {
  id: string;
  name: string;
  units: number;
  sales: number;
  cost: number | null;
  profit: number | null;
}
export interface ProductSalesData {
  rows: ProductSalesRow[];
  canViewProfit: boolean;
  canExport: boolean;
  timezone: string;
  asOf: string;
  partialRefundsRecorded: boolean;
  shifts: { id: string; label: string }[];
}

export function productSalesPeriod(date: string, period: SalesPeriod) {
  const day = Temporal.PlainDate.from(date);
  const start =
    period === "weekly"
      ? day.subtract({ days: day.dayOfWeek - 1 })
      : period === "annual"
        ? day.with({ month: 1, day: 1 })
        : period === "monthly"
          ? day.with({ day: 1 })
          : day;
  const end =
    period === "weekly"
      ? start.add({ days: 6 })
      : period === "annual"
        ? start.add({ years: 1 }).subtract({ days: 1 })
        : period === "monthly"
          ? start.add({ months: 1 }).subtract({ days: 1 })
          : start;
  return { starts_on: start.toString(), ends_on: end.toString() };
}

/** Same invoice allocation as the existing report engine; never use today's product cost. */
export function calculateProductSales(
  source: IntelligenceSource,
  shiftId?: string | null,
): ProductSalesData {
  const products = new Map<
    string,
    { name: string; units: number; sales: bigint; cost: bigint; known: boolean }
  >();
  const seen = new Set<string>();
  for (const sale of source.sales) {
    if (
      seen.has(sale.id) ||
      !["paid", "completed"].includes(sale.status) ||
      (shiftId && sale.shift_id !== shiftId)
    )
      continue;
    seen.add(sale.id);
    if (!sale.items.length) continue;
    const net = reportMoney(sale.total - sale.tax);
    if (net < 0n) throw new Error("Recorded sale has an invalid net amount");
    const weights = sale.items.map((item) => {
      const value = reportMoney(item.total);
      if (value < 0n) throw new Error("Recorded sale has an invalid line amount");
      return value;
    });
    if (net > 0n && weights.every((value) => value === 0n))
      throw new Error("Recorded sale cannot be allocated to products");
    const allocated = allocateReportCents(net, weights);
    sale.items.forEach((item, index) => {
      const units = item.quantity - (item.refunded_quantity ?? 0);
      if (!Number.isFinite(units) || units < 0)
        throw new Error("Recorded sale has an invalid product quantity");
      const id = item.product_id ?? `historical:${item.name}`;
      const row = products.get(id) ?? {
        name: item.name,
        units: 0,
        sales: 0n,
        cost: 0n,
        known: source.scope.profit,
      };
      row.units += units;
      row.sales += (allocated[index] ?? 0n) - reportMoney(item.refund_net ?? 0);
      if (units > 0) {
        if (
          source.scope.profit &&
          item.unit_cost !== null &&
          Number.isFinite(item.unit_cost) &&
          item.unit_cost >= 0
        )
          row.cost += reportMoney(item.unit_cost * units);
        else row.known = false;
      }
      products.set(id, row);
    });
  }
  return {
    rows: [...products]
      .map(([id, row]) => ({
        id,
        name: row.name,
        units: row.units,
        sales: reportAmount(row.sales),
        cost: row.known ? reportAmount(row.cost) : null,
        profit: row.known ? reportAmount(row.sales - row.cost) : null,
      }))
      .sort(
        (a, b) => b.sales - a.sales || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      ),
    canViewProfit: source.scope.profit,
    canExport: false,
    timezone: source.timezone,
    asOf: source.as_of,
    partialRefundsRecorded: source.coverage["partial_refunds_recorded"] === true,
    shifts: source.shifts.map((shift) => ({
      id: shift.id,
      label: `${shift.employee_name} · ${shift.shift_number ?? new Intl.DateTimeFormat("en-GB", { timeZone: shift.timezone ?? source.timezone, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(shift.started_at))}`,
    })),
  };
}

export function productSalesTotals(rows: ProductSalesRow[]) {
  const known = rows.every((row) => row.cost !== null);
  const sales = rows.reduce((sum, row) => sum + reportMoney(row.sales), 0n);
  const cost = rows.reduce((sum, row) => sum + reportMoney(row.cost ?? 0), 0n);
  return {
    units: rows.reduce((sum, row) => sum + row.units, 0),
    sales: reportAmount(sales),
    cost: known ? reportAmount(cost) : null,
    profit: known ? reportAmount(sales - cost) : null,
  };
}

export function productSalesCsv(rows: ProductSalesRow[], canViewProfit: boolean) {
  const cell = (value: string | number) => {
    const text =
      typeof value === "string" && /^[=+@\-\t\r\n]/.test(value) ? `'${value}` : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  };
  const missing = canViewProfit ? "Cost unavailable" : "Restricted";
  const totals = productSalesTotals(rows);
  const lines: (string | number)[][] = [
    ["Product", "Units sold", "Sales (TZS)", "Cost (TZS)", "Gross profit (TZS)"],
    ...rows.map((row) => [
      row.name,
      row.units,
      row.sales,
      canViewProfit ? (row.cost ?? missing) : missing,
      canViewProfit ? (row.profit ?? missing) : missing,
    ]),
    [
      "Totals",
      totals.units,
      totals.sales,
      canViewProfit ? (totals.cost ?? missing) : missing,
      canViewProfit ? (totals.profit ?? missing) : missing,
    ],
  ];
  return "\uFEFF" + lines.map((line) => line.map(cell).join(",")).join("\r\n");
}
