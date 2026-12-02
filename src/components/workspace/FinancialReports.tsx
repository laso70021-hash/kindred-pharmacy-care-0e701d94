import { SMOOTH_CHART_LINE } from "@/lib/chart-style";
import { useEffect, useState, useDeferredValue } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
} from "recharts";
import { ProductSalesService } from "@/lib/pharmacy-service";
import { REPORT_VIEWS, type FinancialDashboardData } from "@/lib/financial-dashboard";
import { productSalesCsv, productSalesPeriod, type SalesPeriod } from "@/lib/product-sales";
import { localDateAt } from "@/lib/shift-schedule";
import type { Workspace } from "@/lib/pharmacy-types";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { WorkspaceHeaderActions } from "./WorkspaceHeaderActions";
import "./financial-reports.css";
import type { ReportInsights } from "@/lib/report-comparison";

export function SalesReportShortcuts({ ws }: { ws: Workspace }) {
  return (
    <details className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <summary className="cursor-pointer font-semibold text-blue-600">
        Explore Sales reports
      </summary>
      <nav aria-label="Sales report shortcuts" className="mt-3 flex flex-wrap gap-2">
        {REPORT_VIEWS.map((view) => (
          <a
            key={view.id}
            href={`/pharmacy?id=${encodeURIComponent(ws.id)}#sales-reports/${view.id}`}
            className="rounded-lg border border-slate-200 px-3 py-2 hover:bg-blue-50"
          >
            {view.name}
          </a>
        ))}
      </nav>
    </details>
  );
}

const money = (value: number | null | undefined) =>
  value == null
    ? "Cost unavailable"
    : `TZS ${new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(value)}`;
const number = (value: number) =>
  new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(value);
const csvCell = (value: string | number) =>
  `"${String(typeof value === "string" && /^[=+@\-\t\r\n]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
function transactionCsv(data: FinancialDashboardData) {
  const rows: (string | number)[][] = [
    [
      "Transaction",
      "Local date",
      "Employee",
      "Branch",
      "Units",
      "Sales (TZS)",
      "Cost (TZS)",
      "Gross profit (TZS)",
    ],
    ...data.transactions.map((row) => [
      row.id,
      row.at,
      row.employee,
      row.branch,
      row.units,
      row.sales,
      data.canViewProfit ? (row.cost ?? "Cost unavailable") : "Restricted",
      data.canViewProfit ? (row.profit ?? "Cost unavailable") : "Restricted",
    ]),
    [
      "Totals",
      "",
      "",
      "",
      data.totals.units,
      data.totals.sales,
      data.canViewProfit ? (data.totals.cost ?? "Incomplete") : "Restricted",
      data.canViewProfit ? (data.totals.profit ?? "Incomplete") : "Restricted",
    ],
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
function Growth({ value }: { value: ReportInsights["growth"]["sales"] | undefined }) {
  if (!value) return null;
  const label =
    value.direction === "unavailable"
      ? "Comparison unavailable"
      : value.previous === 0 && value.current !== 0
        ? "New · previous 0"
        : `${value.percent ?? 0}%`;
  return (
    <span
      className={`fr-growth fr-growth-${value.direction}`}
      title={
        value.delta === null
          ? "Previous value unavailable"
          : `Change: ${number(value.delta)}; previous: ${number(value.previous ?? 0)}`
      }
    >
      <span aria-hidden="true">
        {value.direction === "up" ? "▲" : value.direction === "down" ? "▼" : "—"}
      </span>{" "}
      {label}
    </span>
  );
}
function comparisonCsv(data: FinancialDashboardData) {
  if (!data.insights) return productSalesCsv(data.rows, data.canViewProfit);
  const insights = data.insights;
  return (
    "\uFEFF" +
    [
      ["Current period", insights.currentRange.starts_on, insights.currentRange.ends_on],
      ["Previous period", insights.previousRange.starts_on, insights.previousRange.ends_on],
      [
        "Product",
        "Units",
        "Sales (TZS)",
        "Previous sales (TZS)",
        "Change (TZS)",
        "Growth (%)",
        "Cost (TZS)",
        "Gross profit (TZS)",
      ],
      ...data.rows.map((row) => {
        const change = insights.products.find((item) => item.id === row.id);
        return [
          row.name,
          row.units,
          row.sales,
          change?.previousSales ?? "Unavailable",
          change?.sales.delta ?? "Unavailable",
          change?.sales.percent ?? (change?.sales.previous === 0 ? "New" : "Unavailable"),
          data.canViewProfit ? (row.cost ?? "Unavailable") : "Restricted",
          data.canViewProfit ? (row.profit ?? "Incomplete") : "Restricted",
        ];
      }),
      [
        "Totals",
        data.totals.units,
        data.totals.sales,
        insights.previousTotals?.sales ?? "Unavailable",
        insights.growth.sales.delta ?? "Unavailable",
        insights.growth.sales.percent ?? "Unavailable",
        data.canViewProfit ? (data.totals.cost ?? "Incomplete") : "Restricted",
        data.canViewProfit ? (data.totals.profit ?? "Incomplete") : "Restricted",
      ],
    ]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n")
  );
}
const viewFromHash = () =>
  typeof window === "undefined" ? "" : (window.location.hash.split("/")[1] ?? "");

export function FinancialReports({ ws }: { ws: Workspace }) {
  const [viewId, setViewId] = useState(viewFromHash);
  const [date, setDate] = useState(() =>
    localDateAt(new Date().toISOString(), "Africa/Dar_es_Salaam"),
  );
  const [period, setPeriod] = useState<SalesPeriod>("daily");
  const [employee, setEmployee] = useState("");
  const [products, setProducts] = useState<string[]>([]);
  const [chartBranch, setChartBranch] = useState<string | null>(null);
  const [bucket, setBucket] = useState<string | null>(null);
  const clearSelections = () => {
    setProducts([]);
    setChartBranch(null);
    setBucket(null);
  };
  const toggleProduct = (id: string) =>
    setProducts((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  const [search, setSearch] = useState("");
  const [top, setTop] = useState<5 | 10 | 20 | null>(null);
  const querySearch = useDeferredValue(search);
  const [limit, setLimit] = useState(8);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const scope = useInventoryScope(ws, false, false);
  const selected = REPORT_VIEWS.find((view) => view.id === viewId);
  const params = {
    pharmacyId: ws.id,
    branchId: scope.branch || null,
    date,
    period,
    shiftId: null,
    compare: true,
    employeeId: employee || null,
    selectedProductIds: products,
    selectedBranchId: chartBranch,
    selectedBucket: bucket,
    search: querySearch,
    top,
  };
  const query = useQuery({
    queryKey: scope.key("financial-report", JSON.stringify(params)),
    queryFn: () => ProductSalesService.load(params),
    enabled: scope.ready && Boolean(selected),
    refetchInterval: 60000,
  });
  const data = query.data;
  useEffect(() => {
    const changed = () => setViewId(viewFromHash());
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(
    () => setLimit(8),
    [date, period, employee, querySearch, scope.branch, viewId, top, products, chartBranch, bucket],
  );
  const exportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const current = await ProductSalesService.load({ ...params, export: true });
      const csv = viewId === "transactions" ? transactionCsv(current) : comparisonCsv(current);
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${viewId}-${date}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };
  if (!selected)
    return (
      <section className="space-y-4" aria-label="Reports Overview">
        <h1 className="text-2xl font-bold">Reports Overview</h1>
        <p className="text-sm text-slate-500">
          Choose a report to explore sales, transactions and profit from your authorized records.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {REPORT_VIEWS.map((view) => (
            <a
              key={view.id}
              href={`/pharmacy?id=${encodeURIComponent(ws.id)}#sales-reports/${view.id}`}
              className="rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-500"
            >
              <h2 className="font-bold">{view.name}</h2>
              <p className="mt-2 text-sm text-slate-500">{view.detail}</p>
            </a>
          ))}
        </div>
      </section>
    );
  const transactions = viewId === "transactions";
  const finance = (value: number | null | undefined) =>
    !data
      ? "—"
      : !data.canViewProfit
        ? "Restricted"
        : value === null
          ? "Cost unavailable"
          : money(value);
  const mix = new Map<string, number>();
  for (const row of data?.transactions ?? [])
    mix.set(row.branch, (mix.get(row.branch) ?? 0) + row.sales);
  const insights = data?.insights;
  const distribution =
    insights?.facets.branches ??
    [...mix].map(([name, value]) => ({
      id: name,
      name,
      value,
      percent: (value * 100) / [...mix.values()].reduce((a, b) => a + b, 0),
    }));
  const trend = insights?.facets.series;
  const selectedTime = trend?.find((point) => point.bucket === bucket);
  const ranking = insights?.facets.products ?? data?.rows ?? [];
  const range = productSalesPeriod(date, period);
  return (
    <section
      className={`fr fr-${selected.style}`}
      aria-label={selected.name}
      aria-busy={query.isFetching}
    >
      <WorkspaceHeaderActions>
        <button
          className="sales-control"
          disabled={!data?.canExport || query.isFetching || exporting}
          onClick={() => void exportCsv()}
        >
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </WorkspaceHeaderActions>
      <div className="fr-heading">
        <div>
          <a href={`/pharmacy?id=${encodeURIComponent(ws.id)}#sales-reports`} className="fr-back">
            ← Reports Overview
          </a>
          <h1>{selected.name}</h1>
          <p>
            {ws.name} · {range.starts_on} – {range.ends_on} ·{" "}
            {data?.timezone ?? "Africa/Dar_es_Salaam"}
          </p>
        </div>
        <div className="fr-tools">
          <button onClick={() => setFiltersOpen((value) => !value)} aria-expanded={filtersOpen}>
            Filters
          </button>
          <button onClick={() => window.print()}>Print report</button>
        </div>
      </div>
      <div className="fr-periods" role="group" aria-label="Report period">
        {(["daily", "weekly", "monthly", "annual"] as const).map((value) => (
          <button
            key={value}
            onClick={() => {
              setPeriod(value);
              clearSelections();
            }}
            aria-pressed={period === value}
          >
            {value === "annual" ? "Annual" : value[0]?.toUpperCase() + value.slice(1)}
          </button>
        ))}
      </div>
      <div className="fr-filters">
        <label>
          Reporting date
          <input
            aria-label="Report date"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value || date);
              clearSelections();
            }}
          />
        </label>
        <InventoryBranchSelect
          branches={scope.branches}
          value={scope.branch}
          allowAll={scope.allowAll}
          onChange={(value) => {
            scope.setBranch(value);
            setEmployee("");
            clearSelections();
          }}
        />
        <label>
          Employee · shifts
          <select
            aria-label="Report employee"
            value={employee}
            onChange={(e) => {
              setEmployee(e.target.value);
              clearSelections();
            }}
          >
            <option value="">All employees · all shifts</option>
            {insights?.employees.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {insights.employees.filter((other) => other.name === item.name).length > 1
                  ? ` · ${item.id.slice(-6)}`
                  : ""}{" "}
                · {item.shifts} shift{item.shifts === 1 ? "" : "s"} ({item.previousShifts} previous)
              </option>
            ))}
          </select>
        </label>
        <label>
          Product
          <input
            aria-label="Report product search"
            placeholder="Search products"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              clearSelections();
            }}
          />
        </label>
        <label>
          Top products
          <select
            aria-label="Top products"
            value={top ?? "all"}
            onChange={(e) => {
              setTop(e.target.value === "all" ? null : (Number(e.target.value) as 5 | 10 | 20));
              clearSelections();
            }}
          >
            <option value="5">Top 5</option>
            <option value="10">Top 10</option>
            <option value="20">Top 20</option>
            <option value="all">All</option>
          </select>
        </label>
      </div>
      {filtersOpen && (
        <aside aria-label="Report filters" className="fr-panel fr-filter-panel">
          <p>
            Filters apply to the complete result set, including totals and CSV. Shift and product
            filters do not allocate business-wide expenses.
          </p>
          <button
            onClick={() => {
              setSearch("");
              setEmployee("");
              clearSelections();
              setTop(null);
            }}
          >
            Clear product, employee and Top filters
          </button>
          <button onClick={() => setFiltersOpen(false)}>Apply filters</button>
        </aside>
      )}
      {(query.error || error) && (
        <p role="alert">{query.error instanceof Error ? query.error.message : error}</p>
      )}
      {query.isPending && <p role="status">Loading authorized report…</p>}
      {insights && (
        <p className="fr-comparison-note">
          Comparing {insights.currentRange.starts_on} – {insights.currentRange.ends_on}
          {insights.partialCurrent ? " (to date)" : ""} with {insights.previousRange.starts_on} –{" "}
          {insights.previousRange.ends_on} (previous full calendar period). As of{" "}
          {new Date(insights.asOf).toLocaleString("en-GB", { timeZone: data?.timezone })}. No
          extrapolated sales.
        </p>
      )}
      {(products.length > 0 || chartBranch || bucket) && (
        <div className="fr-selections" role="group" aria-label="Chart selections">
          {products.map((id) => (
            <button key={id} onClick={() => toggleProduct(id)}>
              Product:{" "}
              {ranking.find((row) => row.id === id)?.name ??
                data?.rows.find((row) => row.id === id)?.name ??
                id}{" "}
              ×
            </button>
          ))}
          {chartBranch && (
            <button onClick={() => setChartBranch(null)}>
              Branch: {distribution.find((row) => row.id === chartBranch)?.name ?? chartBranch} ×
            </button>
          )}
          {bucket && <button onClick={() => setBucket(null)}>Time: {bucket} ×</button>}
          <button onClick={clearSelections}>Clear selections</button>
        </div>
      )}
      <div className="fr-kpis">
        {[
          ["Net sales", data ? money(data.totals.sales) : "—", "sales"],
          ["Transactions", data ? number(data.transactions.length) : "—", "transactions"],
          ["Cost of goods sold", finance(data?.totals.cost), "cost"],
          ["Gross profit", finance(data?.totals.profit), "profit"],
        ].map(([label, value, key]) => (
          <article className="fr-panel" key={label}>
            <h2>{label}</h2>
            <strong>{value}</strong>
            <Growth value={insights?.growth[key as keyof ReportInsights["growth"]]} />
          </article>
        ))}
      </div>
      {viewId === "profit-loss" && (
        <div className="fr-panel">
          <h2>Operating result</h2>
          <p>
            Operating expenses:{" "}
            {data?.expenses == null ? "Unavailable for this scope" : money(data.expenses)}
          </p>
          <p>
            Net profit after recorded operating expenses:{" "}
            {data?.netProfit == null
              ? "Incomplete — costs or attributable expenses unavailable"
              : money(data.netProfit)}
          </p>
          <p>
            Gross profit = net sales excluding sales tax − historical cost of goods sold. Net profit
            also deducts recorded operating expenses.
          </p>
        </div>
      )}
      {data && data.canViewProfit && data.totals.cost === null && (
        <p role="status">
          Gross profit is incomplete because some historical costs are unavailable. Current purchase
          prices are never substituted.
        </p>
      )}
      {data?.missingProductLines && (
        <p role="status">
          Some transactions have no product lines. Transaction totals include them; their product
          breakdown and cost are unavailable.
        </p>
      )}
      {!["transactions", "product-profit"].includes(viewId) && (
        <div className="fr-charts">
          <article className="fr-panel fr-trend">
            <h2>Sales trend</h2>
            <p>
              Confirmed sales after discounts, excluding tax. Solid: current period · dotted:
              previous period. Click a point to filter.
            </p>
            {trend && (
              <div className="fr-time-select">
                <label>
                  Chart time selection
                  <select
                    aria-label="Chart time selection"
                    value={bucket ?? ""}
                    onChange={(event) => setBucket(event.target.value || null)}
                  >
                    <option value="">All times</option>
                    {trend.map((point) => (
                      <option key={point.bucket} value={point.bucket}>
                        {point.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <div className="fr-chart">
              {data?.series.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={trend ?? data.series}
                    onClick={(state) => {
                      const point = state?.activePayload?.[0]?.payload as
                        { bucket?: string } | undefined;
                      if (point?.bucket)
                        setBucket((current) => (current === point.bucket ? null : point.bucket!));
                    }}
                    margin={{ top: 20, right: 15, bottom: 10, left: 0 }}
                  >
                    <CartesianGrid vertical={false} stroke="var(--fr-grid)" />
                    <XAxis
                      dataKey={trend ? "label" : "date"}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={30}
                      tick={{ fontSize: 10, fill: "var(--fr-muted)" }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 10, fill: "var(--fr-muted)" }}
                      tickFormatter={(value) =>
                        new Intl.NumberFormat("en", { notation: "compact" }).format(Number(value))
                      }
                    />
                    {selectedTime && (
                      <ReferenceLine
                        x={selectedTime.label}
                        stroke="var(--fr-accent)"
                        strokeDasharray="3 3"
                      />
                    )}
                    <Tooltip cursor={false} formatter={(value) => money(Number(value))} />
                    <Line
                      {...SMOOTH_CHART_LINE}
                      dataKey="sales"
                      name="Current period"
                      stroke="var(--fr-accent)"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                    {trend && (
                      <Line
                        {...SMOOTH_CHART_LINE}
                        dataKey="previousSales"
                        name="Previous period"
                        stroke="var(--fr-muted)"
                        strokeWidth={2}
                        strokeDasharray="4 4"
                        dot={false}
                        isAnimationActive={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p>
                  {data
                    ? "No confirmed sales for this period."
                    : query.isError
                      ? "Report unavailable."
                      : "Loading sales trend…"}
                </p>
              )}
            </div>
          </article>
          <article className="fr-panel">
            <h2>Sales by branch</h2>
            <div className="fr-chart">
              {distribution.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribution.filter((row) => row.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="52%"
                      outerRadius="65%"
                      label={({ cx, cy, midAngle, outerRadius, value, percent }) => {
                        const angle = (-Number(midAngle) * Math.PI) / 180;
                        const x = Math.max(
                          55,
                          Math.min(
                            Number(cx) * 2 - 55,
                            Number(cx) + (Number(outerRadius) + 16) * Math.cos(angle),
                          ),
                        );
                        const y = Number(cy) + (Number(outerRadius) + 16) * Math.sin(angle);
                        return (
                          <text
                            x={x}
                            y={y}
                            textAnchor="middle"
                            dominantBaseline="central"
                            className="recharts-pie-label-text"
                          >
                            {new Intl.NumberFormat("en", { notation: "compact" }).format(
                              Number(value),
                            )}{" "}
                            ({Number(percent ?? 0).toFixed(1)}%)
                          </text>
                        );
                      }}
                      onClick={(_row, index) => {
                        const row = distribution.filter((item) => item.value > 0)[index];
                        if (row) setChartBranch((current) => (current === row.id ? null : row.id));
                      }}
                      stroke="none"
                    >
                      {distribution
                        .filter((row) => row.value > 0)
                        .map((row, index) => (
                          <Cell
                            key={row.id}
                            opacity={chartBranch && chartBranch !== row.id ? 0.25 : 1}
                            fill={["var(--fr-accent)", "#91a7ff", "#7dcfa6", "#d9c475"][index % 4]}
                          />
                        ))}
                    </Pie>
                    <Tooltip cursor={false} formatter={(value) => money(Number(value))} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p>{data ? "No sales mix available." : "Loading sales mix…"}</p>
              )}
            </div>
            <div className="fr-legend">
              {distribution.map((row) => (
                <button
                  key={row.id}
                  aria-pressed={chartBranch === row.id}
                  onClick={() => setChartBranch((current) => (current === row.id ? null : row.id))}
                >
                  {row.name}: {money(row.value)} ·{" "}
                  {row.percent === null ? "Share unavailable" : `${row.percent.toFixed(1)}%`}
                </button>
              ))}
            </div>
          </article>
        </div>
      )}
      {["overview", "analysis", "performance"].includes(viewId) && (
        <article className="fr-panel">
          <h2>Top products by net sales</h2>
          <div
            className="fr-ranking-scroll"
            role="region"
            aria-label="Product sales ranking"
            tabIndex={0}
          >
            <div className="fr-chart" style={{ height: Math.max(265, ranking.length * 30) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ranking} layout="vertical" margin={{ left: 20, right: 20 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "var(--fr-muted)" }}
                  />
                  <Tooltip cursor={false} formatter={(value) => money(Number(value))} />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="var(--fr-accent)"
                    radius={[0, 3, 3, 0]}
                    onClick={(_row, index) => {
                      const row = ranking[index];
                      if (row) toggleProduct(row.id);
                    }}
                  >
                    {ranking.map((row) => (
                      <Cell
                        key={row.id}
                        opacity={products.length && !products.includes(row.id) ? 0.25 : 1}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>
      )}
      <article className="fr-panel">
        <h2>{transactions ? "Confirmed transactions" : "Product sales and gross profit"}</h2>
        <div className="fr-table">
          <table>
            <thead>
              <tr>
                <th>{transactions ? "Transaction / local time" : "Product"}</th>
                <th>Units</th>
                <th>Sales (TZS)</th>
                {!transactions && insights && (
                  <>
                    <th>Previous sales (TZS)</th>
                    <th>Sales growth</th>
                  </>
                )}
                <th>Cost (TZS)</th>
                <th>Gross profit (TZS)</th>
              </tr>
            </thead>
            <tbody>
              {(transactions ? data?.transactions : data?.rows)?.slice(0, limit).map((row) => (
                <tr key={row.id}>
                  <td>
                    {"at" in row ? (
                      <>
                        <span>
                          {row.id.slice(0, 8)} · {row.at.replace("T", " ")}
                        </span>
                        <small>
                          {row.employee} · {row.branch}
                        </small>
                      </>
                    ) : (
                      <button
                        className="fr-product-link"
                        aria-pressed={products.includes(row.id)}
                        onClick={() => toggleProduct(row.id)}
                      >
                        {row.name}
                      </button>
                    )}
                  </td>
                  <td>{number(row.units)}</td>
                  <td>{number(row.sales)}</td>
                  {!transactions && insights && (
                    <>
                      <td>
                        {insights.products.find((item) => item.id === row.id)?.previousSales == null
                          ? "Unavailable"
                          : number(
                              insights.products.find((item) => item.id === row.id)!.previousSales!,
                            )}
                      </td>
                      <td>
                        <Growth
                          value={insights.products.find((item) => item.id === row.id)?.sales}
                        />
                      </td>
                    </>
                  )}
                  <td>
                    {data?.canViewProfit
                      ? row.cost === null
                        ? "Cost unavailable"
                        : number(row.cost)
                      : "Restricted"}
                  </td>
                  <td>
                    {data?.canViewProfit
                      ? row.profit === null
                        ? "Incomplete"
                        : number(row.profit)
                      : "Restricted"}
                  </td>
                </tr>
              ))}
            </tbody>
            {data && (
              <tfoot>
                <tr>
                  <th>Totals · all matching records</th>
                  <td>{number(data.totals.units)}</td>
                  <td>{number(data.totals.sales)}</td>
                  {!transactions && insights && (
                    <>
                      <td>
                        {insights.previousTotals
                          ? number(insights.previousTotals.sales)
                          : "Unavailable"}
                      </td>
                      <td>
                        <Growth value={insights.growth.sales} />
                      </td>
                    </>
                  )}
                  <td>{finance(data.totals.cost)}</td>
                  <td>{finance(data.totals.profit)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        {data && limit < (transactions ? data.transactions.length : data.rows.length) && (
          <button onClick={() => setLimit((value) => value + 8)}>Load more</button>
        )}
        {data && !(transactions ? data.transactions.length : data.rows.length) && (
          <p>No confirmed sales match these filters.</p>
        )}
      </article>
      <p className="fr-note">
        {top !== null &&
          `Top ${top} products by net sales. Charts, transaction amounts, totals and CSV include only those products. `}
        All totals and CSV include every matching record. Fully refunded, cancelled and pending
        transactions are excluded. Partial refunds are reflected only when recorded; this source
        currently {data?.partialRefundsRecorded ? "provides" : "does not provide"} a partial-refund
        ledger. Blank costs remain unavailable, including when the current product price has
        changed.
      </p>
    </section>
  );
}
