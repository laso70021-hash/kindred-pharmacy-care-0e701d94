import { SMOOTH_CHART_LINE } from "@/lib/chart-style";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  Home,
  ChartNoAxesCombined,
  Users,
  Filter,
  LightbulbOff,
  Linkedin,
  DollarSign,
  ShoppingCart,
  Tags,
  Trophy,
  Medal,
  Maximize2,
  Minimize2,
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { IntelligenceDocument } from "@/lib/sales-intelligence.functions";
import { calculateIntelligence, type ReportMatrixRow } from "@/lib/sales-intelligence";
import "./pdf-report-canvas.css";
const money = (n: number | null) =>
  n == null ? "N/A" : `TZS ${n.toLocaleString("en-TZ", { maximumFractionDigits: 2 })}`;
const number = (n: number | null) =>
  n == null ? "N/A" : n.toLocaleString("en-TZ", { maximumFractionDigits: 2 });
const colors = {
  "light-navy": ["#201e44", "#eef3fa", "#ffffff", "#292579", "#5749f5", "#20ce99"],
  "midnight-blue": ["#201e44", "#14132f", "#1d1a42", "#ffffff", "#5749f5", "#20ce99"],
  "electric-indigo": ["#201e44", "#14132f", "#1d1a42", "#ffffff", "#5749f5", "#20ce99"],
  "graphite-dark": ["#171717", "#252525", "#303030", "#ffffff", "#5b51ee", "#21d19b"],
  "sunset-orange": ["#252525", "#303030", "#3b3b3b", "#ffffff", "#ff9500", "#ad2e36"],
  "turquoise-contrast": ["#252525", "#303030", "#3b3b3b", "#ffffff", "#13c6b5", "#006f75"],
  "purple-gradient": ["#6335ab", "#eff3fb", "#ffffff", "#43236d", "#8951ea", "#21ce99"],
} as const;
export function PdfReportCanvas({
  document,
  initialView = "home",
  changed,
  onApplyDates,
  clean = false,
}: {
  document: IntelligenceDocument;
  initialView?: "home" | "revenue" | "ranking";
  changed: boolean;
  clean?: boolean;
  onApplyDates?: ((from: string, to: string) => Promise<boolean>) | undefined;
}) {
  const [view, setView] = useState(initialView);
  const [dateFrom, setDateFrom] = useState(document.filters.starts_on);
  const [dateTo, setDateTo] = useState(document.filters.ends_on);
  const [applyingDates, setApplyingDates] = useState(false);
  const [dateError, setDateError] = useState("");
  const [presentation, setPresentation] = useState(false);
  const reportElement = useRef<HTMLElement>(null);
  const presentationTrigger = useRef<HTMLButtonElement>(null);
  const exitPresentation = useRef<HTMLButtonElement>(null);
  const ownsFullscreen = useRef(false);
  const fullscreenEntered = useRef(false);
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!ownsFullscreen.current) return;
      if (window.document.fullscreenElement) fullscreenEntered.current = true;
      else if (fullscreenEntered.current) {
        ownsFullscreen.current = false;
        fullscreenEntered.current = false;
        setPresentation(false);
      }
    };
    window.document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => window.document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);
  const togglePresentation = () => {
    if (presentation) {
      setPresentation(false);
      return;
    }
    setPresentation(true);
    const root = window.document.documentElement;
    if (typeof root.requestFullscreen === "function" && !window.document.fullscreenElement) {
      ownsFullscreen.current = true;
      void root.requestFullscreen().catch(() => {
        ownsFullscreen.current = false;
      });
    }
  };
  useEffect(() => {
    if (!presentation) return;
    const body = window.document.body;
    const previousOverflow = body.style.overflow;
    const previousFocus = window.document.activeElement as HTMLElement | null;
    const siblings = Array.from(body.children).filter(
      (element) => !element.contains(reportElement.current),
    );
    const inertStates = siblings.map(
      (element) => [element, element.hasAttribute("inert")] as const,
    );
    siblings.forEach((element) => element.setAttribute("inert", ""));
    body.style.overflow = "hidden";
    reportElement.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPresentation(false);
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        reportElement.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),summary,[tabindex="0"]',
        ) ?? [],
      ).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && window.document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && window.document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.document.addEventListener("keydown", onKey);
    return () => {
      if (ownsFullscreen.current && window.document.fullscreenElement) {
        ownsFullscreen.current = false;
        fullscreenEntered.current = false;
        void window.document.exitFullscreen().catch(() => {});
      }
      body.style.overflow = previousOverflow;
      inertStates.forEach(([element, wasInert]) => {
        if (!wasInert) element.removeAttribute("inert");
      });
      window.document.removeEventListener("keydown", onKey);
      window.requestAnimationFrame(() => {
        (presentationTrigger.current ?? previousFocus)?.focus();
      });
    };
  }, [presentation]);
  const [outer, background, panel, ink, accent, line] = colors[document.theme];
  const [selection, setSelection] = useState<{
    channel?: string | undefined;
    category?: string | undefined;
    group?: string | undefined;
    branch?: string | undefined;
    employee?: string | undefined;
    shift?: string | undefined;
  }>({});
  const [trendKey, setTrendKey] = useState<string | null>(null);
  useEffect(() => {
    setDateFrom(document.filters.starts_on);
    setDateTo(document.filters.ends_on);
    setSelection({});
    setTrendKey(null);
    setDateError("");
  }, [document.id, document.filters.starts_on, document.filters.ends_on]);
  const applyDates = async (from = dateFrom, to = dateTo) => {
    if (!onApplyDates || applyingDates) return;
    if (!from || !to || from > to) {
      setDateError("Choose an end date on or after the start date.");
      return;
    }
    setDateFrom(from);
    setDateTo(to);
    setApplyingDates(true);
    setDateError("");
    try {
      if (!(await onApplyDates(from, to)))
        setDateError("The report could not be updated. Check the date range and try again.");
    } catch {
      setDateError("The report could not be updated. Please try again.");
    } finally {
      setApplyingDates(false);
    }
  };
  const select = (
    dimension: "channel" | "category" | "group" | "branch" | "employee" | "shift",
    id: string,
  ) => {
    setSelection((previous) => ({
      ...previous,
      ...(dimension === "branch"
        ? { employee: undefined, shift: undefined }
        : dimension === "employee"
          ? { shift: undefined }
          : {}),
      [dimension]: previous[dimension] === id ? undefined : id,
    }));
    setTrendKey(null);
  };
  const hasSelection = Boolean(Object.values(selection).some(Boolean));
  const report = useMemo(
    () =>
      hasSelection
        ? calculateIntelligence(document.source, {
            ...document.filters,
            ...(selection.branch ? { branch_id: selection.branch } : {}),
            ...(selection.employee ? { employee_ids: [selection.employee] } : {}),
            ...(selection.shift ? { shift_ids: [selection.shift] } : {}),
            ...(selection.channel ? { channels: [selection.channel] } : {}),
            ...(selection.category ? { category_ids: [selection.category] } : {}),
            ...(selection.group ? { product_groups: [selection.group] } : {}),
          })
        : document.report,
    [document, selection, hasSelection],
  );
  const selectedTrend = report.trend.find((row) => row.key === trendKey);
  const metrics = view === "ranking" ? report.top_three : report.metrics;
  const palette = {
    "--pdf-outer": outer,
    "--pdf-background": background,
    "--pdf-panel": panel,
    "--pdf-ink": ink,
    "--pdf-accent": accent,
    "--pdf-line": line,
  } as CSSProperties;
  const kpis = (
    <div className="pdf-kpis">
      <div>
        <span className="pdf-kpi-icon">
          <DollarSign />
        </span>
        <section>
          <small>REVENUE{view === "ranking" ? " TOP 3" : ""}</small>
          <strong>{money(metrics.revenue)}</strong>
        </section>
      </div>
      <div>
        <span className="pdf-kpi-icon green">
          <ShoppingCart />
        </span>
        <section>
          <small>ORDERS{view === "ranking" ? " TOP 3" : ""}</small>
          <strong>{number(metrics.transactions)}</strong>
        </section>
      </div>
      <div>
        <span className="pdf-kpi-icon cyan">
          <Tags />
        </span>
        <section>
          <small
            className="pdf-medicine-label"
            title="Net classified medicine sales divided by recorded quantity sold. Unclassified items are excluded; historical classification may use linked product/category details."
          >
            Average medicine price{view === "ranking" ? " · TOP 3" : ""}
          </small>
          <strong>{money(metrics.amp)}</strong>
          <span className="pdf-medicine-basis">per classified unit sold</span>
        </section>
      </div>
      <svg className="pdf-banner-art" viewBox="0 0 90 90" aria-hidden="true">
        <rect x="23" y="4" width="38" height="30" rx="3" fill="#fff" />
        <path d="M28 12h15m-15 5h15m-15 5h9" stroke="#bcb9df" strokeWidth="2" />
        <circle cx="51" cy="23" r="7" fill="#514b89" />
        <path d="M51 16v7h7" fill="#aba5e6" />
        <path d="M7 58l42-21 34 32-43 18z" fill="#dad9ee" />
        <path d="M18 58l30-14 25 23-31 14z" fill="white" />
        <path d="M28 63l9-7 10 5 11-5" fill="none" stroke="#7464f7" strokeWidth="4" />
        <circle cx="13" cy="43" r="4" fill="#f8c5bc" />
        <path d="M12 48l-5 18 9 2 7-13M10 67l-4 19m10-18 5 18" stroke="#514b89" strokeWidth="5" />
        <circle cx="78" cy="47" r="4" fill="#f8c5bc" />
        <path d="M77 52l7 19-10 2-5-17m14 16 2 14m-10-13-5 13" stroke="#514b89" strokeWidth="5" />
      </svg>
    </div>
  );
  const nav = (
    <nav className="pdf-home-nav" aria-label="Sales report pages">
      {(["home", "revenue", "ranking"] as const).map((v) => (
        <button key={v} onClick={() => setView(v)} aria-pressed={view === v}>
          {v[0]!.toUpperCase() + v.slice(1)}
        </button>
      ))}
    </nav>
  );
  const canvas = (
    <section
      ref={reportElement}
      className={`pdf-report pdf-theme-${document.theme}${clean ? " pdf-clean" : ""}${presentation ? " pdf-presentation" : ""}`}
      style={palette}
      aria-label="Generated Sales and Ranking Report"
      role={presentation ? "dialog" : undefined}
      aria-modal={presentation ? true : undefined}
      tabIndex={presentation ? -1 : undefined}
    >
      <div className="pdf-presentation-toolbar">
        {presentation && (
          <span>
            {document.source.business.name} · {document.filters.starts_on} —{" "}
            {document.filters.ends_on}
          </span>
        )}
        <button
          ref={presentation ? exitPresentation : presentationTrigger}
          type="button"
          onClick={togglePresentation}
        >
          {presentation ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          {presentation ? "Exit presentation" : "Presentation mode"}
          {presentation && <kbd>Esc</kbd>}
        </button>
        {presentation && hasSelection && (
          <button
            type="button"
            onClick={() => {
              setSelection({});
              setTrendKey(null);
            }}
          >
            Clear chart filters
          </button>
        )}
      </div>
      {hasSelection && (
        <div className="pdf-chart-selection" role="status">
          <span>
            Chart filter:{" "}
            {[
              selection.branch &&
                (document.report.matrix.find((row) => row.id === `branch:${selection.branch}`)
                  ?.name ??
                  "Selected branch"),
              selection.employee &&
                (document.source.staff.find((person) => person.id === selection.employee)?.name ??
                  document.source.shifts.find((shift) => shift.user_id === selection.employee)
                    ?.employee_name ??
                  "Selected employee"),
              selection.shift &&
                (document.source.shifts.find((shift) => shift.id === selection.shift)
                  ?.shift_number ??
                  "Selected shift"),
              selection.channel,
              selection.category &&
                (document.report.categories.find((c) => c.id === selection.category)?.name ??
                  selection.category),
              selection.group,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelection({});
              setTrendKey(null);
            }}
          >
            Clear chart filters
          </button>
        </div>
      )}
      {selectedTrend && (
        <div className="pdf-chart-selection" role="status">
          <span>
            {selectedTrend.key}: {money(selectedTrend.revenue)} ·{" "}
            {number(selectedTrend.transactions)} transactions
          </span>
          <button type="button" onClick={() => setTrendKey(null)}>
            Dismiss chart detail
          </button>
        </div>
      )}
      {changed && (
        <p className="pdf-pending">Filters changed. Generate again to update this result.</p>
      )}
      {view === "home" ? (
        <div
          className="pdf-home"
          style={{
            backgroundImage: "linear-gradient(#0008,#0008),url(/reports/sales-summary-city.png)",
          }}
        >
          {nav}
          <div className="pdf-summary">
            <h2>SUMMARY</h2>
            {kpis}
            <form
              className="pdf-summary-bottom"
              onSubmit={(event) => {
                event.preventDefault();
                const submitted = new FormData(event.currentTarget);
                void applyDates(
                  String(submitted.get("starts_on") ?? ""),
                  String(submitted.get("ends_on") ?? ""),
                );
              }}
            >
              <div>
                <small>Date · {document.source.timezone}</small>
                <div className="pdf-date-values">
                  <input
                    aria-label="Summary start date"
                    name="starts_on"
                    type="date"
                    required
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                    disabled={applyingDates}
                  />
                  <input
                    aria-label="Summary end date"
                    name="ends_on"
                    type="date"
                    required
                    min={dateFrom}
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    disabled={applyingDates}
                  />
                </div>
                <button
                  className="pdf-apply-dates"
                  type="submit"
                  disabled={!onApplyDates || applyingDates}
                >
                  {applyingDates ? "Updating…" : "Apply dates"}
                </button>
                {(dateFrom !== document.filters.starts_on ||
                  dateTo !== document.filters.ends_on) && (
                  <small className="pdf-date-draft">
                    Dates changed — apply to update performance.
                  </small>
                )}
                {dateError && (
                  <small role="alert" className="pdf-date-error">
                    {dateError}
                  </small>
                )}
              </div>
              <button type="button" onClick={() => setView("revenue")}>
                Analyze Report
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="pdf-shell">
          <aside className="pdf-rail">
            <Filter className="pdf-filter-icon" />
            <div className="pdf-rail-main">
              {[
                { id: "home", Icon: Home },
                { id: "revenue", Icon: ChartNoAxesCombined },
                { id: "ranking", Icon: Users },
              ].map(({ id, Icon }) => (
                <button
                  key={id}
                  aria-label={id}
                  aria-pressed={view === id}
                  onClick={() => setView(id as typeof view)}
                >
                  <Icon />
                </button>
              ))}
            </div>
            <LightbulbOff className="pdf-rail-bottom" />
            <Linkedin className="pdf-linkedin" />
          </aside>
          <div className={`pdf-inner ${view === "ranking" ? "pdf-ranking" : ""}`}>
            <div className="pdf-main">
              <h2>{view === "ranking" ? "RANKING" : "SALES DASHBOARD"}</h2>
              {kpis}
              {view === "revenue" ? (
                <div className="pdf-revenue-columns">
                  <div className="pdf-left-plots">
                    <div className="pdf-card pdf-trend">
                      <h3>Revenue and Orders by {report.grouping}</h3>
                      <div className="pdf-legend">
                        <span style={{ color: accent }}>● Revenue</span>
                        <span style={{ color: line }}>● Orders</span>
                      </div>
                      <ResponsiveContainer width="100%" height="85%">
                        <ComposedChart
                          data={report.trend}
                          onClick={(state) => {
                            if (state?.activeLabel != null) setTrendKey(String(state.activeLabel));
                          }}
                          margin={{ left: 0, right: 0, top: 6, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="1 5" opacity={0.3} />
                          <XAxis
                            dataKey="key"
                            tick={{ fontSize: 9, fill: ink }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            yAxisId="revenue"
                            tickFormatter={(v) => number(v)}
                            tick={{ fontSize: 9, fill: ink }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            yAxisId="orders"
                            orientation="right"
                            tick={{ fontSize: 9, fill: ink }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip cursor={false} />
                          <Bar
                            isAnimationActive={false}
                            yAxisId="revenue"
                            dataKey="revenue"
                            fill={accent}
                            cursor="pointer"
                          >
                            {report.trend.map((row) => (
                              <Cell
                                key={row.key}
                                fill={accent}
                                opacity={!trendKey || trendKey === row.key ? 1 : 0.3}
                              />
                            ))}
                          </Bar>
                          <Line
                            {...SMOOTH_CHART_LINE}
                            isAnimationActive={false}
                            yAxisId="orders"
                            dataKey="transactions"
                            stroke={line}
                            strokeWidth={2.5}
                            dot={false}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="pdf-card pdf-matrix">
                      <table>
                        <thead>
                          <tr>
                            <th>Branch / Employee / Shift</th>
                            <th>Revenue</th>
                            <th>Orders</th>
                            <th>AMP</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.matrix.map((row) => (
                            <Matrix
                              key={row.id}
                              row={row}
                              depth={0}
                              max={report.metrics.revenue}
                              selection={selection}
                              onSelect={select}
                            />
                          ))}
                          <tr className="pdf-total">
                            <td>Total</td>
                            <td>{money(report.metrics.revenue)}</td>
                            <td>{number(report.metrics.transactions)}</td>
                            <td>{money(report.metrics.amp)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="pdf-card pdf-groups">
                    <h3>Revenue by ProductGroup</h3>
                    <div className="pdf-group-scroll">
                      {report.groups.map((g) => (
                        <button
                          type="button"
                          className="pdf-group-row"
                          key={g.id}
                          aria-pressed={selection.group === g.id}
                          onClick={() => select("group", g.id)}
                          title={`${g.name}: ${money(g.value)}. Click to filter.`}
                        >
                          <span title={g.name}>{g.name}</span>
                          <div>
                            <i
                              style={{
                                width: `${Math.max(1, (100 * g.value) / Math.max(...report.groups.map((x) => x.value), 1))}%`,
                              }}
                            />
                          </div>
                          <small>{money(g.value)}</small>
                        </button>
                      ))}
                      {!report.groups.length && <p>No recorded product sales.</p>}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pdf-podium">
                  {[1, 0, 2].map((index) => {
                    const p = report.employees[index];
                    return p ? (
                      <div className={`pdf-podium-place place-${index + 1}`} key={p.id}>
                        <button
                          type="button"
                          className="pdf-profile-filter"
                          aria-label={`Filter report by ${p.name}`}
                          aria-pressed={selection.employee === p.id}
                          onClick={() => select("employee", p.id)}
                        >
                          <EmployeeReportAvatar name={p.name} source={p.avatar_url} />
                        </button>
                        <strong className="pdf-place-name">
                          {index === 0 ? "1st" : index === 1 ? "2nd" : "3rd"}
                        </strong>
                        <div className="pdf-podium-block">
                          <button
                            type="button"
                            className="pdf-name-filter"
                            aria-label={`Filter by ranked employee ${p.name}`}
                            aria-pressed={selection.employee === p.id}
                            onClick={() => select("employee", p.id)}
                          >
                            {p.name}
                          </button>
                          <b>{money(p.revenue)}</b>
                          <b>{number(p.contribution)}%</b>
                          {index === 0 ? <Trophy /> : <Medal />}
                        </div>
                      </div>
                    ) : null;
                  })}
                  {!report.employees.length && (
                    <p className="pdf-no-ranking">
                      No actual shift-linked sales qualify for ranking.
                    </p>
                  )}
                </div>
              )}
            </div>
            {view === "revenue" ? (
              <aside className="pdf-card pdf-donuts">
                <Donut
                  title="Revenue by Channel"
                  rows={report.channels}
                  selected={selection.channel}
                  onSelect={(id) => select("channel", id)}
                  colors={[accent, "#7868f8", "#bbb4fb"]}
                  moneyValues
                />
                <Donut
                  title="Orders by ProductCategory"
                  rows={report.categories}
                  selected={selection.category}
                  onSelect={(id) => select("category", id)}
                  colors={[line, "#a4ecd8", "#4fbdab"]}
                />
              </aside>
            ) : (
              <aside className="pdf-ranking-right">
                <div className="pdf-best">
                  {report.employees[0] ? (
                    <>
                      The best Salesperson in this period is <b>{report.employees[0].name}</b>, with{" "}
                      <b>{number(report.employees[0].transactions)}</b> orders and{" "}
                      <b>{money(report.employees[0].revenue)}</b> in Revenue.
                    </>
                  ) : (
                    "No employee has qualifying shift-linked sales in this period."
                  )}
                </div>
                <div className="pdf-card pdf-rank-table">
                  <table aria-label="Employees ranked fourth onward">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Profile / Salesperson</th>
                        <th>Revenue</th>
                        <th>%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.employees.slice(3).map((p) => (
                        <tr key={p.id}>
                          <td>{p.rank}</td>
                          <td>
                            <button
                              type="button"
                              className="pdf-name-filter"
                              aria-label={`Filter report by ${p.name}`}
                              aria-pressed={selection.employee === p.id}
                              onClick={() => select("employee", p.id)}
                            >
                              <EmployeeReportAvatar name={p.name} source={p.avatar_url} small />
                              {p.name}
                            </button>
                          </td>
                          <td
                            className="pdf-data-bar"
                            style={{
                              backgroundImage: `linear-gradient(to right,var(--pdf-accent) ${(100 * p.revenue) / Math.max(report.employees[3]?.revenue ?? 1, 1)}%,transparent 0)`,
                            }}
                          >
                            {money(p.revenue)}
                          </td>
                          <td>{number(p.contribution)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {report.employees.length <= 3 && (
                    <p className="pdf-rank-empty">
                      {report.employees.length
                        ? "No further employees with actual shifts in this selection."
                        : "No ranked employees."}
                    </p>
                  )}
                </div>
              </aside>
            )}
          </div>
        </div>
      )}
      <div className="pdf-caption">
        {document.source.business.name} · {document.filters.starts_on} — {document.filters.ends_on}{" "}
        · {document.source.timezone} · TZS · AMP = net classified medicine sales ÷ recorded medicine
        quantity sold. Ranking uses actual shift-linked sales; unassigned sales:{" "}
        {money(report.unassigned_revenue)}.
      </div>
      {report.warnings.length > 0 && (
        <details className="pdf-coverage">
          <summary>Data coverage and calculation notes</summary>
          {report.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </details>
      )}
    </section>
  );
  return presentation ? createPortal(canvas, window.document.body) : canvas;
}
export function EmployeeReportAvatar({
  name,
  source,
  small = false,
}: {
  name: string;
  source: string | null;
  small?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const url =
    source && (/^https:\/\//i.test(source) || (source.startsWith("/") && !source.startsWith("//")))
      ? source
      : null;
  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  return (
    <span
      className={small ? "pdf-small-avatar" : "pdf-avatar"}
      title={
        !url || failedSource === url
          ? `${name}: no profile photo available`
          : `${name} profile photo`
      }
    >
      {url && failedSource !== url ? (
        <img
          src={url}
          alt={`${name} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(url)}
        />
      ) : (
        <span aria-label={`${name} initials`}>{initials}</span>
      )}
    </span>
  );
}

function Matrix({
  row,
  depth,
  max,
  selection,
  onSelect,
}: {
  row: ReportMatrixRow;
  depth: number;
  max: number;
  selection: {
    branch?: string | undefined;
    employee?: string | undefined;
    shift?: string | undefined;
  };
  onSelect: (dimension: "branch" | "employee" | "shift", id: string) => void;
}) {
  const id = row.id.split(`${row.kind}:`).pop()!;
  const [open, setOpen] = useState(depth === 0);
  return (
    <>
      <tr>
        <td style={{ paddingLeft: depth * 12 + 4 }}>
          {row.children.length > 0 && (
            <button
              type="button"
              aria-label={`${open ? "Collapse" : "Expand"} ${row.name}`}
              onClick={() => setOpen(!open)}
              aria-expanded={open}
            >
              {open ? "⊟" : "⊞"}
            </button>
          )}
          {id !== "unassigned" ? (
            <button
              type="button"
              className="pdf-name-filter"
              aria-label={`Filter by ${row.kind} ${row.name}`}
              aria-pressed={selection[row.kind] === id}
              onClick={() => onSelect(row.kind, id)}
            >
              {row.name}
            </button>
          ) : (
            row.name
          )}
        </td>
        <td
          className="pdf-data-bar"
          style={{
            backgroundImage: `linear-gradient(to right,#7970ee66 ${(100 * row.revenue) / Math.max(max, 1)}%,transparent 0)`,
          }}
        >
          {money(row.revenue)}
        </td>
        <td>{number(row.transactions)}</td>
        <td>{money(row.amp)}</td>
      </tr>
      {open &&
        row.children.map((child) => (
          <Matrix
            key={child.id}
            row={child}
            depth={depth + 1}
            max={row.revenue}
            selection={selection}
            onSelect={onSelect}
          />
        ))}
    </>
  );
}
export function Donut({
  title,
  rows,
  colors,
  moneyValues = false,
  selected,
  onSelect,
}: {
  title: string;
  rows: { id: string; name: string; value: number }[];
  colors: string[];
  moneyValues?: boolean;
  selected?: string | undefined;
  onSelect: (id: string) => void;
}) {
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const percentage = (value: number) => (total > 0 ? (100 * Math.max(0, value)) / total : 0);
  const formatPercent = (value: number) =>
    value > 0 && percentage(value) < 0.1 ? "<0.1%" : `${percentage(value).toFixed(1)}%`;
  const active = rows.find((row) => row.id === selected);
  return (
    <div className="pdf-donut pdf-donut-readable">
      <h3>{title}</h3>
      {total > 0 ? (
        <>
          <div className="pdf-donut-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="58%"
                  outerRadius="90%"
                  paddingAngle={0}
                  stroke="none"
                  label={false}
                  labelLine={false}
                  isAnimationActive={false}
                  onClick={(_, index) => {
                    const row = rows[index];
                    if (row) onSelect(row.id);
                  }}
                  cursor="pointer"
                >
                  {rows.map((row, i) => (
                    <Cell
                      key={row.id}
                      fill={colors[i % colors.length]}
                      opacity={!selected || row.id === selected ? 1 : 0.25}
                    />
                  ))}
                </Pie>
                <Tooltip
                  cursor={false}
                  content={({ active: visible, payload }) => {
                    const row = payload?.[0]?.payload as
                      { name: string; value: number } | undefined;
                    return visible && row ? (
                      <div className="pdf-chart-tooltip">
                        <strong>{row.name}</strong>
                        <div>
                          {moneyValues ? money(row.value) : number(row.value)} ·{" "}
                          {formatPercent(row.value)}
                        </div>
                      </div>
                    ) : null;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pdf-donut-center">
              <strong>{active ? formatPercent(active.value) : "100%"}</strong>
              <span>{active ? "Selected" : "Total"}</span>
            </div>
          </div>
          <div className="pdf-donut-values" aria-label={`${title} values and filters`}>
            {rows.map((row, i) => (
              <button
                type="button"
                key={row.id}
                aria-pressed={selected === row.id}
                onClick={() => onSelect(row.id)}
                title={`${row.name}: ${moneyValues ? money(row.value) : number(row.value)} (${formatPercent(row.value)}). Click again to clear.`}
              >
                <i style={{ background: colors[i % colors.length] }} />
                <span className="pdf-donut-name">{row.name}</span>
                <strong>{formatPercent(row.value)}</strong>
                <span className="pdf-donut-value">
                  {moneyValues ? money(row.value) : number(row.value)}
                </span>
              </button>
            ))}
          </div>
          <span className="pdf-donut-hint">Share of current selection · click again to clear</span>
        </>
      ) : (
        <p className="pdf-empty-donut">No recorded data</p>
      )}
    </div>
  );
}
