import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, FileChartColumnIncreasing } from "lucide-react";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { WorkspaceService } from "@/lib/pharmacy-service";
import {
  OPERATIONAL_REPORTS,
  REPORT_GROUPS,
  buildOperationalReport,
  type ReportGroup,
  type ReportRow,
} from "@/lib/operational-reports";
import { safeReportCsv } from "@/lib/workspace-history";
import { toDayKey } from "@/lib/date-range";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import {
  cardCls,
  Empty,
  Field,
  Modal,
  SectionHeader,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./ws-ui";
const label = (s: string) => s.replaceAll("_", " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
const internal = new Set(["id", "sale_id", "invoice_id", "vendor_id", "branch_id", "product_id"]);
const columnOrder = [
  "date",
  "period",
  "number",
  "invoice",
  "customer",
  "vendor",
  "product",
  "sku",
  "batch",
  "branch",
  "expiry",
  "kind",
  "method",
  "status",
  "quantity",
  "unit_price",
  "unit_cost",
  "gross",
  "discount",
  "tax",
  "net",
  "amount",
  "credit",
  "paid",
  "balance",
  "value",
];
const reportColumns = (rows: ReportRow[]) =>
  [...new Set(rows.flatMap((r) => Object.keys(r)))]
    .filter((key) => !internal.has(key))
    .sort((a, b) => {
      const priority = (key: string) =>
        columnOrder.indexOf(key) < 0 ? columnOrder.length : columnOrder.indexOf(key);
      return priority(a) - priority(b);
    });
export function OperationalReportsTab({
  ws,
  initialGroup,
}: {
  ws: Workspace;
  initialGroup?: ReportGroup;
}) {
  const scope = useInventoryScope(ws, false, false, false, "reports.view");
  const [group, setGroup] = useState<ReportGroup>(initialGroup ?? "sales"),
    [selected, setSelected] = useState(
      () => OPERATIONAL_REPORTS.find((r) => r.group === (initialGroup ?? "sales"))!.id,
    );
  const [from, setFrom] = useState(() => toDayKey(new Date()).slice(0, 8) + "01"),
    [to, setTo] = useState(() => toDayKey(new Date())),
    [subject, setSubject] = useState(""),
    [threshold, setThreshold] = useState(""),
    [page, setPage] = useState(0),
    [preview, setPreview] = useState(false);
  const [request, setRequest] = useState<{ report: string; from: string; to: string } | null>(null);
  const query = useQuery({
    queryKey: scope.key("operational-report", `${scope.branch}:${JSON.stringify(request)}`),
    queryFn: () =>
      WorkspaceService.reportFacts(
        ws.id,
        scope.branch || null,
        request!.report,
        request!.from,
        request!.to,
      ),
    enabled: scope.ready && !!request,
    retry: false,
  });
  const matches =
    request && request.report === selected && request.from === from && request.to === to;
  const report = useMemo(
    () =>
      matches && query.data
        ? buildOperationalReport(selected, query.data, {
            ...(subject ? { subject } : {}),
            ...(threshold !== "" ? { threshold: Number(threshold) } : {}),
          })
        : null,
    [matches, query.data, selected, subject, threshold],
  );
  const choices = useMemo(() => {
    if (!query.data || !matches) return [];
    const map = new Map<string, string>();
    for (const choice of query.data.subjects ?? []) map.set(choice.id, choice.name);
    if (selected === "customer-credit-payment-statement")
      for (const s of query.data.sales) {
        if (s["customer_id"] && s["customer"])
          map.set(String(s["customer_id"]), String(s["customer"]));
      }
    else if (selected === "supplier-statement-report")
      for (const v of query.data.invoices) {
        if (v["vendor_id"] && v["vendor"]) map.set(String(v["vendor_id"]), String(v["vendor"]));
      }
    return [...map]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [query.data, matches, selected]);
  const chooseGroup = (g: ReportGroup) => {
    setGroup(g);
    setSelected(OPERATIONAL_REPORTS.find((r) => r.group === g)!.id);
    setSubject("");
    setPage(0);
  };
  const csv = () => {
    if (!report) return;
    const cols = reportColumns(report.rows);
    const rows = report.rows.map((r) => ({
      ...Object.fromEntries(cols.map((k) => [label(k), r[k]])),
      Report: report.name,
      From: from,
      To: to,
      Scope: scope.branch
        ? scope.branches.find((b) => b.id === scope.branch)?.name
        : "Organization-wide",
      Result: report.complete ? "Complete" : "Has coverage limitations",
      Notes: report.notes.join(" | "),
    }));
    if (!rows.length)
      rows.push({
        Report: report.name,
        From: from,
        To: to,
        Scope: scope.branch || "Organization-wide",
        Result: report.complete ? "No matching records" : "Unavailable or incomplete",
        Notes: report.notes.join(" | "),
      });
    const url = URL.createObjectURL(
      new Blob([safeReportCsv(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = report.id + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="space-y-5">
      <SectionHeader
        title={initialGroup ? label(initialGroup) + " reports" : "Reports catalogue"}
        subtitle="46 reports from canonical AfyaDawa records. Dates include the entire selected local calendar days in Tanzania time."
      />
      {!initialGroup && (
        <nav aria-label="Report groups" className="flex flex-wrap gap-2">
          {(Object.keys(REPORT_GROUPS) as ReportGroup[]).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => chooseGroup(g)}
              className={group === g ? primaryBtn : ghostBtn}
            >
              {label(g)}
            </button>
          ))}
        </nav>
      )}
      <form
        className={`${cardCls} p-4 flex flex-wrap items-end gap-3`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!from || !to || from > to) return;
          setPage(0);
          setSubject("");
          setRequest({ report: selected, from, to });
          if (matches) void query.refetch();
        }}
      >
        <Field label="Report">
          <select
            className={inputCls}
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setSubject("");
              setPage(0);
            }}
          >
            {OPERATIONAL_REPORTS.filter((r) => r.group === group).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Branch">
          <InventoryBranchSelect
            branches={scope.branches}
            value={scope.branch}
            onChange={(id) => {
              scope.setBranch(id);
              setPage(0);
              setSubject("");
            }}
            allowAll={scope.allowAll}
            className={inputCls}
          />
        </Field>
        <Field label="From">
          <input
            required
            type="date"
            className={inputCls}
            value={from}
            max={to || undefined}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To">
          <input
            required
            type="date"
            className={inputCls}
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        {(selected === "stock-above-maximum-level-report" ||
          selected === "stock-below-minimum-level-report") && (
          <Field
            label={
              selected === "stock-above-maximum-level-report"
                ? "Maximum quantity"
                : "Minimum override (blank uses product minimum)"
            }
          >
            <input
              type="number"
              min="0"
              step="1"
              required={selected === "stock-above-maximum-level-report"}
              className={inputCls}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </Field>
        )}
        <button className={primaryBtn} disabled={!scope.ready || query.isFetching}>
          <FileChartColumnIncreasing className="h-4 w-4" />
          {query.isFetching ? "Generating…" : "Generate report"}
        </button>
      </form>
      {matches && query.error && (
        <p role="alert" className="text-sm text-red-700">
          {errorText(query.error)}
        </p>
      )}
      {!request ? (
        <Empty>Choose a report and date range, then generate it.</Empty>
      ) : !matches ? (
        <Empty>Filters changed. Generate the report to apply them.</Empty>
      ) : query.isFetching ? (
        <Empty>Loading verified report records…</Empty>
      ) : (
        report && (
          <>
            {["customer-credit-payment-statement", "supplier-statement-report"].includes(
              selected,
            ) && (
              <Field label={selected === "supplier-statement-report" ? "Vendor" : "Customer"}>
                <select
                  className={`${inputCls} sm:max-w-md`}
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Choose one account</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-lg">{report.name}</h3>
                <p className="text-xs text-slate-500">
                  {report.rows.length} records · {from} to {to} ·{" "}
                  {scope.branch
                    ? scope.branches.find((b) => b.id === scope.branch)?.name
                    : "Organization-wide"}
                </p>
              </div>
              <div className="flex gap-2">
                <button className={ghostBtn} onClick={() => setPreview(true)}>
                  <Eye className="h-4 w-4" />
                  Preview
                </button>
                {hasPermission(ws, "reports.export", scope.branch || null) && (
                  <button className={ghostBtn} onClick={csv}>
                    <Download className="h-4 w-4" />
                    Export CSV
                  </button>
                )}
              </div>
            </div>
            {Object.keys(report.totals).length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {Object.entries(report.totals).map(([key, value]) => (
                  <div key={key} className={`${cardCls} p-4`}>
                    <p className="text-xs text-slate-500">{label(key)}</p>
                    <strong className="text-lg">
                      {value == null ? "Unavailable" : formatNumber(value)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
            {!report.complete && (
              <p
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                This report has coverage limitations. Read the notes before using the figures.
              </p>
            )}
            <ReportTable rows={report.rows} page={page} onPage={setPage} />
            <ul className="space-y-2 text-xs text-slate-500">
              {report.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            {preview && (
              <Modal title="Report preview" onClose={() => setPreview(false)} contained>
                <div className="overflow-auto p-5 space-y-4">
                  <img src={BRAND.logoUrl} alt="Afyadawa" className="h-8 w-auto" />
                  <h3 className="font-black">
                    {ws.name} · {report.name}
                  </h3>
                  <p className="text-xs">
                    {from} to {to} · Tanzania time
                  </p>
                  {!report.complete && (
                    <p className="text-sm text-amber-800">Coverage limitations apply.</p>
                  )}
                  <ReportTable rows={report.rows} page={page} onPage={setPage} />
                  {report.notes.map((note) => (
                    <p key={note} className="text-xs text-slate-500">
                      {note}
                    </p>
                  ))}
                </div>
                <footer className="shrink-0 border-t p-4">
                  <button className={ghostBtn} onClick={() => setPreview(false)}>
                    Close preview
                  </button>
                </footer>
              </Modal>
            )}
          </>
        )
      )}
    </div>
  );
}
function ReportTable({
  rows,
  page,
  onPage,
}: {
  rows: ReportRow[];
  page: number;
  onPage: (p: number) => void;
}) {
  const keys = reportColumns(rows),
    size = 100;
  return (
    <div className={`${cardCls} overflow-hidden`}>
      <div className="overflow-auto max-h-[65dvh]">
        {!rows.length ? (
          <Empty>No report rows are available for this selection. Check the coverage notes.</Empty>
        ) : (
          <table className="w-full min-w-[650px] text-left text-xs">
            <thead>
              <tr className="border-b">
                {keys.map((key) => (
                  <th
                    className={`p-3 whitespace-nowrap ${rows.some((r) => typeof r[key] === "number") ? "text-right" : ""}`}
                    key={key}
                  >
                    {label(key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * size, (page + 1) * size).map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  {keys.map((key) => (
                    <td
                      className={`p-3 ${typeof r[key] === "number" ? "text-right tabular-nums" : ""}`}
                      key={key}
                    >
                      {r[key] == null
                        ? "—"
                        : typeof r[key] === "number"
                          ? formatNumber(r[key])
                          : String(r[key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {rows.length > size && (
        <div className="flex items-center justify-between gap-3 border-t p-3 text-xs">
          <button
            className={ghostBtn}
            disabled={!page}
            onClick={() => onPage(Math.max(0, page - 1))}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {Math.ceil(rows.length / size)}
          </span>
          <button
            className={ghostBtn}
            disabled={(page + 1) * size >= rows.length}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
