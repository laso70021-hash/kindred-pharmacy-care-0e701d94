import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import {
  BusinessHoursService,
  DailyDashboardService,
  ProcurementService,
  WholesaleService,
  WorkspaceService,
} from "@/lib/pharmacy-service";
import { procurementOnOrder } from "@/lib/procurement";
import { toast } from "sonner";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  businessDashboardPeriods,
  changePercent,
  dashboardProducts,
  dashboardProfit,
  dashboardReorders,
  expiryWindows,
  latestDashboardActivity,
  type DashboardSpan,
} from "@/lib/business-dashboard";
import {
  dailyCapabilities,
  dailySalesByUser,
  dailyTrend,
  shiftDay,
  type DailyPayment,
} from "@/lib/daily-dashboard";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { useShiftState } from "@/hooks/useShiftState";
import { ShiftScheduleService } from "@/lib/shift-schedule-service";
import { formatRosterInstant, rosterBadge } from "@/lib/shift-schedule";
import { hasPermission } from "@/lib/access";
import { formatNumber } from "@/lib/utils";
import { toCsv } from "@/lib/analytics";
import { compactAxis } from "@/lib/admin-overview";
import {SupplierPurchasingOverview} from './SupplierPurchasingOverview';
import {SupplierOrderInbox} from './SupplierOrderInbox';
import { Temporal } from "@js-temporal/polyfill";
import { DashboardAIInsights } from "./DashboardAIInsights";
import { Modal, errorText } from "./ws-ui";
import "./business-dashboard.css";
import "./business-overview.css";

const subscribe = () => () => {};
const money = (n: number) => `TZS ${formatNumber(Math.round(n))}`;
const METHODS = [
  { key: "cash", label: "Cash", color: "#1d4ed8" },
  { key: "mpesa", label: "M-Pesa", color: "#10a57b" },
  { key: "tigopesa", label: "Mixx by Yas", color: "#f59e0b" },
  { key: "airtel", label: "Airtel Money", color: "#ef4444" },
  { key: "card", label: "Card / bank", color: "#64748b" },
];
function downloadDashboardCsv(name: string, rows: Record<string, string | number>[]) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Kpi({
  title,
  value,
  note,
  badge,
  tone = "",
  onClick,
}: {
  title: string;
  value: string;
  note: string;
  badge?: string | undefined;
  tone?: string;
  onClick?: (() => void) | undefined;
}) {
  const content = (
    <>
      <span className="bd-kpi-title">
        {title}
        {badge && <span className={`bd-pill ${tone}`}>{badge}</span>}
      </span>
      <strong className="bd-value">{value}</strong>
      <span className="bd-note">{note}</span>
    </>
  );
  return onClick ? (
    <button className="bd-card bd-kpi hover:border-blue-300" onClick={onClick}>
      {content}
    </button>
  ) : (
    <section className="bd-card bd-kpi">{content}</section>
  );
}
function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`bd-card ${className}`}>
      <div className="bd-panel-head">
        <div>
          <h2>{title}</h2>
          <p className="bd-sub">{subtitle}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Same reference architecture for every tenant; supplier confirmations and warehouse stock remain distinct. */
export function BusinessDashboard({
  ws,
  userId,
  onNavigate,
  allowedTabs,
  onCreatePurchase,
}: {
  ws: Workspace;
  userId: string;
  onNavigate: (tab: string) => void;
  allowedTabs: string[];
  onCreatePurchase: (lines: { productId: string; quantity: number; daily: number }[]) => void;
}) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const scope = useInventoryScope(ws, false, true, 15_000);
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [span, setSpan] = useState<DashboardSpan>("day");
  const [payment, setPayment] = useState<DailyPayment | null>(null);
  const supplier = ws.business_type === "supplier";
  const identity = [
    userId,
    ws.id,
    ws.role,
    ws.access?.revision ?? "",
    scope.branch,
    JSON.stringify(scope.queryIds),
  ];
  const clock = useQuery({
    queryKey: ["business-dashboard-clock", ...identity],
    queryFn: () => BusinessHoursService.load(ws.id),
    refetchInterval: 15_000,
  });
  const periods = useMemo(
    () => (clock.data ? businessDashboardPeriods(clock.data, day, span) : null),
    [clock.data, day, span],
  );
  const policy = dailyCapabilities(ws, scope.branch || null);
  const current = useQuery({
    queryKey: ["business-dashboard-v2", ...identity, periods?.current.start, periods?.current.end],
    queryFn: () =>
      DailyDashboardService.load(
        ws,
        userId,
        scope.branch || null,
        scope.queryIds,
        periods!.current,
      ),
    enabled: scope.ready && !!periods,
    refetchInterval: 15_000,
    refetchOnWindowFocus: 'always',
    retry: false,
  });
  const previous = useQuery({
    queryKey: [
      "business-dashboard-previous",
      ...identity,
      periods?.previous.start,
      periods?.previous.end,
    ],
    queryFn: () =>
      DailyDashboardService.load(
        ws,
        userId,
        scope.branch || null,
        scope.queryIds,
        periods!.previous,
      ),
    enabled: scope.ready && !!periods && policy.sales,
    refetchInterval: 15_000,
    retry: false,
  });
  const demand = useQuery({
    queryKey: [
      "business-dashboard-demand",
      ...identity,
      periods?.demand.start,
      periods?.demand.end,
    ],
    queryFn: () =>
      DailyDashboardService.load(ws, userId, scope.branch || null, scope.queryIds, periods!.demand),
    enabled: scope.ready && !!periods && policy.sales && policy.inventory,
    staleTime: 60_000,
    refetchInterval: 15_000,
    retry: false,
  });
  const shifts = useShiftState(ws.id, userId, scope.branch || null);
  const staff = useQuery({
    queryKey: ["business-dashboard-staff", ...identity],
    queryFn: () => WorkspaceService.getStaff(ws.id),
    enabled: scope.ready && policy.staff && current.data?.team === true,
  });
  // Schedule endpoint is caller-scoped; no need to load it for users without shift visibility.
  const schedule = useQuery({
    queryKey: ["business-dashboard-schedule", ...identity],
    queryFn: () => ShiftScheduleService.team(ws.id, scope.branch || null),
    enabled:
      scope.ready &&
      current.data?.team === true &&
      hasPermission(ws, "shifts.view", scope.branch || null),
    staleTime: 30_000,
  });
  const products = scope.products.filter((p) => p.is_active);
  const sales = current.data?.sales ?? [];
  const actualSales = current.data?.salesAllowed === true;
  const total = sales.reduce((n, sale) => n + sale.total, 0);
  const lastTotal = previous.data?.sales.reduce((n, sale) => n + sale.total, 0) ?? 0;
  const delta = previous.isSuccess && actualSales ? changePercent(total, lastTotal) : null;
  const costVisible = hasPermission(ws, "prices.buying", scope.branch || null) && policy.inventory;
  const inventoryReady = !scope.isLoading && !scope.error && scope.ready;
  const stockValue = scope.batches
    .filter((b) => b.quantity > 0 && b.days_to_expiry >= 0)
    .reduce((n, b) => n + b.quantity * b.cost_per_unit, 0);
  const out = products.filter((p) => p.stock <= 0);
  const low = products.filter((p) => p.stock > 0 && p.stock <= p.min_stock_level);
  const purchasesAllowed =
    scope.ready && hasPermission(ws, "procurement.manage", scope.branch || null);
  const commitments = useQuery({
    queryKey: ["procurement", ...identity],
    queryFn: () => ProcurementService.snapshot(ws.id, scope.branch || null),
    enabled: purchasesAllowed,
    staleTime: 30_000,
    refetchInterval: 15_000,
  });
  const purchaseOrders = useQuery({
    queryKey: ["wholesale", "dashboard-purchases", ...identity],
    queryFn: () => WholesaleService.orders(ws.id, "buyer", scope.branch || null),
    enabled: purchasesAllowed,
    staleTime: 30_000,
    refetchInterval: 15_000,
  });
  const refreshAnalytics = async () => {
    if (refreshing || !scope.ready || !periods) return;
    setRefreshing(true);
    try {
      await Promise.allSettled([
        clock.refetch(), current.refetch(),
        ...(policy.sales ? [previous.refetch()] : []),
        ...(policy.sales && policy.inventory ? [demand.refetch()] : []),
        ...(purchasesAllowed ? [commitments.refetch(), purchaseOrders.refetch()] : []),
        qc.invalidateQueries({queryKey:scope.key('products',scope.branch),exact:true}),
        qc.invalidateQueries({queryKey:scope.key('batches',scope.branch),exact:true}),
        qc.invalidateQueries({queryKey:scope.key('supplier-purchasing',scope.branch),exact:true}),
        qc.invalidateQueries({queryKey:['wholesale','dashboard-incoming',ws.id]}),
      ]);
    } finally { setRefreshing(false); }
  };
  const reorders = dashboardReorders(
    products,
    demand.data?.sales ?? [],
    procurementOnOrder(commitments.data?.requests ?? [], purchaseOrders.data ?? []),
  );
  const profitVisible =
    actualSales &&
    (current.data?.profitAllowed ??
      hasPermission(ws, "prices.buying", supplier ? null : scope.branch || null));
  const latestActivity =
    clock.data && demand.isSuccess ? latestDashboardActivity(demand.data.sales, clock.data) : null;
  const profitability = dashboardProfit(sales);
  const top = dashboardProducts(sales, products).slice(0, 10);
  const expiries = expiryWindows(scope.batches);
  const nearest = scope.batches
    .filter((b) => b.quantity > 0 && b.days_to_expiry >= 0 && b.days_to_expiry <= 90)
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  const team = dailySalesByUser(
    sales,
    current.data?.team ? (staff.data ?? []).map((s) => s.user_id) : [],
  );
  const payments: DailyPayment[] = current.data?.payments ?? [];
  const paidTotal = payments.reduce((n, p) => n + p.amount, 0);
  const methods = new Map<string, number>();
  for (const p of payments) {
    const key = p.method === "bank" ? "card" : p.method;
    methods.set(key, (methods.get(key) ?? 0) + p.amount);
  }
  const channels = [
    ...METHODS,
    ...[...methods.keys()]
      .filter((key) => !METHODS.some((m) => m.key === key))
      .map((key) => ({ key, label: key.replaceAll("_", " "), color: "#8b5cf6" })),
  ];
  const allowed = (tab: string) => allowedTabs.includes(tab.split(":")[0]!);
  const go = (tab: string) => {
    if (allowed(tab)) onNavigate(tab);
  };
  const reportsTab = "sales-reports";
  const hourLabel = (at: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: periods?.current.timezone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(at));
  const dateLabel = (at: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: periods?.current.timezone,
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(at));
  const chart = periods
    ? span === "day"
      ? dailyTrend(sales, periods.current).map((r) => ({
          label: hourLabel(r.at),
          amount: r.amount,
        }))
      : (() => {
          const buckets = new Map<string, number>();
          for (const s of sales) {
            const key = new Intl.DateTimeFormat("en-CA", {
              timeZone: periods.current.timezone,
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date(s.at));
            buckets.set(key, (buckets.get(key) ?? 0) + s.total);
          }
          return [...buckets]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([label, amount]) => ({ label, amount }));
        })()
    : [];
  const move = (direction: number) => {
    if (!periods) return;
    const date = Temporal.PlainDate.from(periods.anchor);
    setDay(
      (span === "month"
        ? date.add({ months: direction })
        : date.add({ days: direction * (span === "week" ? 7 : 1) })
      ).toString(),
    );
  };
  const createPurchase = (productId?: string) => {
    if (!scope.branch) {
      toast.error("Select a specific receiving branch before creating a purchase order.");
      return;
    }
    if (
      commitments.isError ||
      purchaseOrders.isError ||
      commitments.isPending ||
      purchaseOrders.isPending
    ) {
      toast.error("Wait for outstanding purchase quantities to load before preparing a reorder.");
      return;
    }
    onCreatePurchase(
      reorders
        .filter((p) => p.quantity > 0 && (!productId || p.id === productId))
        .map((p) => ({ productId: p.id, quantity: p.quantity, daily: p.daily })),
    );
  };
  const loadedValue = (n: number, currency = false) =>
    current.isSuccess
      ? currency
        ? money(n)
        : formatNumber(n)
      : current.isError
        ? "Unavailable"
        : "Loading…";
  const stockNumber = (n: number, currency = false) =>
    inventoryReady
      ? currency
        ? money(n)
        : formatNumber(n)
      : scope.error
        ? "Unavailable"
        : "Loading…";
  if (!periods)
    return (
      <div className="business-dashboard business-overview">
        <h1>{supplier ? "Supplier Overview" : "Pharmacy Overview"}</h1>
        <p role={clock.isError ? "alert" : "status"}>
          {clock.isError ? errorText(clock.error) : "Loading business reporting clock…"}
        </p>
        {clock.isError && (
          <button className="bd-button" onClick={() => void clock.refetch()}>
            Retry
          </button>
        )}
      </div>
    );
  return (
    <div className="business-dashboard business-overview" data-testid="business-dashboard">
      <header className="bd-heading">
        <div>
          <h1>{supplier ? "Supplier Overview" : "Pharmacy Overview"}</h1>
          <p className="bd-sub">
            {ws.name} ·{" "}
            {periods.from === periods.to
              ? dateLabel(periods.current.start)
              : `${periods.from} – ${periods.to}`}{" "}
            · {periods.current.timezone}
            <br />
            Compared with {dateLabel(periods.previous.start)}
            {supplier
              ? " · Confirmed wholesale orders; warehouse selection applies to stock"
              : current.data && !current.data.team
                ? " · Your records only"
                : ""}
          </p>
        </div>
        <div className="bd-controls">
          <label>
            Period
            <div className="bd-tabs">
              {(["day", "week", "month"] as const).map((v) => (
                <button key={v} aria-pressed={span === v} onClick={() => setSpan(v)}>
                  {v[0]!.toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>
          </label>
          <button className="bd-button" aria-label="Previous period" onClick={() => move(-1)}>
            <ChevronLeft size={14} />
          </button>
          <label>
            Date
            <input
              aria-label="Reporting date"
              type="date"
              value={periods.anchor}
              onChange={(e) => setDay(e.target.value || null)}
            />
          </label>
          <button className="bd-button" aria-label="Next period" onClick={() => move(1)}>
            <ChevronRight size={14} />
          </button>
          <button className="bd-button" onClick={() => setDay(null)}>
            Today
          </button>
          <button className="bd-button" disabled={refreshing || !scope.ready} onClick={() => void refreshAnalytics()}>
            {refreshing ? 'Refreshing analytics…' : 'Refresh analytics'}
          </button>
          <button
            className="bd-button"
            disabled={!current.isSuccess || !actualSales}
            onClick={() =>
              downloadDashboardCsv(
                `${supplier ? "supplier" : "pharmacy"}-report-${periods.from}`,
                sales.map((s) => ({
                  reference: s.number,
                  date: s.at,
                  sales_tzs: s.total,
                  gross_profit_tzs: !profitVisible
                    ? "Restricted"
                    : (dashboardProfit([s]).profit ?? "Cost not recorded"),
                  method: s.method,
                  status: s.status,
                })),
              )
            }
          >
            <Download size={12} />
            Export report
          </button>
        </div>
      </header>
      <p className="bd-sub" aria-live="polite">
        Sales and stock refresh every 15 seconds while this page is open.
        {current.isSuccess && current.dataUpdatedAt > 0 && <> Last successful activity refresh: {new Date(current.dataUpdatedAt).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'})}.</>}
      </p>
      {(current.isError || scope.error || demand.isError) && (
        <p role="alert" className="bd-warning">
          {current.isError ? `Activity: ${errorText(current.error)} ` : ""}
          {scope.error ? `Inventory: ${errorText(scope.error)} ` : ""}
          {demand.isError
            ? "30-day demand unavailable. Reorder quantities use minimum stock only."
            : ""}
        </p>
      )}
      {clock.isError && (
        <p role="alert" className="bd-warning">
          The reporting clock could not refresh. Displayed records may be stale.
        </p>
      )}
      {current.isSuccess && actualSales && sales.length === 0 && (
        <p className="bd-sub" role="status">
          No recorded sales in the selected period.
          {latestActivity && (
            <>
              {" "}
              Latest activity in the last 30 days: {latestActivity}.{" "}
              <button type="button" className="bd-button" onClick={() => setDay(latestActivity)}>
                View latest activity
              </button>
            </>
          )}
        </p>
      )}
      <div className="bo-summary">
        <p className="bd-label">Sales & profitability</p>
        <div className="bd-kpis">
          <Kpi
            title={supplier ? "Sales" : "Recorded sales"}
            value={
              actualSales
                ? loadedValue(total, true)
                : current.isPending
                  ? "Loading…"
                  : "Unavailable"
            }
            badge={
              delta === null
                ? undefined
                : `${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta).toFixed(1)}%`
            }
            tone={delta !== null && delta < 0 ? "bd-pill-red" : ""}
            note={
              supplier
                ? "Confirmed order values; not a bank ledger"
                : "Recorded totals; full refunds excluded"
            }
            onClick={allowed(reportsTab) ? () => go(reportsTab) : undefined}
          />
          <Kpi
            title="Gross profit"
            value={
              !current.isSuccess
                ? loadedValue(0, true)
                : !profitVisible
                  ? "Restricted"
                  : profitability.profit === null
                    ? "Cost not recorded"
                    : money(profitability.profit)
            }
            note={
              profitVisible
                ? profitability.complete
                  ? `Net sales less recorded sale-time costs${profitability.margin === null ? "" : ` · ${profitability.margin.toFixed(1)}% margin`}`
                  : "Some sales have no recorded cost; review sales reports"
                : "Requires sales and buying-price access"
            }
          />
          <Kpi
            title={"Transactions"}
            value={
              actualSales
                ? loadedValue(sales.length)
                : current.isPending
                  ? "Loading…"
                  : "Unavailable"
            }
            note={
              actualSales
                ? `Average ${supplier ? "order" : "basket"} ${money(sales.length ? total / sales.length : 0)}`
                : "Requires sales access"
            }
            onClick={allowed(reportsTab) ? () => go(reportsTab) : undefined}
          />
          <Kpi
            title={supplier ? "Customers" : "Prescriptions dispensed"}
            value={
              supplier
                ? actualSales
                  ? loadedValue(new Set(sales.map((s) => s.customerId).filter(Boolean)).size)
                  : "Unavailable"
                : policy.prescriptions
                  ? loadedValue(current.data?.prescriptions.dispensed ?? 0)
                  : "Unavailable"
            }
            note={
              supplier
                ? "Distinct recorded customers across sales channels"
                : "From the verified dispensing queue"
            }
            onClick={
              allowed(supplier ? "orders" : "rx") ? () => go(supplier ? "orders" : "rx") : undefined
            }
          />
        </div>
      </div>
      {actualSales && (
        <>
          <div className="bd-chart-payment">
            <Panel
              title={span === "day" ? "Sales by hour" : "Sales by day"}
              subtitle="Recorded sales within the selected reporting boundaries"
              action={
                <button
                  className="bd-link"
                  onClick={() => downloadDashboardCsv(`sales-trend-${periods.from}`, chart)}
                >
                  Download CSV
                </button>
              }
            >
              <div className="bo-trend-chart h-[250px] p-4">
                {mounted && chart.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart} margin={{ top: 8, right: 5, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="#eef1f6" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tickFormatter={compactAxis}
                        width={45}
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip formatter={(v: unknown) => money(Number(v))} />
                      <Bar
                        dataKey="amount"
                        name="Sales"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={30}
                        isAnimationActive={false}
                      >
                        {chart.map((r, i) => (
                          <Cell
                            key={r.label}
                            fill={
                              r.amount === Math.max(...chart.map((p) => p.amount))
                                ? "#1d4ed8"
                                : "#a2b7ef"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="bd-empty">No recorded sales in this reporting period.</p>
                )}
              </div>
            </Panel>
            <Panel
              title="Payment mix"
              subtitle={
                supplier
                  ? "POS payments and confirmed order payments"
                  : "Money received in the selected period"
              }
            >
              <div className="bd-payments">
                <div className="flex h-2 overflow-hidden rounded-full bg-slate-100 mb-1">
                  {channels.map((c) => (
                    <span
                      key={c.key}
                      style={{
                        width: `${paidTotal ? ((methods.get(c.key) ?? 0) / paidTotal) * 100 : 0}%`,
                        background: c.color,
                      }}
                    />
                  ))}
                </div>
                {channels.map((c) => (
                  <div key={c.key} className="bd-payment">
                    <span className="flex items-center gap-2">
                      <i className="h-1.5 w-1.5 rounded-sm" style={{ background: c.color }} />
                      {c.label}
                    </span>
                    <span>
                      <b>{money(methods.get(c.key) ?? 0)}</b> ·{" "}
                      {paidTotal ? (((methods.get(c.key) ?? 0) / paidTotal) * 100).toFixed(0) : 0}%
                    </span>
                  </div>
                ))}
                {paidTotal > 0 && (methods.get("cash") ?? 0) === paidTotal && (
                  <p className="bd-warning mt-3">
                    Only cash is recorded for this period. Review the payment records if other
                    channels were used.
                  </p>
                )}
              </div>
            </Panel>
          </div>
          <Panel
            title="Top products — sales, margin & stock cover"
            subtitle="Net sales after invoice discounts, excluding tax · profit uses recorded sale-time costs · cover uses 30-day demand"
            action={
              <button
                className="bd-link"
                onClick={() =>
                  downloadDashboardCsv(
                    `top-products-${periods.from}`,
                    top.map((p) => ({
                      product: p.name,
                      units: p.units,
                      net_sales_tzs: p.revenue,
                      gross_profit_tzs: !profitVisible
                        ? "Restricted"
                        : (p.profit ?? "Cost not recorded"),
                      margin_percent: !profitVisible
                        ? "Restricted"
                        : (p.margin ?? "No positive revenue"),
                      current_stock: p.stock ?? "Unavailable",
                    })),
                  )
                }
              >
                Download CSV
              </button>
            }
          >
            <div className="bd-table-scroll">
              <table className="bd-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Class</th>
                    <th>Units</th>
                    <th>Net sales (TZS)</th>
                    <th>Gross profit</th>
                    <th>Margin</th>
                    <th>On hand</th>
                    <th>Stock cover</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((p) => {
                    const rate =
                      reorders.find((r) => r.id === p.id)?.daily ??
                      (demand.data?.sales
                        .flatMap((s) => s.items)
                        .filter((i) => i.productId === p.id)
                        .reduce((n, i) => n + i.quantity, 0) ?? 0) / 30;
                    return (
                      <tr key={p.id}>
                        <td className="font-semibold">{p.name}</td>
                        <td>
                          <span className="bd-pill bd-pill-blue">
                            {p.rx === null ? "—" : p.rx ? "Rx" : "OTC"}
                          </span>
                        </td>
                        <td>{formatNumber(p.units)}</td>
                        <td className="font-semibold">{formatNumber(p.revenue)}</td>
                        <td>
                          {!profitVisible
                            ? "Restricted"
                            : p.profit === null
                              ? "Cost not recorded"
                              : formatNumber(Math.round(p.profit))}
                        </td>
                        <td>
                          {!profitVisible
                            ? "—"
                            : p.margin === null
                              ? "—"
                              : `${p.margin.toFixed(1)}%`}
                        </td>
                        <td>{p.stock ?? "—"}</td>
                        <td>
                          <span
                            className={`bd-pill ${p.stock !== null && rate > 0 && p.stock / rate < 7 ? "bd-pill-red" : ""}`}
                          >
                            {demand.isSuccess && rate > 0 && p.stock !== null
                              ? `${Math.floor(p.stock / rate)} days`
                              : "No demand data"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!top.length && <p className="bd-empty">No product sales recorded in this period.</p>}
            </div>
          </Panel>
        </>
      )}
      {supplier&&allowed('orders')&&<SupplierOrderInbox ws={ws} onOpen={()=>go('orders')}/>}
      {supplier&&<SupplierPurchasingOverview ws={ws} start={periods.current.start} end={periods.current.end} from={periods.from} to={periods.to} onNavigate={go}/>}
      {policy.inventory && (
        <div>
          <p className="bd-label">Inventory health & compliance</p>
          <div className="bd-kpis">
            <Kpi
              title="Stock value (at cost)"
              value={costVisible ? stockNumber(stockValue, true) : "Restricted"}
              note={`${inventoryReady ? formatNumber(products.length) : "…"} stocked active SKUs · current usable batches`}
              onClick={() => go("inventory")}
            />
            <Kpi
              title="Out of stock"
              value={stockNumber(out.length)}
              badge="Act now"
              tone="bd-pill-red"
              note="Current assigned inventory; expired stock excluded"
              onClick={() => go(supplier ? "availability" : "stock-alerts")}
            />
            <Kpi
              title="Below reorder level"
              value={stockNumber(low.length)}
              badge="Reorder"
              tone="bd-pill-amber"
              note="Current available stock at or below minimum"
              onClick={allowed("purchase-orders") ? () => createPurchase() : () => go("inventory")}
            />
            <Kpi
              title="Expiring ≤ 90 days"
              value={
                costVisible
                  ? stockNumber(
                      nearest.reduce((n, b) => n + b.quantity * b.cost_per_unit, 0),
                      true,
                    )
                  : stockNumber(nearest.length)
              }
              badge={`${inventoryReady ? expiries[0]!.batches : "…"} expired`}
              note={`${inventoryReady ? nearest.length : "…"} batches at risk · current stock snapshot`}
              onClick={() => go(supplier ? "inventory" : "stock-alerts:expiry")}
            />
          </div>
        </div>
      )}
      <DashboardAIInsights
        ready={scope.ready && current.isSuccess}
        ws={ws}
        userId={userId}
        branch={scope.branch}
        day={periods.anchor}
        span={span}
        allowedTabs={allowedTabs}
        onNavigate={onNavigate}
      />
      {policy.inventory && (
        <div className="bd-reorder-expiry">
          <Panel
            title="Reorder priorities"
            subtitle="Out-of-stock and low items ranked by observed 30-day demand"
            action={
              allowed("purchase-orders") && (
                <button
                  className="bd-button bd-primary"
                  disabled={!inventoryReady}
                  onClick={() => createPurchase()}
                >
                  Create purchase order
                </button>
              )
            }
          >
            <div className="bd-table-scroll">
              <table className="bd-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Status</th>
                    <th>On hand</th>
                    <th>Avg sold / day</th>
                    <th>Suggested qty</th>
                  </tr>
                </thead>
                <tbody>
                  {reorders.slice(0, 30).map((p) => (
                    <tr key={p.id}>
                      <td className="font-semibold">{p.name}</td>
                      <td>
                        <span
                          className={`bd-pill ${p.stock <= 0 ? "bd-pill-red" : "bd-pill-amber"}`}
                        >
                          {p.stock <= 0
                            ? "Out of stock"
                            : p.cover !== null
                              ? `Low · ${Math.floor(p.cover)} days`
                              : "Below minimum"}
                        </span>
                      </td>
                      <td>{p.stock}</td>
                      <td>{demand.isSuccess ? p.daily.toFixed(1) : "Unavailable"}</td>
                      <td>
                        {p.quantity > 0 ? (
                          <button
                            className="bd-link"
                            disabled={!allowed("purchase-orders")}
                            onClick={() => createPurchase(p.id)}
                          >
                            {p.quantity} units →
                          </button>
                        ) : (
                          "Set minimum / review demand"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {inventoryReady && !reorders.length && (
                <p className="bd-empty">No current stock falls below the reorder threshold.</p>
              )}
            </div>
          </Panel>
          <Panel
            title="Expiry risk"
            subtitle="Current inventory, value at cost · first-expiry-first-out"
          >
            <div className="bd-expiry-grid">
              {expiries.map((w, i) => (
                <button
                  key={w.label}
                  onClick={() => go(supplier ? "inventory" : "stock-alerts:expiry")}
                >
                  <span>{w.label}</span>
                  <strong>
                    {costVisible ? stockNumber(w.value, true) : `${stockNumber(w.batches)} batches`}
                  </strong>
                  <span>{stockNumber(w.batches)} batches</span>
                </button>
              ))}
            </div>
            <h3 className="px-4 pt-3 text-[11px] font-bold">Nearest expiries</h3>
            {nearest.slice(0, 3).map((b) => (
              <div className="bd-nearest" key={b.id}>
                <div>
                  <b>{b.product_name}</b>
                  <p className="bd-note">
                    Batch {b.batch_number} · {b.quantity} units
                  </p>
                </div>
                <div className="text-right">
                  <b className="text-amber-700">{b.days_to_expiry} days</b>
                  <p className="bd-note">{b.expiry_date}</p>
                </div>
              </div>
            ))}
            {inventoryReady && !nearest.length && (
              <p className="bd-empty">No batches expire within 90 days.</p>
            )}
          </Panel>
        </div>
      )}
      <div className="bd-staff-recent">
        <Panel
          title="Staff & shifts"
          subtitle={
            supplier ? "Sales by reviewer / cashier" : "Recorded sales linked to staff and shifts"
          }
          action={
            allowed("shifts") && (
              <button className="bd-link" onClick={() => go("shifts")}>
                Open shifts →
              </button>
            )
          }
        >
          {team.slice(0, 6).map((row, i) => {
            const person = staff.data?.find((s) => s.user_id === row.id);
            const active =
              !shifts.stale &&
              !shifts.isError &&
              shifts.snapshot?.shifts.find(
                (s) =>
                  s.user_id === row.id && !s.ended_at && ["active", "on_break"].includes(s.status),
              );
            const badge = active
              ? null
              : rosterBadge(schedule.data?.find((s) => s.user_id === row.id));
            return (
              <div className="bd-staff" key={row.id}>
                <div className="bd-staff-top">
                  <strong>
                    {row.id === userId
                      ? "You"
                      : person?.full_name ||
                        (row.id === "unassigned" ? "Unassigned" : `Staff member ${i + 1}`)}
                  </strong>
                  {active ? (
                    <span className="bd-pill">
                      {active.status === "on_break" ? "On break" : "On shift now"}
                    </span>
                  ) : badge ? (
                    <span className="bd-note">
                      {badge.kind === "upcoming"
                        ? `${badge.text} ${formatRosterInstant(badge.at, badge.timezone)}`
                        : badge.text}
                    </span>
                  ) : null}
                </div>
                <div className="bd-bar">
                  <span style={{ width: `${Math.min(100, row.percent)}%` }} />
                </div>
                <div className="bd-staff-top">
                  <span className="bd-note">
                    {row.percent.toFixed(1)}% · {row.transactions} transactions
                  </span>
                  <strong>{money(row.total)}</strong>
                </div>
                <p className="bd-note">
                  Average {money(row.transactions ? row.total / row.transactions : 0)}
                </p>
              </div>
            );
          })}
          {!team.length && <p className="bd-empty">No authorized staff sales for this period.</p>}
        </Panel>
        <Panel
          title={supplier ? "Recent transactions" : "Recent transactions"}
          subtitle={
            supplier
              ? "Latest confirmations within the reporting period"
              : "Latest payment records in this reporting period"
          }
          action={
            allowed(supplier ? "orders" : reportsTab) && (
              <button className="bd-link" onClick={() => go(supplier ? "orders" : reportsTab)}>
                View all →
              </button>
            )
          }
        >
          <div className="bd-table-scroll">
            <table className="bd-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>{supplier ? "Order / invoice" : "Invoice"}</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {[...payments]
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .slice(0, 6)
                  .map((p) => (
                    <tr key={p.id}>
                      <td>{span === "day" ? hourLabel(p.at) : dateLabel(p.at)}</td>
                      <td className="font-mono text-[10px]">{p.number}</td>
                      <td>{channels.find((c) => c.key === p.method)?.label ?? p.method}</td>
                      <td>{money(p.amount)}</td>
                      <td>
                        <button
                          className="bd-link"
                          onClick={() =>
                            supplier &&
                            sales.find((s) => s.id === p.saleId)?.channel === "wholesale"
                              ? go("orders")
                              : setPayment(p)
                          }
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!payments.length && <p className="bd-empty">No payment records for this period.</p>}
          </div>
        </Panel>
      </div>
      <p className="bd-note">
        Stock is a current snapshot. Demand uses the last 30 business days; zero observed demand
        does not measure lost sales. Suggested quantities cover 10 days plus configured minimum
        safety stock, less pending approvals and open linked orders.{" "}
        {supplier
          ? "Wholesale revenue follows confirmation time across the business; POS revenue follows sale time in the selected warehouse."
          : "Reporting periods use the owner’s configured timezone and day boundary."}
      </p>
      {payment && (
        <Modal title={payment.number} onClose={() => setPayment(null)}>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <dt>Received</dt>
            <dd>{money(payment.amount)}</dd>
            <dt>Method</dt>
            <dd>{payment.method}</dd>
            <dt>Date</dt>
            <dd>
              {dateLabel(payment.at)} {hourLabel(payment.at)}
            </dd>
            <dt>Status</dt>
            <dd>{payment.status}</dd>
          </dl>
          {allowed(reportsTab) && (
            <button
              className="bd-button mt-5"
              onClick={() => {
                setPayment(null);
                go(reportsTab);
              }}
            >
              Open sales report
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}
