import { SMOOTH_CHART_LINE } from "@/lib/chart-style";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Receipt,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import {
  BusinessHoursService,
  DailyDashboardService,
  WorkspaceService,
} from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  dailyCapabilities,
  dashboardPeriod,
  dailySalesByUser,
  dailyProductProfit,
  dailyTrend,
  isWithinDay,
  shiftDay,
  type DailyPayment,
} from "@/lib/daily-dashboard";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { useShiftState } from "@/hooks/useShiftState";
import { inventoryProducts, workspaceBranchIds } from "@/lib/inventory-scope";
import { businessDayKey } from "@/lib/shift-management";
import { hasAnyPermission, hasPermission } from "@/lib/access";
import { ShiftScheduleService } from "@/lib/shift-schedule-service";
import { formatRosterInstant, rosterBadge } from "@/lib/shift-schedule";
import { compactAxis } from "@/lib/admin-overview";
import { formatNumber } from "@/lib/utils";
import { toCsv } from "@/lib/analytics";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { errorText, ghostBtn, inputCls, Modal } from "./ws-ui";

const subscribe = () => () => {};
const box = "min-w-0 rounded-xl bg-white border border-slate-200/70";
const colors = ["#245cff", "#10b981", "#8b5cf6", "#f59e0b", "#0ea5e9", "#64748b"];
const currencyNumber = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const money = (n: number) => `TZS ${currencyNumber.format(n)}`;
function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-40 items-center justify-center p-5 text-center text-xs text-slate-500">
      {children}
    </div>
  );
}
function exportRows(name: string, rows: Record<string, string | number>[]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Panel({
  title,
  children,
  onExport,
  note,
}: {
  title: string;
  children: ReactNode;
  onExport?: (() => void) | undefined;
  note?: string;
}) {
  return (
    <section className={box}>
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <h2 className="text-xs font-extrabold text-slate-950">{title}</h2>
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1 text-[10px] text-blue-600"
          >
            <Download className="h-3 w-3" />
            CSV
          </button>
        )}
      </div>
      {note && <p className="px-4 pt-1 text-[10px] text-slate-500">{note}</p>}
      {children}
    </section>
  );
}
function Donut({ rows, ready }: { rows: { name: string; value: number }[]; ready: boolean }) {
  return (
    <div className="h-72 p-5">
      {ready && rows.some((row) => row.value > 0) ? (
        <>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={88}
                  isAnimationActive={false}
                >
                  {rows.map((row, i) => (
                    <Cell key={row.name} fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip cursor={false} formatter={(value: unknown) => money(Number(value))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-[10px]">
            {rows.map((row, i) => (
              <span key={row.name} className="inline-flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: colors[i % colors.length] }}
                />
                {row.name} · {money(row.value)}
              </span>
            ))}
          </div>
        </>
      ) : (
        <Empty>No recorded amounts for this day.</Empty>
      )}
    </div>
  );
}

/** One selected business day, using caller-owned permissions and server configuration. */
export function DailyWorkspaceDashboard({
  ws,
  userId,
  onNavigate,
  allowedTabs,
}: {
  ws: Workspace;
  userId: string;
  onNavigate: (tab: string) => void;
  allowedTabs: string[];
}) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const scope = useInventoryScope(ws, false, false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [payment, setPayment] = useState<DailyPayment | null>(null);
  const [expiryDays, setExpiryDays] = useState("30");
  const revision = ws.access?.revision ?? "";
  const clock = useQuery({
    queryKey: ["daily-dashboard-clock", ws.id, userId, ws.role, revision],
    queryFn: async () => ({
      snapshot: await BusinessHoursService.load(ws.id),
      received: performance.now(),
    }),
    refetchInterval: 60_000,
  });
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const age = clock.data ? Math.max(0, performance.now() - clock.data.received) : 0;
  const now = clock.data ? Date.parse(clock.data.snapshot.server_time) + age : null;
  void tick;
  const period =
    clock.data && now !== null ? dashboardPeriod(clock.data.snapshot, selectedDay, now) : null;
  const policy = dailyCapabilities(ws, scope.branch || null);
  const assigned = workspaceBranchIds(ws);
  const branchIds = scope.branch ? [scope.branch] : assigned;
  const branchKey = JSON.stringify(branchIds);
  const identity = [ws.id, userId, ws.role, revision, branchKey];
  const dayData = useQuery({
    queryKey: ["daily-dashboard", ...identity, period?.start, period?.end],
    queryFn: () => DailyDashboardService.load(ws, userId, scope.branch || null, branchIds, period!),
    enabled: scope.ready && !!period,
    refetchInterval: 30_000,
    retry: false,
  });
  const stock = useQuery({
    queryKey: ["daily-dashboard-stock", ...identity],
    queryFn: async () => {
      const [products, batches] = await Promise.all([
        WorkspaceService.getProducts(ws.id, branchIds),
        WorkspaceService.getBatches(ws.id, branchIds),
      ]);
      return { products, batches };
    },
    enabled: scope.ready && policy.inventory,
    refetchInterval: 60_000,
  });
  const staff = useQuery({
    queryKey: ["daily-dashboard-staff", ...identity],
    queryFn: () => WorkspaceService.getStaff(ws.id),
    enabled: scope.ready && policy.staff && Boolean(dayData.data?.team),
  });
  const shift = useShiftState(ws.id, userId, scope.branch || null);
  const data = dayData.data;
  const sales = (data?.sales ?? []).filter((row) => period && isWithinDay(row.at, period));
  const total = sales.reduce((sum, sale) => sum + sale.total, 0);
  const collected = (data?.payments ?? []).filter((row) => period && isWithinDay(row.at, period));
  const cash = collected
    .filter((row) => row.method === "cash")
    .reduce((sum, row) => sum + row.amount, 0);
  const digital = collected
    .filter((row) => row.method !== "cash")
    .reduce((sum, row) => sum + row.amount, 0);
  const supplier = ws.business_type === "supplier";
  const actualSales = policy.sales && data?.salesAllowed === true;
  const localDay = now !== null && period ? businessDayKey(now, period.timezone) : "";
  const batches = (stock.data?.batches ?? []).map((batch) => ({
    ...batch,
    days_to_expiry: Math.round(
      (Date.parse(`${batch.expiry_date}T12:00:00Z`) - Date.parse(`${localDay}T12:00:00Z`)) /
        86400000,
    ),
  }));
  const inventory = period
    ? inventoryProducts(stock.data?.products ?? [], batches).filter((product) => product.is_active)
    : [];
  const out = inventory.filter((product) => product.stock <= 0);
  const low = inventory.filter(
    (product) =>
      product.stock > 0 && product.min_stock_level > 0 && product.stock <= product.min_stock_level,
  );
  const expiry = batches
    .filter(
      (batch) =>
        batch.quantity > 0 &&
        (expiryDays === "expired"
          ? batch.days_to_expiry < 0
          : batch.days_to_expiry >= 0 && batch.days_to_expiry <= Number(expiryDays)),
    )
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  const names = new Map((staff.data ?? []).map((person) => [person.user_id, person.full_name]));
  const pnames = new Map((stock.data?.products ?? []).map((product) => [product.id, product.name]));
  const activeShifts =
    shift.stale || shift.isError
      ? []
      : (shift.snapshot?.shifts.filter(
          (row) => !row.ended_at && (row.status === "active" || row.status === "on_break"),
        ) ?? []);
  const scheduleTeam = useQuery({
    queryKey: ["shift-schedule-team", ws.id, userId, ws.role, revision, scope.branch || null],
    queryFn: () => ShiftScheduleService.team(ws.id, scope.branch || null),
    enabled: scope.ready && Boolean(data?.team) && hasAnyPermission(ws, "shifts.view"),
    refetchInterval: 30_000,
  });
  const rosterRows = data?.team ? (scheduleTeam.data ?? []) : [];
  const rosterByUser = new Map(rosterRows.map((row) => [row.user_id, row]));
  for (const row of rosterRows) {
    if (!names.has(row.user_id) && row.employee_name) names.set(row.user_id, row.employee_name);
  }
  const rosterUserIds = [
    ...new Set([
      ...activeShifts.map((row) => row.user_id),
      ...rosterRows.map((row) => row.user_id),
    ]),
  ];
  const byUser = dailySalesByUser(sales, data?.team ? rosterUserIds : []);
  const canSeeProfit = Boolean(
    data?.team &&
    data.profitAllowed === true &&
    hasPermission(ws, "prices.buying", scope.branch || null),
  );
  const userName = (id: string, i: number) =>
    id === userId
      ? "You"
      : id === "unassigned"
        ? "Unassigned"
        : names.get(id) || `Staff member ${i + 1}`;
  const format = (at: string, zone = period?.timezone) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(at));
  const dailyProducts = (() => {
    const grouped = new Map<string, { name: string; amount: number }>();
    for (const sale of sales)
      for (const item of sale.items) {
        const row = grouped.get(item.productId) ?? {
          name: item.name || pnames.get(item.productId) || `Product ${grouped.size + 1}`,
          amount: 0,
        };
        row.amount += item.amount;
        grouped.set(item.productId, row);
      }
    return [...grouped.values()].sort((a, b) => b.amount - a.amount).slice(0, 10);
  })();
  const productProfit = dailyProductProfit(canSeeProfit ? sales : [], pnames);
  const hourly = period
    ? dailyTrend(sales, period).map((row) => ({
        ...row,
        instant: Date.parse(row.at),
        hour: new Intl.DateTimeFormat("en-GB", {
          timeZone: period.timezone,
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date(row.at)),
      }))
    : [];
  const methods = new Map<string, number>();
  for (const row of supplier
    ? sales.map((sale) => ({ method: sale.method, amount: sale.total }))
    : collected)
    methods.set(row.method, (methods.get(row.method) ?? 0) + row.amount);
  const shiftAmounts = new Map<string, number>();
  for (const sale of sales) {
    const label = sale.shiftId ? `Shift ${sale.shiftId.slice(0, 6)}` : "No recorded shift";
    shiftAmounts.set(label, (shiftAmounts.get(label) ?? 0) + sale.total);
  }
  const updatedDeliveries = period
    ? (data?.deliveries ?? []).filter((row) => isWithinDay(row.updatedAt, period))
    : [];
  const cards: { label: string; value: string; note: string }[] = [];
  const loaded = !dayData.isPending && !dayData.isError;
  const val = (number: number, currency = false) =>
    !loaded ? "Unavailable" : currency ? money(number) : formatNumber(number);
  if (actualSales) {
    const prefix = data?.team ? "" : "My ";
    cards.push(
      {
        label: `${prefix}Sales for day`,
        value: val(total, true),
        note: supplier
          ? "POS sales and confirmed wholesale orders for this business day"
          : "Recorded sales; refunded bills excluded",
      },
      {
        label: `${prefix}Transactions`,
        value: val(sales.length),
        note: period?.day ?? "",
      },
      {
        label: supplier ? "Customers / buyers" : "Cash received",
        value: val(
          supplier ? new Set(sales.map((row) => row.customerId).filter(Boolean)).size : cash,
          !supplier,
        ),
        note: supplier
          ? "Distinct recorded customers and buyer businesses"
          : "Gross receipts; refunds not deducted",
      },
      {
        label: supplier ? "Average transaction" : "Other payments received",
        value: val(supplier ? (sales.length ? total / sales.length : 0) : digital, true),
        note: supplier ? "Recorded supplier sales average" : "Card, mobile, bank and other methods",
      },
    );
  }
  if (policy.prescriptions && (ws.role === "pharmacist" || !actualSales)) {
    if (actualSales && ws.role === "pharmacist") cards.splice(2, 2);
    cards.push(
      {
        label: "Prescriptions waiting now",
        value: val(data?.prescriptions.pending ?? 0),
        note: "Current pending queue",
      },
      {
        label: "Dispensed for day",
        value: val(data?.prescriptions.dispensed ?? 0),
        note: data?.team ? "Authorized branch scope" : "Your own dispensing only",
      },
    );
  }
  if (policy.inventory && !actualSales) {
    const sv = (n: number) =>
      stock.isPending ? "Loading…" : stock.isSuccess && period ? formatNumber(n) : "Unavailable";
    cards.push(
      { label: "Out of stock now", value: sv(out.length), note: "Current assigned inventory" },
      { label: "Low stock now", value: sv(low.length), note: "Current minimum stock levels" },
      {
        label: "Expiring within 30 days",
        value: sv(
          batches.filter(
            (row) => row.quantity > 0 && row.days_to_expiry >= 0 && row.days_to_expiry <= 30,
          ).length,
        ),
        note: "Current batches",
      },
      {
        label: "Stocked products now",
        value: sv(inventory.length),
        note: "Stock counts are snapshots, not sales totals",
      },
    );
  }
  if (policy.rider) {
    cards.push(
      {
        label: "Assigned on day",
        value: val(
          period
            ? (data?.deliveries ?? []).filter((row) => isWithinDay(row.createdAt, period)).length
            : 0,
        ),
        note: "Your assignments only",
      },
      {
        label: "Delivery updates on day",
        value: val(updatedDeliveries.length),
        note: "Based on last update timestamp",
      },
      {
        label: "Delivered updates",
        value: val(updatedDeliveries.filter((row) => row.status === "delivered").length),
        note: "Delivered records last updated on this day",
      },
      {
        label: "Active assignments now",
        value: val(
          (data?.deliveries ?? []).filter((row) => !["delivered", "cancelled"].includes(row.status))
            .length,
        ),
        note: "Current assigned tasks",
      },
    );
  }
  const allowed = (tab: string) => allowedTabs.includes(tab);
  const quickTabs = [
    ["pos", "Open POS", "sales.pos"],
    ["orders", "Orders", "procurement.view"],
    ["inventory", "Inventory", "inventory.view"],
    ["rx", "Prescriptions", "prescriptions.view"],
    ["deliveries", "Deliveries", "deliveries.view"],
    ["shifts", "My shift", "shifts.view"],
  ].filter(
    ([tab, , permission]) => allowed(tab!) && hasPermission(ws, permission!, scope.branch || null),
  );
  if (!period)
    return (
      <div className="rounded-xl bg-white p-5">
        <h1 className="text-xl font-black">Daily Dashboard</h1>
        <p role={clock.isError ? "alert" : "status"} className="mt-3 text-sm text-slate-500">
          {clock.isError
            ? `Business reporting clock unavailable: ${errorText(clock.error)}`
            : "Loading business reporting clock…"}
        </p>
        {clock.isError && (
          <button className={ghostBtn} onClick={() => clock.refetch()}>
            Retry
          </button>
        )}
      </div>
    );
  return (
    <div className="space-y-4" data-testid="daily-workspace-dashboard">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black">
            {policy.rider
              ? "Delivery Dashboard"
              : supplier
                ? "Supplier Business Insights"
                : ws.role === "cashier"
                  ? "Cashier Dashboard"
                  : ws.role === "inventory_manager"
                    ? "Inventory Dashboard"
                    : ws.role === "pharmacist"
                      ? "Pharmacist Dashboard"
                      : "Pharmacy Dashboard"}
          </h1>
          <p className="mt-1 text-[11px] text-slate-500">
            {supplier
              ? `Dashboard Overview · ${["owner", "admin"].includes(ws.role) ? "Business overview" : "Staff overview"}`
              : "Daily activity"}{" "}
            · {period?.timezone ?? "Loading business clock…"}
            {data && !data.team && actualSales ? " · Your records only" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <InventoryBranchSelect
            branches={scope.branches}
            value={scope.branch}
            onChange={scope.setBranch}
            allowAll={scope.allowAll}
            className={`${inputCls} !w-auto !text-xs`}
          />
          <button
            className={ghostBtn}
            aria-label="Previous day"
            disabled={!period}
            onClick={() => period && setSelectedDay(shiftDay(period.day, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label className="flex items-center gap-2 text-xs">
            <CalendarDays className="h-4 w-4 text-blue-600" />
            <span className="sr-only">Reporting day</span>
            <input
              aria-label="Reporting day"
              type="date"
              className={`${inputCls} !w-auto`}
              value={period?.day ?? ""}
              onChange={(event) => setSelectedDay(event.target.value || null)}
            />
          </label>
          <button
            className={ghostBtn}
            aria-label="Next day"
            disabled={!period}
            onClick={() => period && setSelectedDay(shiftDay(period.day, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button className={ghostBtn} onClick={() => setSelectedDay(null)}>
            Today
          </button>
        </div>
      </header>
      {period && (
        <p className="text-[10px] text-slate-500">
          Data from {format(period.start)} to {format(period.end, period.endTimezone)} (end
          excluded).{" "}
          {supplier
            ? (data?.scopeNote ??
              "Supplier sales use recorded POS timestamps and wholesale confirmation timestamps. Warehouse filters apply to POS and stock.")
            : "Every transaction is counted once within the owner-configured reporting day."}
        </p>
      )}
      {(clock.isError || age > 90000) && (
        <p role="alert" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          Business clock unavailable or stale. Do not treat old data as a live total.{" "}
          {clock.error ? errorText(clock.error) : ""}
        </p>
      )}
      {dayData.isError && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
          Daily activity unavailable: {errorText(dayData.error)}
        </p>
      )}
      {(clock.isPending || dayData.isPending) && (
        <p role="status" className="text-sm text-slate-500">
          Loading authorized daily activity…
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((card) => (
          <section key={card.label} className={`${box} p-4 sm:p-5`}>
            <h2 className="flex items-center gap-2 text-xs text-slate-600">
              <Receipt className="h-4 w-4 text-blue-600" />
              {card.label}
            </h2>
            <p className="mt-4 text-xl font-black">{card.value}</p>
            <p className="mt-2 text-[10px] text-slate-500">{card.note}</p>
          </section>
        ))}
      </div>
      {!actualSales && loaded && (
        <div className={`${box} flex flex-wrap gap-2 p-4`}>
          <span className="w-full text-xs text-slate-500">
            This role does not have access to business-wide sales. Open only your authorized
            modules.
          </span>
          {quickTabs.map(([tab, label]) => (
            <button key={tab} className={ghostBtn} onClick={() => onNavigate(tab!)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {actualSales && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Sales Trends"
              note="Amounts per hour in the selected business day; not a running cumulative total."
              onExport={() => exportRows(`sales-${period?.day}`, hourly)}
            >
              <div className="h-80 p-4">
                {mounted && hourly.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourly} margin={{ top: 20, right: 15, bottom: 15, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="instant"
                        type="number"
                        scale="time"
                        domain={["dataMin", "dataMax"]}
                        tickFormatter={(value) =>
                          new Intl.DateTimeFormat("en-GB", {
                            timeZone: period?.timezone ?? "Africa/Dar_es_Salaam",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(Number(value)))
                        }
                        tick={{ fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={24}
                      />
                      <YAxis
                        tickFormatter={compactAxis}
                        tick={{ fontSize: 10 }}
                        width={55}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={false}
                        formatter={(value: unknown) => money(Number(value))}
                        labelFormatter={(value) =>
                          new Intl.DateTimeFormat("en-GB", {
                            timeZone: period?.timezone ?? "Africa/Dar_es_Salaam",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(Number(value)))
                        }
                      />
                      <Line
                        {...SMOOTH_CHART_LINE}
                        dataKey="amount"
                        name="Sales"
                        stroke="#0753ed"
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty>No recorded sales for this day.</Empty>
                )}
              </div>
            </Panel>
            <Panel
              title={data?.team ? (supplier ? "Sales by Staff" : "Sales by User") : "My Sales"}
              note={`Each order counts as one customer, including walk-ins.${shift.stale || shift.isError ? " Live shift status is unavailable." : ""}`}
              onExport={() =>
                exportRows(
                  `sales-by-user-${period?.day}`,
                  byUser.map((row, i) => ({
                    user: userName(row.id, i),
                    sales: row.total,
                    percent: row.percent,
                    transactions: row.transactions,
                    total_customers: row.customers,
                  })),
                )
              }
            >
              <div className="min-h-80 overflow-x-auto p-4">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="p-3">User name</th>
                      <th>Total sales</th>
                      <th>% of sales</th>
                      <th>Total customers</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byUser.map((row, i) => {
                      const active = activeShifts.find((s) => s.user_id === row.id);
                      const roster = active ? null : rosterBadge(rosterByUser.get(row.id));
                      return (
                        <tr key={row.id} className="border-b border-slate-100">
                          <td className="p-3 font-semibold">
                            {userName(row.id, i)}{" "}
                            {active && (
                              <span className="ml-1 rounded-full bg-green-100 px-1.5 py-1 text-[9px] text-green-800">
                                {active.status === "on_break" ? "On Break Now" : "On Shift Now"}
                              </span>
                            )}
                            {roster && (
                              <span
                                className={`ml-1 rounded-full px-1.5 py-1 text-[9px] ${roster.kind === "leave" ? "bg-accent text-accent-foreground" : roster.kind === "off" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}
                              >
                                {roster.kind === "upcoming"
                                  ? `${roster.text} ${formatRosterInstant(roster.at, roster.timezone)}`
                                  : roster.text}
                              </span>
                            )}
                          </td>
                          <td>{money(row.total)}</td>
                          <td>{row.percent.toFixed(1)}%</td>
                          <td>{row.customers}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!byUser.length && <Empty>No user sales on this day.</Empty>}
              </div>
            </Panel>
          </div>
          <div className={`grid gap-4 ${canSeeProfit ? "lg:grid-cols-2" : ""}`}>
            <Panel
              title="Top 10 Products by Sales"
              note="Recorded sale-item totals for this day, before invoice-level adjustments."
            >
              <div className="h-80 p-4">
                {mounted && dailyProducts.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dailyProducts}
                      layout="vertical"
                      margin={{ left: 5, right: 20 }}
                    >
                      <XAxis type="number" tickFormatter={compactAxis} tick={{ fontSize: 9 }} />
                      <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 9 }} />
                      <Tooltip
                        cursor={false}
                        formatter={(value: unknown) => money(Number(value))}
                      />
                      <Bar
                        maxBarSize={22}
                        dataKey="amount"
                        fill="#062452"
                        radius={[0, 3, 3, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Empty>No product sales recorded for this day.</Empty>
                )}
              </div>
            </Panel>
            {canSeeProfit && (
              <Panel
                title="Top Products by Profit"
                note="Gross profit after invoice discounts, excluding tax, using recorded sale costs; before operating expenses."
                onExport={
                  productProfit.products.length
                    ? () =>
                        exportRows(
                          `product-profit-${period?.day ?? "day"}.csv`,
                          productProfit.products.map((row) => ({
                            Product: row.name,
                            Revenue: row.revenue,
                            "Recorded cost": row.cost,
                            "Gross profit": row.profit,
                          })),
                        )
                    : undefined
                }
              >
                <div className="h-80 p-4">
                  {mounted && productProfit.products.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={productProfit.products}
                        layout="vertical"
                        margin={{ left: 5, right: 20 }}
                      >
                        <XAxis type="number" tickFormatter={compactAxis} tick={{ fontSize: 9 }} />
                        <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 9 }} />
                        <Tooltip
                          cursor={false}
                          formatter={(value: unknown) => money(Number(value))}
                        />
                        <Bar
                          dataKey="profit"
                          name="Gross profit"
                          maxBarSize={22}
                          radius={[0, 3, 3, 0]}
                          isAnimationActive={false}
                        >
                          {productProfit.products.map((row) => (
                            <Cell key={row.id} fill={row.profit < 0 ? "#e11d48" : "#10b981"} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Empty>
                      {productProfit.missingLines
                        ? "Recorded costs are missing for these sales. Profit cannot be calculated from current inventory prices."
                        : "No product sales recorded for this day."}
                    </Empty>
                  )}
                </div>
                {productProfit.incompleteProducts > 0 && (
                  <p className="px-4 pb-4 text-xs text-amber-700">
                    {productProfit.incompleteProducts} product(s) excluded because historical cost
                    snapshots are incomplete.
                  </p>
                )}
              </Panel>
            )}
          </div>
          <Panel
            title={supplier ? "Recent Supplier Sales" : "Recent Payments"}
            note={
              supplier
                ? "Recorded POS sales and confirmed wholesale orders; wholesale confirmations are not a bank payments ledger."
                : "Actual sale payments whose paid timestamp falls within this business day."
            }
            onExport={() =>
              exportRows(
                `payments-${period?.day}`,
                supplier
                  ? sales.map((row) => ({
                      number: row.number,
                      at: row.at,
                      amount: row.total,
                      method: row.method,
                      status: row.status,
                    }))
                  : collected.map((row) => ({
                      number: row.number,
                      at: row.at,
                      amount: row.amount,
                      method: row.method,
                      status: row.status,
                    })),
              )
            }
          >
            <div className="overflow-x-auto p-4">
              <table className="w-full min-w-[580px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="p-3">Date</th>
                    <th>Reference</th>
                    <th>Amount</th>
                    <th>Payment method</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...(supplier
                      ? sales.map((row) => ({
                          id: row.id,
                          saleId: row.id,
                          number: row.number,
                          amount: row.total,
                          at: row.at,
                          method: row.method,
                          status: row.status,
                        }))
                      : collected),
                  ]
                    .sort((a, b) => b.at.localeCompare(a.at))
                    .slice(0, 10)
                    .map((row) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-3">{format(row.at)}</td>
                        <td>{row.number}</td>
                        <td>{money(row.amount)}</td>
                        <td className="capitalize">{row.method.replace(/_/g, " ")}</td>
                        <td>
                          <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px]">
                            {row.status}
                          </span>
                        </td>
                        <td>
                          <button
                            className="inline-flex items-center gap-1 text-blue-600"
                            onClick={() => setPayment(row)}
                          >
                            <Eye className="h-3 w-3" />
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {!(supplier ? sales : collected).length && <Empty>No records for this day.</Empty>}
            </div>
          </Panel>
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title={supplier ? "Sales by Payment Method" : "Sales by Payment Type"}
              note={
                supplier
                  ? "Methods recorded on POS sales and declared on confirmed wholesale orders."
                  : "Actual payment amounts received during the selected day."
              }
            >
              <Donut
                rows={[...methods].map(([name, value]) => ({ name, value }))}
                ready={mounted}
              />
            </Panel>
            <Panel
              title={supplier ? "Sales by Channel" : "Sales by Recorded Shift"}
              note={
                supplier
                  ? "Recorded POS and wholesale sales are counted separately, once each."
                  : "Uses actual linked shift records; no assumed day/night schedule."
              }
            >
              {supplier ? (
                <Donut
                  rows={["pos", "wholesale"].map((source) => ({
                    name: source === "pos" ? "POS" : "Wholesale",
                    value: sales
                      .filter((sale) => (sale.source ?? "wholesale") === source)
                      .reduce((sum, sale) => sum + sale.total, 0),
                  }))}
                  ready={mounted}
                />
              ) : (
                <Donut
                  rows={[...shiftAmounts].map(([name, value]) => ({ name, value }))}
                  ready={mounted}
                />
              )}
            </Panel>
          </div>
        </>
      )}
      {policy.rider && (
        <Panel
          title="My Delivery Updates"
          note="Only deliveries assigned to your account and updated during this day."
        >
          <div className="divide-y divide-slate-100 p-4">
            {updatedDeliveries.map((row) => (
              <div key={row.id} className="flex justify-between gap-3 py-3 text-xs">
                <span>{row.label}</span>
                <span className="capitalize text-slate-500">
                  {row.status} · {format(row.updatedAt)}
                </span>
              </div>
            ))}
            {!updatedDeliveries.length && <Empty>No assigned delivery updates on this day.</Empty>}
          </div>
        </Panel>
      )}
      {policy.inventory && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel
            title="Product Expiry Overview"
            note="Current inventory snapshot, independent of the selected sales date."
          >
            <div className="flex justify-end p-3">
              <select
                aria-label="Expiry period"
                className={`${inputCls} !w-auto !text-xs`}
                value={expiryDays}
                onChange={(event) => setExpiryDays(event.target.value)}
              >
                <option value="30">Next 30 days</option>
                <option value="90">Next 90 days</option>
                <option value="expired">Expired</option>
              </select>
            </div>
            {stock.isPending ? (
              <Empty>Loading inventory…</Empty>
            ) : stock.isError ? (
              <Empty>{errorText(stock.error)}</Empty>
            ) : (
              <div className="max-h-80 overflow-auto p-4">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="p-3">Product</th>
                      <th>Expiry date</th>
                      <th>Quantity</th>
                      <th>Days left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiry.slice(0, 30).map((row) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-3">{row.product_name}</td>
                        <td>{row.expiry_date}</td>
                        <td>{row.quantity}</td>
                        <td>{row.days_to_expiry}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!expiry.length && <Empty>No batches in this expiry period.</Empty>}
              </div>
            )}
          </Panel>
          <Panel
            title="Out of Stock Products"
            note="Current assigned inventory; catalogue-only products are excluded."
          >
            {stock.isPending ? (
              <Empty>Loading inventory…</Empty>
            ) : stock.isError ? (
              <Empty>{errorText(stock.error)}</Empty>
            ) : (
              <div className="max-h-80 overflow-auto p-4">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="p-3">Product name</th>
                      <th>Stock</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {out.slice(0, 30).map((row) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-3">{row.name}</td>
                        <td>{row.stock}</td>
                        <td>
                          {allowed(supplier ? "inventory" : "restock") && (
                            <button
                              className="rounded border border-blue-200 px-2 py-1 text-[10px] text-blue-600"
                              onClick={() => onNavigate(supplier ? "inventory" : "restock")}
                            >
                              Restock
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!out.length && <Empty>No out-of-stock products in this scope.</Empty>}
              </div>
            )}
          </Panel>
        </div>
      )}
      {payment && (
        <Modal
          title={supplier ? "Supplier sale details" : "Payment details"}
          onClose={() => setPayment(null)}
        >
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-bold">Reference</dt>
              <dd>{payment.number}</dd>
            </div>
            <div>
              <dt className="font-bold">Amount</dt>
              <dd>{money(payment.amount)}</dd>
            </div>
            <div>
              <dt className="font-bold">Recorded time</dt>
              <dd>{format(payment.at)}</dd>
            </div>
            <div>
              <dt className="font-bold">Method / status</dt>
              <dd>
                {payment.method} · {payment.status}
              </dd>
            </div>
          </dl>
        </Modal>
      )}
    </div>
  );
}
