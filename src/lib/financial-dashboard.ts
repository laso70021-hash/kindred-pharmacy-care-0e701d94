import type { IntelligenceSource } from "./sales-intelligence";
import { reportMoney, reportAmount } from "./sales-intelligence";
import { calculateProductSales, productSalesTotals, type SalesPeriod } from "./product-sales";

export interface FinancialTransaction {
  id: string;
  at: string;
  employee: string;
  branch: string;
  shiftId: string | null;
  branchId: string | null;
  employeeId: string | null;
  units: number;
  sales: number;
  cost: number | null;
  profit: number | null;
}

export interface FinancialSelection {
  employeeId?: string | null | undefined;
  branchId?: string | null | undefined;
  productIds?: string[] | undefined;
  bucket?: string | null | undefined;
}
export function financialBucketKey(localAt: string, period: SalesPeriod) {
  return period === "daily"
    ? localAt.slice(11, 13) + ":00"
    : period === "annual"
      ? localAt.slice(0, 7)
      : localAt.slice(0, 10);
}

/** Aggregate authorized facts before pagination. No current product prices or costs. */
export function financialDashboard(
  source: IntelligenceSource,
  period: SalesPeriod,
  shiftId?: string | null,
  search = "",
  top: 5 | 10 | 20 | null = null,
  selection: FinancialSelection = {},
) {
  source = {
    ...source,
    sales: source.sales.filter(
      (sale) =>
        (!selection.employeeId || sale.employee_id === selection.employeeId) &&
        (!selection.branchId || (sale.branch_id ?? "unassigned") === selection.branchId) &&
        (!selection.bucket || financialBucketKey(sale.local_at, period) === selection.bucket),
    ),
  };
  const query = search.trim().toLowerCase();
  const productData = calculateProductSales(source, shiftId);
  const matching = productData.rows.filter(
    (row) =>
      row.name.toLowerCase().includes(query) &&
      (selection.productIds === undefined || selection.productIds.includes(row.id)),
  );
  const rows = top === null ? matching : matching.slice(0, top);
  const selectedProducts = new Set(rows.map((row) => row.id));
  const transactions: FinancialTransaction[] = [];
  const missingLines = new Set(
    source.sales.filter((sale) => !sale.items.length).map((sale) => sale.id),
  );
  const seen = new Set<string>();
  for (const sale of source.sales) {
    if (
      seen.has(sale.id) ||
      !["paid", "completed"].includes(sale.status) ||
      (shiftId && sale.shift_id !== shiftId)
    )
      continue;
    seen.add(sale.id);
    const products = calculateProductSales({ ...source, sales: [sale], shifts: [] }).rows.filter(
      (row) => selectedProducts.has(row.id),
    );
    if ((query || top !== null || selection.productIds !== undefined) && !products.length) continue;
    const totals = productSalesTotals(products);
    const sales = sale.items.length
      ? totals.sales
      : reportAmount(reportMoney(sale.total) - reportMoney(sale.tax));
    const cost = source.scope.profit && sale.items.length ? totals.cost : null;
    transactions.push({
      id: sale.id,
      at: sale.local_at,
      employee: sale.employee_name,
      branch: sale.branch_name,
      shiftId: sale.shift_id,
      branchId: sale.branch_id,
      employeeId: sale.employee_id,
      units: totals.units,
      sales,
      cost,
      profit: cost === null ? null : reportAmount(reportMoney(sales) - reportMoney(cost)),
    });
  }
  const totals = productSalesTotals(transactions.map((row) => ({ ...row, name: row.id })));
  const series = new Map<
    string,
    { date: string; sales: number; cost: number | null; profit: number | null }
  >();
  for (const transaction of transactions) {
    const date =
      period === "daily"
        ? transaction.at.slice(11, 13) + ":00"
        : period === "annual"
          ? transaction.at.slice(0, 7)
          : transaction.at.slice(0, 10);
    const previous = series.get(date);
    const cost =
      transaction.cost === null || previous?.cost === null
        ? null
        : reportAmount(reportMoney(previous?.cost ?? 0) + reportMoney(transaction.cost));
    const sales = reportAmount(reportMoney(previous?.sales ?? 0) + reportMoney(transaction.sales));
    series.set(date, {
      date,
      sales,
      cost,
      profit: cost === null ? null : reportAmount(reportMoney(sales) - reportMoney(cost)),
    });
  }
  // Expenses have no reliable branch/shift/product attribution in the current schema.
  const expenses =
    top === null &&
    !selection.employeeId &&
    !selection.branchId &&
    !selection.bucket &&
    selection.productIds === undefined &&
    source.scope.organization &&
    source.scope.profit &&
    !shiftId &&
    !query &&
    source.expenses !== null
      ? reportAmount(source.expenses.reduce((sum, row) => sum + reportMoney(row.amount), 0n))
      : null;
  return {
    ...productData,
    rows,
    transactions,
    totals,
    series: [...series.values()].sort((a, b) => a.date.localeCompare(b.date)),
    expenses,
    netProfit:
      totals.profit === null || expenses === null
        ? null
        : reportAmount(reportMoney(totals.profit) - reportMoney(expenses)),
    missingProductLines: transactions.some((row) => missingLines.has(row.id)),
  };
}

export type FinancialDashboardData = ReturnType<typeof financialDashboard> & {
  canExport: boolean;
  insights?: import("./report-comparison").ReportInsights | undefined;
};

export const REPORT_VIEWS = [
  {
    id: "overview",
    name: "Main Report Dashboard",
    detail: "Sales, payments, products and operating results.",
    style: "gold",
  },
  {
    id: "analysis",
    name: "Sales Analysis",
    detail: "Product and branch analysis with a filter panel.",
    style: "midnight",
  },
  {
    id: "explorer",
    name: "Sales Explorer",
    detail: "Search products and filter the complete reporting period.",
    style: "light",
  },
  {
    id: "performance",
    name: "Sales Performance",
    detail: "Product ranking, sales distribution and transactions.",
    style: "light",
  },
  {
    id: "trend",
    name: "Sales Trend",
    detail: "Plain line trend with no point markers.",
    style: "midnight",
  },
  {
    id: "summary",
    name: "Sales Summary",
    detail: "Sales mix, totals and transaction details.",
    style: "green",
  },
  {
    id: "profit-loss",
    name: "Profit & Loss",
    detail: "Daily, weekly, monthly and annual gross profit; operating expenses where available.",
    style: "light",
  },
  {
    id: "transactions",
    name: "Transactions",
    detail: "Confirmed transactions with totals and CSV export.",
    style: "light",
  },
  {
    id: "product-profit",
    name: "Profit per Product",
    detail: "Search a product and inspect its recorded historical costs.",
    style: "light",
  },
] as const;
