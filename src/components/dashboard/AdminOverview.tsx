import { useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Boxes,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Package,
  Plus,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users2,
  Zap,
} from "lucide-react";
import { PharmacyService } from "@/lib/pharmacy-service";
import { effectiveStatus } from '@/lib/billing';
import type {
  ActivityLogItem,
  AIFeatureState,
  AIRecommendationItem,
  BusinessRegistration,
  Pharmacy,
  PurchaseOrder,
  SaleTransaction,
  UserProfile,
} from "@/lib/pharmacy-types";
import {
  businessPlanDistribution,
  confirmedRevenueTrend,
  type RecordedSubscription,
} from "@/lib/admin-dashboard-metrics";
import { filterByRange, formatDayKey, recordDayKey, type DateRange } from "@/lib/date-range";
import { compactAxis, rankRecordedSales } from "@/lib/admin-overview";
import { formatDateDeterministic, formatNumber } from "@/lib/utils";

const subscribe = () => () => {};
const panel =
  "min-w-0 rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50/60 shadow-sm";
type MetricState = {
  revenue: number | null;
  revenueError: boolean;
  requests: number | null;
  requestsError: boolean;
  safety: number | null;
  restock: number | null;
  recommendationError: boolean;
};
export interface AdminOverviewProps {
  userId?: string | undefined;
  pharmacies: Pharmacy[];
  users: UserProfile[];
  sales: SaleTransaction[];
  purchases: PurchaseOrder[];
  stockAlerts: number;
  metrics: MetricState;
  payments: RecordedSubscription[];
  dateRange: DateRange | null;
  features: AIFeatureState[];
  recommendations: AIRecommendationItem[];
  registrations: BusinessRegistration[];
  activity: ActivityLogItem[];
  onNavigate: (section: string) => void;
  onToggleFeature: (slug: string, enabled: boolean) => void;
  chat: {
    messages: { sender: "user" | "assistant"; text: string; time: string }[];
    input: string;
    busy: boolean;
    onInput: (text: string) => void;
    onSubmit: (event: FormEvent) => void;
    onReset: () => void;
  };
}
function Heading({
  icon,
  title,
  action,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
      <h2 className="flex min-w-0 items-center gap-2 text-xs font-extrabold text-slate-950">
        <span className="text-blue-600 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>
        {title}
      </h2>
      {action && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-blue-600 hover:underline"
        >
          {action}
          <ArrowRight className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-5 text-center text-xs text-slate-500">{children}</p>;
}
function metric(value: number | null, error: boolean) {
  return error ? "Unavailable" : value === null ? "Loading…" : formatNumber(value);
}
function Ranking({ rows }: { rows: { id: string; name: string; amount: number }[] }) {
  if (!rows.length) return <Empty>No recorded sales in the selected dates.</Empty>;
  const max = rows[0]?.amount ?? 1;
  return (
    <div className="space-y-2.5 p-3">
      {rows.map((row) => (
        <div
          key={row.id}
          className="grid grid-cols-[minmax(0,1fr)_minmax(45px,.7fr)_auto] items-center gap-2 text-[10px]"
        >
          <span className="truncate font-semibold" title={row.name}>
            {row.name}
          </span>
          <div className="h-2.5 rounded bg-blue-50">
            <div
              className="h-full rounded bg-gradient-to-r from-blue-400 to-blue-600"
              style={{ width: `${(row.amount / max) * 100}%` }}
            />
          </div>
          <span className="font-bold">TZS {formatNumber(row.amount)}</span>
        </div>
      ))}
    </div>
  );
}

export function AdminOverview(props: AdminOverviewProps) {
  const { pharmacies, users, sales, purchases, metrics, onNavigate, chat } = props;
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [trend, setTrend] = useState<"sales" | "orders" | "revenue">("sales");
  const [allRecommendations, setAllRecommendations] = useState(false);
  const chartId = useId().replace(/:/g, "");
  const health = useQuery({
    queryKey: ["admin-overview-health"],
    queryFn: () => PharmacyService.getAdminRecordedHealth(),
    refetchInterval: 60_000,
  });
  const recordsEnabled = !!props.userId;
  const records = useQuery({
    queryKey: [
      "admin-overview-records",
      props.userId,
      "population-v2",
      props.dateRange?.from ?? null,
      props.dateRange?.to ?? null,
    ],
    queryFn: () => PharmacyService.getAdminOverviewRecords(props.dateRange),
    enabled: recordsEnabled,
    retry: 1,
    refetchInterval: 60_000,
  });
  const productSales = useQuery({
    enabled: !recordsEnabled,
    queryKey: ["admin-overview-product-sales"],
    queryFn: () => PharmacyService.getAdminProductSales(),
  });
  const plans = businessPlanDistribution(recordsEnabled ? (records.data?.planBusinesses??[]).map(b=>({plan:b.plan,subscription_status:effectiveStatus(b)})) : pharmacies);
  const planTotal = plans.reduce((sum, row) => sum + row.value, 0);
  const salesTotal = sales.reduce((sum, sale) => sum + sale.total, 0);
  const daily = new Map<string, { date: string; sales: number; orders: number }>();
  for (const sale of sales) {
    const key = recordDayKey(sale.created_at);
    if (!key) continue;
    const day = daily.get(key) ?? { date: formatDayKey(key).slice(0, 6), sales: 0, orders: 0 };
    day.sales += sale.total;
    day.orders++;
    daily.set(key, day);
  }
  for (const purchase of purchases) {
    const key = recordDayKey(purchase.order_date || purchase.created_at);
    if (!key) continue;
    const day = daily.get(key) ?? { date: formatDayKey(key).slice(0, 6), sales: 0, orders: 0 };
    day.orders++;
    daily.set(key, day);
  }
  const recordedDays =
    records.data?.daily.map((row) => ({
      date: formatDayKey(row.day).slice(0, 6),
      sales: row.sales,
      orders: row.orders,
    })) ?? [];
  const trendData =
    trend === "revenue"
      ? confirmedRevenueTrend(props.payments, props.dateRange)
      : recordsEnabled
        ? recordedDays
        : [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row);
  const topBusinesses = recordsEnabled
    ? (records.data?.businesses ?? [])
    : rankRecordedSales(
        sales.map((sale) => ({
          id: sale.pharmacy_id,
          name:
            sale.pharmacy_name ??
            pharmacies.find((p) => p.id === sale.pharmacy_id)?.name ??
            "Business",
          amount: sale.total,
        })),
      );
  const topProducts = recordsEnabled
    ? (records.data?.products ?? [])
    : rankRecordedSales(
        filterByRange(productSales.data ?? [], (row) => row.createdAt, props.dateRange).map(
          (row) => ({
            id: row.productId,
            name: row.name,
            amount: row.amount,
          }),
        ),
      );
  const registrations = [
    ...filterByRange(props.registrations, (row) => row.created_at, props.dateRange),
  ]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5);
  const recommendations = props.recommendations
    .filter((row) => row.status === "pending")
    .slice(0, allRecommendations ? undefined : 5);
  const kpis = [
    {
      label: "Total Pharmacies",
      value: recordsEnabled ? metric(records.data?.pharmacyCount??null,records.isError) : formatNumber(pharmacies.length),
      hint: "Tenant businesses",
      Icon: Building2,
      color: "from-blue-50 to-white border-blue-100",
      icon: "text-blue-600 bg-blue-100",
      badge: recordsEnabled ? (records.data ? `+${records.data.pharmaciesInPeriod} in period` : undefined) : `+${filterByRange(pharmacies, (row) => row.registered_at, props.dateRange).length} in period`,
    },
    {
      label: "Total Users",
      value: recordsEnabled ? metric(records.data?.userCount??null,records.isError) : formatNumber(users.length),
      hint: "All platform users",
      Icon: Users2,
      color: "from-violet-50 to-white border-violet-100",
      icon: "text-violet-600 bg-violet-100",
      badge: recordsEnabled ? (records.data ? `+${records.data.usersInPeriod} in period` : undefined) : `+${filterByRange(users, (row) => row.created_at, props.dateRange).length} in period`,
    },
    {
      label: "Total Sales (All)",
      value: recordsEnabled
        ? metric(records.data?.salesAll ?? null, records.isError)
        : formatNumber(salesTotal),
      hint: "Recorded POS sales · all time",
      Icon: ShoppingCart,
      color: "from-emerald-50 to-white border-emerald-100",
      icon: "text-green-700 bg-green-100",
      currency: !recordsEnabled || records.isSuccess,
    },
    {
      label: "Total Orders",
      value: recordsEnabled
        ? metric(records.data?.ordersAll ?? null, records.isError)
        : formatNumber(sales.length + purchases.length),
      hint: "POS, wholesale & purchase orders",
      Icon: Package,
      color: "from-orange-50 to-white border-orange-100",
      icon: "text-orange-600 bg-orange-100",
    },
    {
      label: "Platform Revenue",
      value: metric(metrics.revenue, metrics.revenueError),
      hint: "Confirmed subscription ledger",
      Icon: Layers,
      color: "from-violet-50 to-white border-violet-100",
      icon: "text-violet-600 bg-violet-100",
      currency: metrics.revenue !== null && !metrics.revenueError,
      action: () => onNavigate("subscriptions"),
    },
    {
      label: "Stock Alerts (All)",
      value: recordsEnabled
        ? metric(records.data?.stockAlerts ?? null, records.isError)
        : formatNumber(props.stockAlerts),
      hint: "Low / expiring stock",
      Icon: AlertTriangle,
      color: "from-rose-50 to-white border-rose-100",
      icon: "text-red-500 bg-red-100",
    },
  ];
  return (
    <div className="space-y-3" data-testid="admin-overview-content">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => (
          <section
            key={kpi.label}
            className={`min-w-0 rounded-xl border bg-gradient-to-br p-3 shadow-sm ${kpi.color}`}
          >
            <div className="flex items-start gap-2.5">
              <span className={`rounded-full p-2 ${kpi.icon}`}>
                <kpi.Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[10px] font-bold text-slate-950">{kpi.label}</h2>
                <div className="mt-1 flex flex-wrap items-baseline gap-1">
                  {kpi.currency && <span className="text-[10px] font-bold">TZS</span>}
                  <strong className="text-lg leading-tight tracking-tight 2xl:text-xl">
                    {kpi.value}
                  </strong>
                </div>
                {kpi.badge && (
                  <span className="mt-1 inline-block rounded-full bg-green-100 px-1.5 text-[8px] font-bold text-green-800">
                    {kpi.badge}
                  </span>
                )}
                {kpi.action ? (
                  <button
                    type="button"
                    onClick={kpi.action}
                    className="mt-1 text-left text-[9px] text-blue-700 hover:underline"
                  >
                    {kpi.hint} →
                  </button>
                ) : (
                  <p className="mt-1 text-[9px] text-slate-600">{kpi.hint}</p>
                )}
              </div>
            </div>
          </section>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={panel}>
          <Heading icon={<Sparkles />} title="AI Insights" />
          <div className="grid grid-cols-2 divide-x divide-slate-100 p-2 sm:grid-cols-4">
            {[
              {
                title: "Covlo Requests",
                value: metric(metrics.requests, metrics.requestsError),
                Icon: Bot,
                color: "text-violet-600 bg-violet-100",
              },
              {
                title: "Safety Alerts",
                value: metric(metrics.safety, metrics.recommendationError),
                Icon: AlertTriangle,
                color: "text-rose-500 bg-rose-50",
              },
              {
                title: "Restock Recommendations",
                value: metric(metrics.restock, metrics.recommendationError),
                Icon: Boxes,
                color: "text-green-700 bg-green-100",
              },
              {
                title: recordsEnabled ? "Documents analysed" : "OCR Documents",
                value: recordsEnabled
                  ? metric(records.data?.ocr ?? null, records.isError)
                  : "Not tracked",
                Icon: FileText,
                color: "text-blue-600 bg-blue-100",
              },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-2 px-2 py-2">
                <span className={`rounded-full p-1.5 ${item.color}`}>
                  <item.Icon className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="min-h-7 text-[9px] font-semibold">{item.title}</h3>
                  <strong className="text-sm">{item.value}</strong>
                </div>
              </div>
            ))}
          </div>
          <p className="px-3 pb-2 text-[8px] text-slate-500">
            Completed Covlo requests and saved document analyses follow selected dates. Alerts are
            current pending records.
          </p>
        </section>
        <section className={panel}>
          <Heading
            icon={<Layers />}
            title="AI Features Active"
            action="Manage AI Features"
            onAction={() => onNavigate("ai-features")}
          />
          <div className="grid grid-cols-3 gap-1.5 p-2 sm:grid-cols-6">
            {props.features.map((feature) => (
              <div
                key={feature.id}
                className="flex min-w-0 flex-col items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/30 p-2"
              >
                <span className="text-center text-[9px] font-semibold leading-tight">
                  {feature.name}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-label={feature.name}
                  aria-checked={feature.is_enabled}
                  onClick={() => props.onToggleFeature(feature.slug, feature.is_enabled)}
                  className={`relative h-3.5 w-6 rounded-full ${feature.is_enabled ? "bg-green-600" : "bg-slate-300"}`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-transform ${feature.is_enabled ? "translate-x-2.5" : ""}`}
                  />
                </button>
              </div>
            ))}
          </div>
          {!props.features.length && <Empty>No feature configuration loaded.</Empty>}
        </section>
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(250px,1.1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="grid gap-3 lg:grid-cols-12">
            <section className={`${panel} lg:col-span-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
                <h2 className="flex items-center gap-2 text-xs font-extrabold">
                  <BarChart3 className="h-4 w-4 text-blue-600" />
                  Platform Sales Trend
                </h2>
                <div className="flex gap-0.5 rounded-md bg-slate-100 p-0.5">
                  {(["sales", "orders", "revenue"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={mode === trend}
                      onClick={() => setTrend(mode)}
                      className={`rounded px-2 py-1 text-[9px] font-semibold ${mode === trend ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-white"}`}
                    >
                      {mode === "sales" ? "Total Sales" : mode === "orders" ? "Orders" : "Revenue"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="h-[190px] min-w-0 px-1 pt-3">
                {trend === "revenue" && metrics.revenueError ? (
                  <Empty>Subscription ledger unavailable.</Empty>
                ) : recordsEnabled && trend !== "revenue" && records.isError ? (
                  <Empty>Sales reporting unavailable.</Empty>
                ) : recordsEnabled && trend !== "revenue" && records.isPending ? (
                  <Empty>Loading sales…</Empty>
                ) : !trendData.length ? (
                  <Empty>
                    {trend === "revenue" && metrics.revenue === null
                      ? "Loading subscription ledger…"
                      : "No records in the selected dates."}
                  </Empty>
                ) : mounted ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData} margin={{ top: 5, right: 12, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id={chartId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.25} />
                          <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 8, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={12}
                      />
                      <YAxis
                        domain={[0, "auto"]}
                        width={45}
                        tick={{ fontSize: 9, fill: "#334155" }}
                        tickFormatter={compactAxis}
                        allowDecimals={trend !== "orders"}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(value: unknown) => [
                          trend === "orders"
                            ? formatNumber(Number(value))
                            : `TZS ${formatNumber(Number(value))}`,
                          trend === "revenue"
                            ? "Confirmed subscriptions"
                            : trend === "orders"
                              ? "Sales transactions"
                              : "Sales",
                        ]}
                        contentStyle={{ fontSize: 11, borderRadius: 8 }}
                      />
                      <Area
                        dataKey={trend}
                        type="linear"
                        stroke="#1464ff"
                        strokeWidth={2}
                        fill={`url(#${chartId})`}
                        dot={{ r: 3, stroke: "white", strokeWidth: 1, fill: "#1464ff" }}
                        activeDot={{ r: 5 }}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : null}
              </div>
              <p className="px-3 pb-2 text-[8px] text-slate-500">
                {trend === "revenue"
                  ? "Confirmed subscription ledger · confirmation date"
                  : trend === "orders"
                    ? "Recorded POS transaction count"
                    : "Recorded POS sales (TZS)"}
              </p>
            </section>
            <section className={`${panel} lg:col-span-4`}>
              <Heading
                icon={<Package />}
                title="Businesses by Plan"
                action="Plans"
                onAction={() => onNavigate("plans")}
              />
              <div className="flex min-h-[210px] flex-wrap items-center justify-center gap-2 p-2">
                <div className="relative h-32 w-32 shrink-0">
                  {mounted && planTotal > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={plans}
                          dataKey="value"
                          innerRadius={38}
                          outerRadius={59}
                          paddingAngle={1}
                          isAnimationActive={false}
                        >
                          {plans.map((row) => (
                            <Cell key={row.name} fill={row.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <strong className="text-xl">{recordsEnabled ? metric(records.data?planTotal:null,records.isError) : planTotal}</strong>
                    <span className="text-[8px]">Businesses</span>
                  </div>
                </div>
                <div className="min-w-[90px] flex-1 space-y-2">
                  {plans.map((row) => (
                    <div key={row.name} className="flex items-center gap-1 text-[9px]">
                      <span className="h-2 w-2 rounded-full" style={{ background: row.color }} />
                      <span className="flex-1">{row.name}</span>
                      <strong>{row.value}</strong>
                      <span className="text-slate-500">
                        ({((row.value / planTotal) * 100).toFixed(1)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className={`${panel} lg:col-span-3`}>
              <Heading icon={<Activity />} title="System Health" />
              <div className="space-y-2 p-3">
                {health.data?.map((row) => (
                  <div
                    key={row.service}
                    title={
                      row.checkedAt
                        ? `Recorded check: ${formatDateDeterministic(row.checkedAt)}`
                        : "No check timestamp"
                    }
                    className="flex items-center justify-between gap-1 text-[9px]"
                  >
                    <span className="flex items-center gap-1">
                      <CheckCircle2
                        className={`h-3 w-3 shrink-0 ${row.status.toLowerCase() === "operational" ? "text-green-600" : "text-amber-600"}`}
                      />
                      {row.service}
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-semibold ${row.status.toLowerCase() === "operational" ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}
                    >
                      {row.status}
                    </span>
                  </div>
                ))}
                {health.isError ? (
                  <Empty>Health checks unavailable.</Empty>
                ) : health.isPending ? (
                  <Empty>Loading checks…</Empty>
                ) : !health.data?.length ? (
                  <Empty>No recorded health checks.</Empty>
                ) : (
                  <p className="pt-2 text-[8px] text-slate-500">
                    Recorded status; not a live uptime probe.
                  </p>
                )}
              </div>
            </section>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <section className={panel}>
              <Heading
                icon={<Users2 />}
                title="Recent Registrations"
                action="View All"
                onAction={() => onNavigate("registrations")}
              />
              <div className="overflow-x-auto p-2">
                <table className="w-full text-left text-[9px]">
                  <thead className="bg-slate-100 text-[8px]">
                    <tr>
                      {["Business", "Owner", "Plan", "Registered At", "Status"].map((title) => (
                        <th key={title} className="p-1.5">
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {registrations.map((row) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1.5 font-semibold">{row.name}</td>
                        <td className="p-1.5">{row.owner_name ?? "—"}</td>
                        <td className="p-1.5">
                          <span className="rounded bg-blue-50 px-1 text-blue-700">
                            {row.effective_status === "trial" ? "Trial" : row.plan_name}
                          </span>
                        </td>
                        <td className="p-1.5 whitespace-nowrap">
                          {formatDateDeterministic(row.created_at)}
                        </td>
                        <td className="p-1.5">
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 capitalize">
                            {row.effective_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!registrations.length && <Empty>No registrations in the selected dates.</Empty>}
              </div>
            </section>
            <section className={panel}>
              <Heading
                icon={<Clock />}
                title="Recent System Activity"
                action="View Logs"
                onAction={() => onNavigate("audit-logs")}
              />
              <div className="divide-y divide-slate-100 px-3">
                {props.activity.slice(0, 5).map((row, i) => (
                  <div key={row.id} className="flex items-center gap-2 py-2 text-[9px]">
                    <span
                      className={`rounded-full p-1 ${i % 2 ? "bg-violet-100 text-violet-600" : "bg-green-100 text-green-700"}`}
                    >
                      <Zap className="h-3 w-3" />
                    </span>
                    <span className="flex-1 line-clamp-2">{row.title}</span>
                    <span className="shrink-0 text-[8px] text-slate-500">{row.time}</span>
                  </div>
                ))}
                {!props.activity.length && (
                  <Empty>No recorded activity in the selected dates.</Empty>
                )}
              </div>
            </section>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <section className={panel}>
              <Heading
                icon={<BarChart3 />}
                title="Top Businesses by Sales"
                action="Report"
                onAction={() => onNavigate("reports")}
              />
              {recordsEnabled && records.isError ? (
                <Empty>Business sales unavailable.</Empty>
              ) : recordsEnabled && records.isPending ? (
                <Empty>Loading sales…</Empty>
              ) : (
                <Ranking rows={topBusinesses} />
              )}
            </section>
            <section className={panel}>
              <Heading
                icon={<Boxes />}
                title="Top Products"
                action="Report"
                onAction={() => onNavigate("reports")}
              />
              {(recordsEnabled ? records.isError : productSales.isError) ? (
                <Empty>Product sales unavailable.</Empty>
              ) : (recordsEnabled ? records.isPending : productSales.isPending) ? (
                <Empty>Loading sales…</Empty>
              ) : (
                <Ranking rows={topProducts} />
              )}
              <p className="px-3 pb-2 text-[8px] text-slate-500">
                Sale-item totals before bill-level tax/discounts.
              </p>
            </section>
            <section className={panel}>
              <Heading
                icon={<Layers />}
                title="Plan Distribution"
                action="Plans"
                onAction={() => onNavigate("plans")}
              />
              <div className="space-y-5 p-3">
                <div className="flex h-5 overflow-hidden rounded-lg bg-slate-100">
                  {plans.map((row) => (
                    <span
                      key={row.name}
                      title={`${row.name}: ${row.value}`}
                      style={{ width: `${(row.value / planTotal) * 100}%`, background: row.color }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-2">
                  {plans.map((row) => (
                    <div key={row.name} className="text-[8px]">
                      <span
                        className="mr-1 inline-block h-2 w-2 rounded-full"
                        style={{ background: row.color }}
                      />
                      {row.name}
                      <strong className="block pl-3">
                        {((row.value / planTotal) * 100).toFixed(1)}%
                      </strong>
                    </div>
                  ))}
                </div>
                {!plans.length && <Empty>No businesses recorded.</Empty>}
              </div>
            </section>
          </div>
        </div>
        <aside className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
          <section className={panel}>
            <Heading
              icon={<Sparkles />}
              title="AI Recommendations"
              action={allRecommendations ? "Show Less" : "View All"}
              onAction={() => setAllRecommendations((value) => !value)}
            />
            <div className="space-y-1.5 p-2">
              {recommendations.map((row) => (
                <div
                  key={row.id}
                  className="flex items-start gap-2 rounded-lg border border-slate-100 bg-white p-2"
                >
                  <span
                    className={`rounded-full p-1.5 ${row.category === "safety" ? "bg-red-50 text-red-500" : "bg-orange-50 text-orange-500"}`}
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[10px] font-bold">{row.title}</h3>
                    <p className="mt-0.5 line-clamp-2 text-[9px] text-slate-500">
                      {row.description}
                    </p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-1.5 py-1 text-[8px] capitalize text-blue-700">
                    {row.severity}
                  </span>
                </div>
              ))}
              {!recommendations.length && <Empty>No pending recommendations loaded.</Empty>}
            </div>
          </section>
          <section className={`${panel} flex min-h-[290px] flex-col`}>
            <Heading
              icon={<Bot />}
              title="AI Assistant"
              action="New Chat"
              onAction={chat.onReset}
            />
            <div
              className="max-h-[390px] min-h-[195px] flex-1 space-y-3 overflow-y-auto p-3"
              aria-live="polite"
            >
              {chat.messages.length ? (
                chat.messages.map((message, i) => (
                  <div
                    key={i}
                    className={`flex items-start gap-2 ${message.sender === "user" ? "pl-4" : ""}`}
                  >
                    <span className="rounded-full bg-violet-50 p-1.5 text-violet-600">
                      {message.sender === "user" ? (
                        <Users2 className="h-3 w-3" />
                      ) : (
                        <Bot className="h-3 w-3" />
                      )}
                    </span>
                    <div
                      className={`flex-1 rounded-xl p-2.5 text-[10px] leading-relaxed ${message.sender === "user" ? "bg-blue-100/70" : "bg-slate-100"}`}
                    >
                      <p className="whitespace-pre-wrap">{message.text}</p>
                      <p className="mt-1 text-right text-[8px] text-slate-400">{message.time}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-slate-400">
                  <Bot className="mx-auto mb-3 h-8 w-8 text-blue-300" />
                  <p className="text-xs font-semibold text-slate-600">Ask about your platform</p>
                  <p className="mt-1 text-[10px]">
                    Use recorded sales, inventory and business data.
                  </p>
                </div>
              )}
              {chat.busy && <p className="text-[10px] text-slate-500">Preparing response…</p>}
            </div>
            <form onSubmit={chat.onSubmit} className="relative m-3 mt-auto">
              <input
                aria-label="Ask AI assistant"
                className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3 pr-10 text-[10px] focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                placeholder="Ask about pharmacy operations…"
                value={chat.input}
                onChange={(event) => chat.onInput(event.target.value)}
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={chat.busy || !chat.input.trim()}
                className="absolute right-1.5 top-1.5 rounded-md bg-blue-600 p-1.5 text-white disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
