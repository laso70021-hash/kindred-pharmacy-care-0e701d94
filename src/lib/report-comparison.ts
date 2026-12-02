import { Temporal } from "@js-temporal/polyfill";
import type { IntelligenceSource } from "./sales-intelligence";
import { financialDashboard, type FinancialSelection } from "./financial-dashboard";
import { productSalesPeriod, type SalesPeriod, type ProductSalesRow } from "./product-sales";
import { reportAmount, reportMoney } from "./sales-intelligence";

export interface InteractiveReportFilters extends FinancialSelection {
  date: string;
  period: SalesPeriod;
  search?: string;
  top?: 5 | 10 | 20 | null;
  shiftId?: string | null;
}
export function previousSalesPeriod(date: string, period: SalesPeriod) {
  const current = productSalesPeriod(date, period);
  const start = Temporal.PlainDate.from(current.starts_on);
  const previous = start.subtract(
    period === "daily"
      ? { days: 1 }
      : period === "weekly"
        ? { weeks: 1 }
        : period === "monthly"
          ? { months: 1 }
          : { years: 1 },
  );
  return productSalesPeriod(previous.toString(), period);
}
export function reportGrowth(current: number | null, previous: number | null) {
  const delta =
    current === null || previous === null
      ? null
      : reportAmount(reportMoney(current) - reportMoney(previous));
  return {
    current,
    previous,
    delta,
    percent:
      delta === null || previous === null
        ? null
        : previous === 0
          ? current === 0
            ? 0
            : null
          : Math.round((delta / Math.abs(previous)) * 10000) / 100,
    direction:
      delta === null
        ? ("unavailable" as const)
        : delta > 0
          ? ("up" as const)
          : delta < 0
            ? ("down" as const)
            : ("flat" as const),
  };
}
function employeeOptions(current: IntelligenceSource, previous: IntelligenceSource) {
  const names = new Map<string, string>();
  for (const source of [current, previous]) {
    for (const row of source.staff) if (!names.has(row.id)) names.set(row.id, row.name);
    for (const row of source.shifts)
      if (!names.has(row.user_id)) names.set(row.user_id, row.employee_name);
    for (const row of source.sales)
      if (row.employee_id && !names.has(row.employee_id))
        names.set(row.employee_id, row.employee_name);
  }
  const counts = (source: IntelligenceSource, id: string) =>
    new Set([
      ...source.shifts.filter((row) => row.user_id === id).map((row) => row.id),
      ...source.sales
        .filter(
          (row) =>
            row.employee_id === id && row.shift_id && ["paid", "completed"].includes(row.status),
        )
        .map((row) => row.shift_id!),
    ]).size;
  return [...names]
    .map(([id, name]) => ({
      id,
      name,
      shifts: counts(current, id),
      previousShifts: counts(previous, id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
function periodBuckets(date: string, period: SalesPeriod) {
  const range = productSalesPeriod(date, period),
    start = Temporal.PlainDate.from(range.starts_on),
    end = Temporal.PlainDate.from(range.ends_on);
  if (period === "daily")
    return Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0") + ":00");
  if (period === "annual")
    return Array.from({ length: 12 }, (_, i) =>
      start
        .with({ month: i + 1 })
        .toString()
        .slice(0, 7),
    );
  return Array.from({ length: period === "weekly" ? 7 : start.daysInMonth }, (_, i) =>
    start.add({ days: i }).toString(),
  ).filter((day) => day <= end.toString());
}
function pairedBucket(bucket: string | null | undefined, date: string, period: SalesPeriod) {
  if (!bucket) return undefined;
  const current = periodBuckets(date, period),
    prior = previousSalesPeriod(date, period);
  return periodBuckets(prior.starts_on, period)[current.indexOf(bucket)] ?? "no-corresponding-date";
}
function branchMix(data: ReturnType<typeof financialDashboard>) {
  const mix = new Map<string, { id: string; name: string; sales: bigint }>();
  for (const row of data.transactions) {
    const id = row.branchId ?? "unassigned",
      current = mix.get(id) ?? { id, name: row.branch, sales: 0n };
    current.sales += reportMoney(row.sales);
    mix.set(id, current);
  }
  const positive = [...mix.values()].reduce(
    (sum, row) => sum + (row.sales > 0n ? row.sales : 0n),
    0n,
  );
  return [...mix.values()]
    .map((row) => ({
      id: row.id,
      name: row.name,
      value: reportAmount(row.sales),
      percent:
        positive > 0n && row.sales >= 0n ? (Number(row.sales) * 100) / Number(positive) : null,
    }))
    .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
}

/** Both periods use the same selected identities and invoice allocations. No synthetic prior costs. */
export function comparativeReport(
  currentSource: IntelligenceSource,
  previousSource: IntelligenceSource,
  filters: InteractiveReportFilters,
) {
  const currentRange = productSalesPeriod(filters.date, filters.period),
    previousRange = previousSalesPeriod(filters.date, filters.period);
  const search = filters.search?.trim().toLowerCase() ?? "";
  let searchIds: string[] | undefined;
  if (search)
    searchIds = [
      ...new Set(
        [currentSource, previousSource].flatMap((source) =>
          source.sales.flatMap((sale) =>
            sale.items
              .filter((item) => item.name.toLowerCase().includes(search))
              .map((item) => item.product_id ?? `historical:${item.name}`),
          ),
        ),
      ),
    ];
  const pair = (selection: FinancialSelection) => {
    let ids = searchIds;
    if (selection.productIds)
      ids = ids ? ids.filter((id) => selection.productIds!.includes(id)) : selection.productIds;
    let selected = { ...selection, productIds: ids };
    if (filters.top != null) {
      const ranked = financialDashboard(
        currentSource,
        filters.period,
        filters.shiftId,
        "",
        filters.top,
        selected,
      );
      selected = { ...selected, productIds: ranked.rows.map((row) => row.id) };
    }
    const current = financialDashboard(
      currentSource,
      filters.period,
      filters.shiftId,
      "",
      null,
      selected,
    );
    const previousBucket = pairedBucket(selection.bucket, filters.date, filters.period);
    const previous = financialDashboard(previousSource, filters.period, filters.shiftId, "", null, {
      ...selected,
      bucket: previousBucket,
    });
    return { current, previous, available: previousBucket !== "no-corresponding-date" };
  };
  const selection: FinancialSelection = {
    employeeId: filters.employeeId,
    branchId: filters.branchId,
    productIds: filters.productIds,
    bucket: filters.bucket,
  };
  const selected = pair(selection);
  const names = new Map(
    [...selected.current.rows, ...selected.previous.rows].map((row) => [row.id, row.name]),
  );
  const currentById = new Map(selected.current.rows.map((row) => [row.id, row])),
    previousById = new Map(selected.previous.rows.map((row) => [row.id, row]));
  const rows: ProductSalesRow[] = [...names]
    .map(
      ([id, name]) =>
        currentById.get(id) ?? {
          id,
          name,
          units: 0,
          sales: 0,
          cost: currentSource.scope.profit ? 0 : null,
          profit: currentSource.scope.profit ? 0 : null,
        },
    )
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const products = rows.map((row) => ({
    id: row.id,
    previousSales: selected.available ? (previousById.get(row.id)?.sales ?? 0) : null,
    previousUnits: selected.available ? (previousById.get(row.id)?.units ?? 0) : null,
    sales: reportGrowth(
      row.sales,
      selected.available ? (previousById.get(row.id)?.sales ?? 0) : null,
    ),
    units: reportGrowth(
      row.units,
      selected.available ? (previousById.get(row.id)?.units ?? 0) : null,
    ),
  }));
  const trendPair = pair({ ...selection, bucket: undefined });
  const currentBuckets = periodBuckets(filters.date, filters.period),
    priorBuckets = periodBuckets(previousRange.starts_on, filters.period);
  const currentSeries = new Map(trendPair.current.series.map((row) => [row.date, row.sales])),
    priorSeries = new Map(trendPair.previous.series.map((row) => [row.date, row.sales]));
  const now = Temporal.Instant.from(currentSource.as_of).toZonedDateTimeISO(currentSource.timezone);
  const series = currentBuckets.map((bucket, index) => {
    const bucketDay =
      filters.period === "daily"
        ? currentRange.starts_on
        : filters.period === "annual"
          ? bucket + "-01"
          : bucket;
    const future =
      bucketDay > now.toPlainDate().toString() ||
      (filters.period === "daily" &&
        bucketDay === now.toPlainDate().toString() &&
        index > now.hour);
    return {
      bucket,
      label:
        filters.period === "daily"
          ? bucket
          : filters.period === "annual"
            ? bucket.slice(5)
            : bucket.slice(5),
      sales: future ? null : (currentSeries.get(bucket) ?? 0),
      previousSales:
        priorBuckets[index] === undefined ? null : (priorSeries.get(priorBuckets[index]!) ?? 0),
    };
  });
  const productPair = pair({ ...selection, productIds: undefined });
  const branches = branchMix(pair({ ...selection, branchId: undefined }).current);
  const growth = {
    sales: reportGrowth(
      selected.current.totals.sales,
      selected.available ? selected.previous.totals.sales : null,
    ),
    transactions: reportGrowth(
      selected.current.transactions.length,
      selected.available ? selected.previous.transactions.length : null,
    ),
    cost: reportGrowth(
      selected.current.totals.cost,
      selected.available ? selected.previous.totals.cost : null,
    ),
    profit: reportGrowth(
      selected.current.totals.profit,
      selected.available ? selected.previous.totals.profit : null,
    ),
  };
  return {
    current: { ...selected.current, rows },
    insights: {
      currentRange,
      previousRange,
      previousTotals: selected.available ? selected.previous.totals : null,
      previousTransactions: selected.available ? selected.previous.transactions.length : null,
      growth,
      products,
      employees: employeeOptions(currentSource, previousSource),
      facets: { branches, products: productPair.current.rows, series },
      partialCurrent: currentRange.ends_on >= now.toPlainDate().toString(),
      comparable: selected.available,
      asOf: currentSource.as_of,
      topCohort: filters.top ?? null,
    },
  };
}
export type ReportInsights = ReturnType<typeof comparativeReport>["insights"];
