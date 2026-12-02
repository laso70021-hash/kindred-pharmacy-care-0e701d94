import { SalesReportShortcuts } from "./FinancialReports";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, Search } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { ProductSalesService } from "@/lib/pharmacy-service";
import {
  productSalesCsv,
  productSalesPeriod,
  productSalesTotals,
  type SalesPeriod,
} from "@/lib/product-sales";
import { localDateAt } from "@/lib/shift-schedule";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import "./sales-page.css";
import { WorkspaceHeaderActions } from "./WorkspaceHeaderActions";

const number = (value: number) =>
  new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(value);
const PAGE_SIZE = 8;

export function SalesTab({ ws }: { ws: Workspace }) {
  const scope = useInventoryScope(ws, false, false);
  const queryClient = useQueryClient();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [date, setDate] = useState(() =>
    localDateAt(new Date().toISOString(), "Africa/Dar_es_Salaam"),
  );
  const [period, setPeriod] = useState<SalesPeriod>("daily");
  const [shiftId, setShiftId] = useState("");
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const range = date ? productSalesPeriod(date, period) : null;
  const queryKey = [...scope.key("product-sales", scope.branch), date, period, shiftId];
  const sales = useQuery({
    queryKey,
    queryFn: () =>
      ProductSalesService.load({
        pharmacyId: ws.id,
        branchId: scope.branch || null,
        date,
        period,
        shiftId: shiftId || null,
      }),
    enabled: scope.ready && Boolean(range),
    refetchInterval: 60_000,
    retry: false,
  });
  const rows = useMemo(
    () =>
      (sales.data?.rows ?? []).filter((row) =>
        row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
      ),
    [sales.data, search],
  );
  const totals = useMemo(() => productSalesTotals(rows), [rows]);
  const profit = sales.data?.canViewProfit === true;
  const loaded = Boolean(sales.data) && !sales.isError;
  const missingCosts = rows.filter((row) => row.cost === null).length;
  const metric = (value: number | null) =>
    !loaded
      ? "—"
      : !profit
        ? "Restricted"
        : value === null
          ? "Cost unavailable"
          : `TZS ${number(value)}`;
  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [date, period, scope.branch, shiftId, search]);
  const changeDate = (next: string) => {
    setDate(next);
    setShiftId("");
  };
  const exportCsv = async () => {
    if (!loaded || !range || exporting || !sales.data?.canExport) return;
    setExporting(true);
    setExportError("");
    try {
      const current = await ProductSalesService.load({
        pharmacyId: ws.id,
        branchId: scope.branch || null,
        date,
        period,
        shiftId: shiftId || null,
        export: true,
      });
      queryClient.setQueryData(queryKey, current);
      const matching = current.rows.filter((row) =>
        row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
      );
      const url = URL.createObjectURL(
        new Blob([productSalesCsv(matching, current.canViewProfit)], {
          type: "text/csv;charset=utf-8",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `sales-by-product-${range.starts_on}-${range.ends_on}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Sales export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="sales-page" aria-label="Sales by Product">
      <WorkspaceHeaderActions>
        <button
          type="button"
          className="sales-control"
          onClick={() => void exportCsv()}
          disabled={
            !loaded || !rows.length || sales.isFetching || !sales.data?.canExport || exporting
          }
        >
          <Download aria-hidden="true" size={15} /> {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </WorkspaceHeaderActions>
      <div className="sales-page-content">
        <SalesReportShortcuts ws={ws} />
        {exportError && (
          <p role="alert" className="sales-error">
            {exportError}
          </p>
        )}
        <div className="sales-page-heading">
          <h1>Sales by Product</h1>
          <InventoryBranchSelect
            branches={scope.branches}
            value={scope.branch}
            onChange={(branch) => {
              scope.setBranch(branch);
              setShiftId("");
            }}
            allowAll={scope.allowAll}
            className="sales-control sales-branch"
          />
        </div>
        <div className="sales-kpis">
          <article className="sales-kpi">
            <span className="sales-kpi-line" />
            <div>
              <h2>Total sales</h2>
              <strong>{loaded ? `TZS ${number(totals.sales)}` : "—"}</strong>
            </div>
          </article>
          <article className="sales-kpi">
            <span className="sales-kpi-line" />
            <div>
              <h2>Cost of goods sold</h2>
              <strong>{metric(totals.cost)}</strong>
            </div>
          </article>
          <article className="sales-kpi sales-profit">
            <span className="sales-kpi-line" />
            <div>
              <h2>Gross profit</h2>
              <strong>{metric(totals.profit)}</strong>
            </div>
          </article>
        </div>
        <div className="sales-filters">
          <div className="sales-periods" role="group" aria-label="Sales period">
            {(["daily", "weekly", "monthly"] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={period === value}
                className={`sales-control ${period === value ? "sales-active" : ""}`}
                onClick={() => {
                  setPeriod(value);
                  setShiftId("");
                }}
              >
                {value[0]!.toUpperCase() + value.slice(1)}
              </button>
            ))}
          </div>
          <div className="sales-date-filters">
            <input
              className="sales-control"
              type="date"
              aria-label="Sales date"
              value={date}
              onChange={(event) => changeDate(event.target.value)}
            />
            <select
              className="sales-control sales-shift"
              aria-label="Sales shift"
              value={shiftId}
              onChange={(event) => setShiftId(event.target.value)}
            >
              <option value="">All shifts</option>
              {(sales.data?.shifts ?? []).map((shift) => (
                <option key={shift.id} value={shift.id}>
                  {shift.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="sales-breakdown-heading">
          <h2>Product sales breakdown</h2>
          <label className="sales-search">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search products"
              placeholder="Search products"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <p className="sales-caption">
          {range ? `${range.starts_on} – ${range.ends_on}` : "Choose a date"} ·{" "}
          {sales.data?.timezone ?? "Africa/Dar_es_Salaam"} · Confirmed sales after discounts,
          excluding tax. Recorded full refunds are excluded.
        </p>
        {sales.isError && (
          <div role="alert" className="sales-error">
            {sales.error instanceof Error ? sales.error.message : "Sales could not be loaded."}{" "}
            <button type="button" onClick={() => void sales.refetch()}>
              Try again
            </button>
          </div>
        )}
        {loaded && (!profit || missingCosts > 0) && (
          <p className="sales-notice">
            {!profit
              ? "Cost and gross profit require authorized access to historical buying costs."
              : `Historical cost unavailable for ${missingCosts} product${missingCosts === 1 ? "" : "s"}. Total cost and gross profit are incomplete; current buying prices are never substituted.`}
          </p>
        )}
        <div className="sales-table-scroll" aria-busy={sales.isFetching}>
          <table className="sales-products-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Units sold</th>
                <th scope="col">Sales (TZS)</th>
                <th scope="col">Cost (TZS)</th>
                <th scope="col">Gross profit (TZS)</th>
              </tr>
            </thead>
            <tbody>
              {!loaded ? (
                <tr>
                  <td colSpan={5} className="sales-empty">
                    {sales.isError
                      ? "Sales unavailable"
                      : !date
                        ? "Choose a reporting date."
                        : "Loading recorded sales…"}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="sales-empty">
                    No recorded product sales match these filters.
                  </td>
                </tr>
              ) : (
                rows.slice(0, visible).map((row) => (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    <td>{number(row.units)}</td>
                    <td>{number(row.sales)}</td>
                    <td>
                      {!profit ? (
                        "Restricted"
                      ) : row.cost === null ? (
                        <span className="sales-unknown">Cost unavailable</span>
                      ) : (
                        number(row.cost)
                      )}
                    </td>
                    <td
                      className={
                        row.profit !== null && row.profit < 0 ? "sales-loss" : "sales-gain"
                      }
                    >
                      {!profit ? (
                        "Restricted"
                      ) : row.profit === null ? (
                        <span className="sales-unknown">Incomplete</span>
                      ) : (
                        number(row.profit)
                      )}
                    </td>
                  </tr>
                ))
              )}
              {loaded && rows.length > visible && (
                <tr>
                  <td colSpan={5} className="sales-more-cell">
                    <div className="sales-load-more">
                      <button
                        type="button"
                        className="sales-control"
                        onClick={() => setVisible((count) => count + PAGE_SIZE)}
                      >
                        Load more <ChevronDown size={14} aria-hidden="true" />
                      </button>
                      <span>
                        {Math.min(visible, rows.length)} of {number(rows.length)} products
                      </span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Totals</th>
                <td>{loaded ? number(totals.units) : "—"}</td>
                <td>{loaded ? number(totals.sales) : "—"}</td>
                <td>
                  {!loaded
                    ? "—"
                    : !profit
                      ? "Restricted"
                      : totals.cost === null
                        ? "Incomplete"
                        : number(totals.cost)}
                </td>
                <td
                  className={
                    totals.profit !== null && totals.profit < 0 ? "sales-loss" : "sales-gain"
                  }
                >
                  {!loaded
                    ? "—"
                    : !profit
                      ? "Restricted"
                      : totals.profit === null
                        ? "Incomplete"
                        : number(totals.profit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        {loaded && (
          <p className="sales-caption">
            Totals and CSV include all {number(rows.length)} matching products, including rows not
            yet displayed. Gross profit is before operating expenses.
          </p>
        )}
      </div>
    </section>
  );
}
