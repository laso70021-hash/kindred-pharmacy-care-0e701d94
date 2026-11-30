import { useState } from "react";
import { PdfReportCanvas } from "./PdfReportCanvas";
import { BarChart3, Trophy, Clock, FileBarChart, Play } from "lucide-react";
import {
  generateIntelligenceReport,
  listIntelligenceReports,
  loadIntelligenceReport,
  type ArchivedIntelligenceReport,
  type IntelligenceDocument,
} from "@/lib/sales-intelligence.functions";
import {
  REPORT_THEMES,
  type ReportTheme,
  type IntelligenceFilters,
} from "@/lib/sales-intelligence";
import type { Workspace, WsBranch } from "@/lib/pharmacy-types";
import { Field, inputCls, primaryBtn, errorText } from "./ws-ui";

const themes: Record<
  ReportTheme,
  { name: string; outer: string; canvas: string; panel: string; ink: string; accent: string }
> = {
  "light-navy": {
    name: "Light Purple",
    outer: "#292253",
    canvas: "#f3f1fc",
    panel: "#ffffff",
    ink: "#171332",
    accent: "#7046f5",
  },
  "midnight-blue": {
    name: "Midnight Purple",
    outer: "#111028",
    canvas: "#191632",
    panel: "#242044",
    ink: "#f4f1ff",
    accent: "#9c7aff",
  },
  "electric-indigo": {
    name: "Electric Indigo",
    outer: "#19113d",
    canvas: "#241951",
    panel: "#302166",
    ink: "#ffffff",
    accent: "#8e6bff",
  },
  "graphite-dark": {
    name: "Charcoal",
    outer: "#161719",
    canvas: "#25262a",
    panel: "#303136",
    ink: "#f4f4f5",
    accent: "#b1a5fa",
  },
  "sunset-orange": {
    name: "Orange",
    outer: "#282325",
    canvas: "#302b2e",
    panel: "#3c3437",
    ink: "#fff4e8",
    accent: "#ff991d",
  },
  "turquoise-contrast": {
    name: "Teal",
    outer: "#173335",
    canvas: "#204245",
    panel: "#285156",
    ink: "#efffff",
    accent: "#29d4c3",
  },
  "purple-gradient": {
    name: "Violet",
    outer: "#573194",
    canvas: "#f2ecff",
    panel: "#ffffff",
    ink: "#261441",
    accent: "#914eed",
  },
};
const types = [
  {
    id: "sales",
    name: "Sales Report",
    detail: "Net sales, transactions and product performance.",
    icon: BarChart3,
  },
  {
    id: "revenue",
    name: "Revenue Report",
    detail: "Revenue trends by branch, employee and shift.",
    icon: FileBarChart,
  },
  {
    id: "ranking",
    name: "Sales & Employee Ranking",
    detail: "Rank employees using sales linked to actual shifts.",
    icon: Trophy,
  },
  {
    id: "shift",
    name: "Shift Management Report",
    detail: "Actual shift attendance and recorded sales.",
    icon: Clock,
  },
] as const;
export function ReportsCenter({
  ws,
  branches,
  initialDate,
  initialEndDate,
  initialBranch,
}: {
  ws: Workspace;
  branches: WsBranch[];
  initialDate: string;
  initialEndDate?: string;
  initialBranch: string;
}) {
  const [type, setType] = useState<(typeof types)[number]["id"]>("ranking");
  const [theme, setTheme] = useState<ReportTheme>("light-navy");
  const [from, setFrom] = useState(initialDate);
  const [to, setTo] = useState(initialEndDate ?? initialDate);
  const [branch, setBranch] = useState(initialBranch);
  const [employee, setEmployee] = useState("");
  const [shift, setShift] = useState("");
  const [metric, setMetric] = useState<IntelligenceFilters["ranking_metric"]>("revenue");
  const [document, setDocument] = useState<IntelligenceDocument | null>(null);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archive, setArchive] = useState<ArchivedIntelligenceReport[]>([]);
  const [archiveOffset, setArchiveOffset] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const change = () => {
    setChanged(true);
    setError("");
  };
  const generate = async (dates?: { from: string; to: string }): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const result = await generateIntelligenceReport({
        data: {
          pharmacyId: ws.id,
          filters: {
            starts_on: dates?.from ?? from,
            ends_on: dates?.to ?? to,
            branch_id: branch || null,
            ...(employee ? { employee_ids: [employee] } : {}),
            ...(shift ? { shift_ids: [shift] } : {}),
            ranking_metric: metric,
          },
          theme,
          kind: type === "shift" ? "shift" : "sales-ranking",
          requestId: crypto.randomUUID(),
        },
      });
      setDocument(result);
      setCanvasOpen(true);
      setChanged(false);
      if (dates) {
        setFrom(dates.from);
        setTo(dates.to);
      }
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const openArchive = async (offset = 0) => {
    setBusy(true);
    setError("");
    setArchiveOpen(true);
    setCanvasOpen(false);
    try {
      setArchive(await listIntelligenceReports({ data: { pharmacyId: ws.id, offset } }));
      setArchiveOffset(offset);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const reopen = async (id: string) => {
    setBusy(true);
    setError("");
    try {
      const saved = await loadIntelligenceReport({ data: { id, export: false } });
      setDocument(saved);
      setTheme(saved.theme);
      setType(saved.kind === "shift" ? "shift" : "sales");
      setFrom(saved.filters.starts_on);
      setTo(saved.filters.ends_on);
      setBranch(saved.filters.branch_id ?? "");
      setEmployee(saved.filters.employee_ids?.[0] ?? "");
      setShift(saved.filters.shift_ids?.[0] ?? "");
      setMetric(saved.filters.ranking_metric ?? "revenue");
      setCanvasOpen(true);
      setChanged(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const download = async () => {
    if (!document || exporting) return;
    setExporting(true);
    setError("");
    try {
      const authorized = await loadIntelligenceReport({ data: { id: document.id, export: true } });
      const { downloadIntelligencePdf } = await import("./download-intelligence-pdf");
      await downloadIntelligencePdf(authorized);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setExporting(false);
    }
  };
  if (document && canvasOpen)
    return (
      <div className="report-workspace-canvas" aria-label="Report canvas workspace">
        <details className="report-canvas-menu">
          <summary>Report actions</summary>
          <div className="report-canvas-actions">
            <button onClick={() => setCanvasOpen(false)}>Back to reports</button>
            <button onClick={() => void download()} disabled={exporting}>
              {exporting ? "Preparing PDF…" : "Download PDF"}
            </button>
            <button onClick={() => void openArchive()}>Report archive</button>
          </div>
        </details>
        {error && (
          <p role="alert" className="report-canvas-error">
            {error}
          </p>
        )}
        <PdfReportCanvas
          key={ws.id}
          document={document}
          initialView={type === "ranking" ? "ranking" : type === "sales" ? "home" : "revenue"}
          clean
          changed={changed}
          onApplyDates={(from, to) => generate({ from, to })}
        />
      </div>
    );
  return (
    <section className="space-y-4" aria-label="Reports Center">
      <div>
        <h2 className="text-xl font-black text-slate-900">Reports Center</h2>
        <p className="text-sm text-slate-500">
          Generate business reports from authorized records. Employee rankings use actual
          shift-linked sales. Explore interactive charts, compare performance, present full-screen
          and download a three-page PDF.
        </p>
      </div>
      <button
        className="text-sm font-bold text-violet-700 underline"
        onClick={() => void openArchive()}
        disabled={busy}
      >
        Report archive
      </button>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 content-start">
          {types.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setType(item.id);
                change();
              }}
              aria-pressed={type === item.id}
              className={`rounded-xl border p-5 text-left shadow-sm ${type === item.id ? "border-violet-500 bg-violet-50" : "border-slate-200 bg-white"}`}
            >
              <item.icon className="mb-3 h-6 w-6 text-violet-600" />
              <strong className="block text-sm text-slate-900">{item.name}</strong>
              <span className="mt-1 block text-xs text-slate-500">{item.detail}</span>
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const submitted = new FormData(e.currentTarget);
            void generate({
              from: String(submitted.get("starts_on") ?? from),
              to: String(submitted.get("ends_on") ?? to),
            });
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-12 [&>label]:xl:col-span-2 rounded-xl border border-slate-200 bg-white p-4 items-end"
        >
          <h3 className="text-sm font-black sm:col-span-2 lg:col-span-3 xl:col-span-12">
            Generate Report
          </h3>
          <Field label="Branch">
            <select
              className={inputCls}
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setEmployee("");
                setShift("");
                change();
              }}
            >
              <option value="">All permitted branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Employee">
            <select
              className={inputCls}
              value={employee}
              onChange={(e) => {
                setEmployee(e.target.value);
                setShift("");
                change();
              }}
            >
              <option value="">All employees</option>
              {document?.source.staff.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Actual shift">
            <select
              className={inputCls}
              value={shift}
              onChange={(e) => {
                setShift(e.target.value);
                change();
              }}
            >
              <option value="">All actual shifts</option>
              {document?.source.shifts
                .filter(
                  (s) =>
                    (!employee || s.user_id === employee) && (!branch || s.branch_id === branch),
                )
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.employee_name} · {s.started_at.slice(0, 10)} ·{" "}
                    {s.shift_number ?? s.id.slice(0, 8)}
                  </option>
                ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-2 xl:col-span-4">
            <Field label="From">
              <input
                className={inputCls}
                type="date"
                required
                value={from}
                name="starts_on"
                onChange={(e) => {
                  setFrom(e.target.value);
                  change();
                }}
              />
            </Field>
            <Field label="To">
              <input
                className={inputCls}
                type="date"
                required
                min={from}
                value={to}
                name="ends_on"
                onChange={(e) => {
                  setTo(e.target.value);
                  change();
                }}
              />
            </Field>
          </div>
          <Field label="Rank by">
            <select
              className={inputCls}
              value={metric}
              onChange={(e) => {
                setMetric(e.target.value as IntelligenceFilters["ranking_metric"]);
                change();
              }}
            >
              <option value="revenue">Net sales</option>
              <option value="transactions">Transactions</option>
              <option value="revenue_per_hour">Sales per worked hour</option>
              <option value="amp">Average medicine price (AMP)</option>
              <option value="atv">Average transaction value</option>
            </select>
          </Field>
          <fieldset className="sm:col-span-2 lg:col-span-3 xl:col-span-10">
            <legend className="mb-2 text-xs font-bold">Report theme</legend>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {REPORT_THEMES.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={theme === key}
                  onClick={() => {
                    setTheme(key);
                    change();
                  }}
                  className={`rounded-lg border-2 p-2 text-[10px] ${theme === key ? "border-violet-500" : "border-transparent"}`}
                >
                  <span
                    className="mb-1 block h-7 rounded"
                    style={{
                      background: `linear-gradient(120deg,${themes[key].outer},${themes[key].accent})`,
                    }}
                  />
                  {themes[key].name}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            type="submit"
            className={`${primaryBtn} w-full justify-center !bg-violet-600 xl:col-span-2`}
            disabled={busy}
          >
            <Play className="h-4 w-4" />
            {busy ? "Generating…" : "Generate Report"}
          </button>
        </form>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </p>
      )}
      {archiveOpen && (
        <section
          aria-label="Saved report archive"
          className="rounded-xl border bg-white p-4 space-y-3"
        >
          <h3 className="font-bold">Report archive</h3>
          <p className="text-xs text-slate-500">
            Saved generation dates and filters. Opening a report checks your current access and
            excludes later transactions; corrections to existing records may be reflected.
          </p>
          {!archive.length && !busy && <p>No saved reports on this page.</p>}
          {archive.map((row) => (
            <button
              key={row.id}
              disabled={busy}
              onClick={() => void reopen(row.id)}
              className="block w-full rounded-lg border p-3 text-left hover:bg-violet-50"
            >
              <strong>{row.kind === "shift" ? "Shift Management" : "Sales & Ranking"}</strong> ·{" "}
              {row.filters.starts_on} — {row.filters.ends_on}
              <span className="block text-xs text-slate-500">
                {new Date(row.created_at).toLocaleString()} · {themes[row.theme]?.name ?? row.theme}
              </span>
            </button>
          ))}
          <div className="flex gap-3">
            <button
              disabled={busy || archiveOffset === 0}
              onClick={() => void openArchive(Math.max(0, archiveOffset - 25))}
            >
              Previous
            </button>
            <button
              disabled={busy || archive.length < 25}
              onClick={() => void openArchive(archiveOffset + 25)}
            >
              Next
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
