import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileUp, Download, Save, ArrowRight, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { hasPermission } from "@/lib/access";
import type { Workspace } from "@/lib/pharmacy-types";
import { DataMapBusinessService } from "@/lib/pharmacy-service";
import { readCovloDocument, DOCUMENT_ACCEPT } from "@/lib/covlo-document-reader";
import { readCovloLegacyDoc, documentReviewAction } from "@/lib/covlo-document.functions";
import {
  beginBusinessDocument,
  analyzeBusinessSection,
  correctBusinessDocument,
  archiveBusinessDocument,
  inspectBusinessDocument,
  analyzeBusinessInsights,
  setBusinessDocumentStatus,
  type BusinessReview,
} from "@/lib/datamap-business.functions";
import {
  BUSINESS_DESTINATIONS,
  BUSINESS_DOCUMENT_TYPES,
  DOCUMENT_PROCESSING_LABELS,
  businessDocumentAnalysis,
  businessDocumentCsv,
  type BusinessDocumentAnalysis,
  type BusinessDocumentStatus,
} from "@/lib/datamap-business";
import { Field, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";

export function DataMapBusinessCanvas({
  ws,
  initialFile,
}: {
  ws: Workspace;
  initialFile?: File | undefined;
}) {
  const { user } = useAuth(),
    qc = useQueryClient(),
    alive = useRef(true),
    started = useRef(false);
  const activeReview = useRef<BusinessReview | null>(null);
  const persistStatus = useServerFn(setBusinessDocumentStatus);
  const branch = ws.active_branch_id;
  const begin = useServerFn(beginBusinessDocument),
    analyze = useServerFn(analyzeBusinessSection),
    correct = useServerFn(correctBusinessDocument),
    archive = useServerFn(archiveBusinessDocument),
    inspect = useServerFn(inspectBusinessDocument),
    insights = useServerFn(analyzeBusinessInsights);
  const [review, setReview] = useState<BusinessReview | null>(null),
    [working, setWorking] = useState<BusinessDocumentAnalysis | null>(null);
  const [status, setStatus] = useState<BusinessDocumentStatus>("uploaded"),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const [dirty, setDirty] = useState(false),
    [reason, setReason] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [scopeConfirmed, setScopeConfirmed] = useState(false),
    [organization, setOrganization] = useState(false);
  const [inspection, setInspection] = useState<Awaited<
      ReturnType<typeof inspectBusinessDocument>
    > | null>(null),
    [advice, setAdvice] = useState<Awaited<ReturnType<typeof analyzeBusinessInsights>> | null>(
      null,
    ),
    [page, setPage] = useState(0),
    [savedId, setSavedId] = useState("");
  const key = ["datamap-business", user?.id, ws.id, branch, ws.access?.revision];
  const reviews = useQuery({
    queryKey: [...key, "reviews"],
    queryFn: () => DataMapBusinessService.reviews(ws.id, branch!),
    enabled: !!branch && !!user,
    retry: false,
  });
  const archives = useQuery({
    queryKey: [...key, "archive"],
    queryFn: () => DataMapBusinessService.archives(ws.id, branch),
    enabled: !!branch && !!user,
    retry: false,
  });
  const versions = useQuery({
    queryKey: [...key, "versions", review?.id, review?.business_revision],
    queryFn: () => DataMapBusinessService.versions(review!.id),
    enabled: !!review?.id,
    retry: false,
  });
  const canEdit = hasPermission(ws, "documents.edit", branch ?? null, true);
  const canExport = hasPermission(ws, "documents.export", branch ?? null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const reset = () => {
    setError("");
    setInspection(null);
    setAdvice(null);
    setDirty(false);
    setConfirmed(false);
    setScopeConfirmed(false);
    setReason("");
    setPage(0);
    setSavedId("");
  };
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["datamap-business"] });
  };
  const process = async (file: File) => {
    if (!branch || busy) return;
    setBusy(true);
    reset();
    activeReview.current = null;
    setReview(null);
    setWorking(null);
    setStatus("uploaded");
    setProgress(`Reading ${file.name}`);
    try {
      const document = await readCovloDocument(file, {
        progress: (message) => {
          if (alive.current) setProgress(message);
        },
        legacyDoc: (base64) =>
          readCovloLegacyDoc({
            data: { pharmacyId: ws.id, branchId: branch, kind: "general", base64 },
          }),
      });
      if (!alive.current) return;
      let current = await begin({
        data: {
          pharmacyId: ws.id,
          branchId: branch,
          kind: "general",
          name: document.name.slice(0, 120),
          fingerprint: document.fingerprint,
          chunks: document.chunks.length,
          sources: document.sourceCount,
          mime: file.type || "application/octet-stream",
        },
      });
      if (!alive.current) return;
      activeReview.current = current;
      setReview(current);
      setProgress("Preserving private original document…");
      if (
        current.business_payload.working &&
        current.business_payload.sections.length === current.expected_chunks
      ) {
        setWorking(current.business_payload.working);
        setStatus(current.status === "committed" ? "duplicate" : "review");
        setProgress(
          current.status === "committed"
            ? "Duplicate detected. The existing historical document was reopened; no additional records or AI requests were created."
            : "Existing complete extraction reopened. No additional AI request was made.",
        );
        refresh();
        return;
      }
      await DataMapBusinessService.uploadOriginal(current, file);
      if (!alive.current) return;
      setStatus("analyzing");
      await persistStatus({
        data: {
          reviewId: current.id,
          expected: current.business_revision,
          status: "analyzing",
          message: "Original preserved; analyzing document sections",
        },
      });
      for (const [index, chunk] of document.chunks.entries()) {
        if (!alive.current) return;
        activeReview.current = current;
        setProgress(`Analyzing ${file.name} · section ${index + 1} of ${document.chunks.length}`);
        current = await analyze({
          data: { reviewId: current.id, expected: current.business_revision, index, ...chunk },
        });
        if (!alive.current) return;
        activeReview.current = current;
        setReview(current);
        setWorking(current.business_payload.working);
      }
      setStatus("classified");
      setProgress(
        "Successfully classified. Review the extracted information and recommended destination.",
      );
      const result = await inspect({
        data: { reviewId: current.id, scopeConfirmed: false, organization: false },
      });
      if (!alive.current) return;
      const nextStatus = result.duplicate
        ? "duplicate"
        : ["sales_report", "financial_report"].includes(
              current.business_payload.working!.document_type,
            ) &&
            (!current.business_payload.working!.reporting_period.starts_on ||
              !current.business_payload.working!.reporting_period.ends_on)
          ? "missing_information"
          : "destination_recommended";
      setInspection(result);
      setStatus(nextStatus);
      await persistStatus({
        data: {
          reviewId: current.id,
          expected: current.business_revision,
          status: nextStatus,
          message:
            "Document classified; review the extracted information and recommended destination",
        },
      });
      refresh();
    } catch (e) {
      if (alive.current) {
        const message = errorText(e);
        const nextStatus = /permission|access denied|not allow|allowance|quota|subscription/i.test(
          message,
        )
          ? "permission_restricted"
          : /unsupported|file type|file format/i.test(message)
            ? "unsupported"
            : "failed";
        setError(message);
        setStatus(nextStatus);
        setProgress(
          "Originals and saved extraction revisions remain available. No operational records were created.",
        );
        if (activeReview.current)
          await persistStatus({
            data: {
              reviewId: activeReview.current.id,
              expected: activeReview.current.business_revision,
              status: nextStatus,
              message: message.slice(0, 500),
            },
          }).catch(() => {});
        refresh();
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  useEffect(() => {
    if (initialFile && !started.current) {
      started.current = true;
      void process(initialFile);
    }
  }, [initialFile]);
  const edit = (next: BusinessDocumentAnalysis) => {
    setWorking(next);
    setDirty(true);
    setConfirmed(false);
    setInspection(null);
    setAdvice(null);
  };
  const run = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      if (alive.current) {
        setError(errorText(e));
        if (/permission|access denied|not allow/i.test(errorText(e)))
          setStatus("permission_restricted");
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const saveCorrections = async () => {
    if (!review || !working || !reason.trim())
      throw new Error("Describe the corrections before saving");
    const updated = await correct({
      data: {
        reviewId: review.id,
        expected: review.business_revision,
        working: businessDocumentAnalysis.parse(working),
        reason,
      },
    });
    if (!alive.current) return;
    setReview(updated);
    setWorking(updated.business_payload.working);
    setDirty(false);
    setStatus("review");
    setReason("");
    refresh();
  };
  const destination = working ? BUSINESS_DESTINATIONS[working.document_type] : null;
  const destinationPermission = working
    ? (
        {
          sales_report: "reports.analytics",
          financial_report: "reports.analytics",
          stock_valuation: "inventory.view",
          inventory: "inventory.view",
          purchase_order: "procurement.view",
          invoice: "documents.view",
          expense: "expenses.manage",
          prescription: "prescriptions.view",
          employee_document: "staff.view",
          other: "documents.view",
        } as const
      )[working.document_type]
    : "documents.view";
  const fields =
    working?.records.flatMap((row, rowIndex) =>
      row.fields.map((field, fieldIndex) => ({ row, rowIndex, field, fieldIndex })),
    ) ?? [];
  const exportCsv = async () => {
    if (!review || !working) return;
    await documentReviewAction({ data: { reviewId: review.id, action: "export" } });
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", businessDocumentCsv(working)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${review.file_name}.extracted.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="space-y-4" aria-label="DataMap business document canvas">
      <header className="rounded-2xl border bg-white p-4 space-y-3">
        <h2 className="text-xl font-bold">DataMap document canvas</h2>
        <p className="text-sm text-slate-600">
          Classify, extract and review business documents. Historical reports are saved separately
          and never create sales transactions or stock receipts.
        </p>
        <label className="inline-flex items-center gap-2 text-sm font-semibold">
          <FileUp className="size-4" />
          Upload Excel, CSV, PDF, Word or images
          <input
            aria-label="Upload business documents"
            type="file"
            accept={DOCUMENT_ACCEPT}
            disabled={
              busy || !branch || !hasPermission(ws, "documents.upload", branch ?? null, true)
            }
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void process(file);
            }}
          />
        </label>
        {!branch && <p role="alert">Select an authorized branch before uploading.</p>}
        <p role="status" className="flex items-center gap-2 text-sm">
          {busy && <Loader2 className="size-4 animate-spin" />}
          <b>{DOCUMENT_PROCESSING_LABELS[status]}</b>
          {progress && <span>· {progress}</span>}
        </p>
        {error && (
          <p role="alert" className="text-sm text-rose-700">
            {error}
          </p>
        )}
      </header>
      {(reviews.error || archives.error) && (
        <p role="alert" className="text-sm text-rose-700">
          Document history unavailable: {errorText(reviews.error ?? archives.error)}
        </p>
      )}
      {!!reviews.data?.length && (
        <label className="block text-sm">
          Recent document reviews
          <select
            className={inputCls}
            aria-label="Open document review"
            disabled={busy}
            value={review?.id ?? ""}
            onChange={(e) => {
              const next = reviews.data.find((r) => r.id === e.target.value);
              if (!next) return;
              reset();
              setReview(next);
              setWorking(next.business_payload?.working ?? null);
              setStatus((next.business_status as BusinessDocumentStatus) || "review");
            }}
          >
            <option value="">Choose a saved review</option>
            {reviews.data.map((r) => (
              <option key={r.id} value={r.id}>
                {r.file_name} ·{" "}
                {DOCUMENT_PROCESSING_LABELS[r.business_status as BusinessDocumentStatus] ??
                  r.business_status}
              </option>
            ))}
          </select>
        </label>
      )}
      {review && working && (
        <>
          <div className="rounded-2xl border bg-white p-4 space-y-3">
            <h3 className="font-bold">{review.file_name}</h3>
            <p className="text-xs text-slate-500">
              Actual business: {ws.name} · Branch ID: {review.branch_id}
            </p>
            <p className="text-sm">{working.summary}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Document classification">
                <select
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.document_type}
                  onChange={(e) =>
                    edit({
                      ...working,
                      document_type: e.target.value as BusinessDocumentAnalysis["document_type"],
                    })
                  }
                >
                  {BUSINESS_DOCUMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type === "sales_report"
                        ? "Sales Performance Report"
                        : type.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Reporting period starts">
                <input
                  type="date"
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.reporting_period.starts_on ?? ""}
                  onChange={(e) =>
                    edit({
                      ...working,
                      reporting_period: {
                        ...working.reporting_period,
                        starts_on: e.target.value || null,
                      },
                    })
                  }
                />
              </Field>
              <Field label="Reporting period ends">
                <input
                  type="date"
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.reporting_period.ends_on ?? ""}
                  onChange={(e) =>
                    edit({
                      ...working,
                      reporting_period: {
                        ...working.reporting_period,
                        ends_on: e.target.value || null,
                      },
                    })
                  }
                />
              </Field>
              <Field label="Reported revenue">
                <input
                  className={inputCls}
                  type="number"
                  step="0.01"
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.revenue ?? ""}
                  onChange={(e) =>
                    edit({
                      ...working,
                      revenue: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </Field>
              <Field label="Currency written in document">
                <input
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.currency ?? ""}
                  onChange={(e) => edit({ ...working, currency: e.target.value || null })}
                />
              </Field>
              <Field label="Reported order count">
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  step={1}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.order_count ?? ""}
                  onChange={(e) =>
                    edit({
                      ...working,
                      order_count: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </Field>
              <Field label="Revenue basis stated in document">
                <select
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.revenue_basis}
                  onChange={(e) =>
                    edit({
                      ...working,
                      revenue_basis: e.target.value as BusinessDocumentAnalysis["revenue_basis"],
                    })
                  }
                >
                  {["unknown", "net_sales_excluding_tax", "total_including_tax", "gross_sales"].map(
                    (v) => (
                      <option key={v} value={v}>
                        {v.replaceAll("_", " ")}
                      </option>
                    ),
                  )}
                </select>
              </Field>
              <Field label="Branch name written in document">
                <input
                  className={inputCls}
                  disabled={!canEdit || busy || review.status === "committed"}
                  value={working.branch_name ?? ""}
                  onChange={(e) => edit({ ...working, branch_name: e.target.value || null })}
                />
              </Field>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm">
              <b>Destination recommended: {destination?.label}</b>
              <p>
                No transactional records are created from this preview. Aggregate reports remain
                historical evidence.
              </p>
              {destination && (
                <a
                  className={`inline-flex items-center gap-1 mt-2 ${hasPermission(ws, destinationPermission, branch ?? null) ? "text-blue-700 underline" : "pointer-events-none text-slate-500"}`}
                  aria-disabled={!hasPermission(ws, destinationPermission, branch ?? null)}
                  href={`/pharmacy?id=${encodeURIComponent(ws.id)}#${destination.tab}`}
                >
                  Open authorized destination <ArrowRight className="size-4" />
                </a>
              )}
              {!hasPermission(ws, destinationPermission, branch ?? null) && (
                <p>Permission restricted: {destinationPermission}</p>
              )}
            </div>
            {working.warnings.map((warning, i) => (
              <p className="text-sm text-amber-800" key={i}>
                {warning}
              </p>
            ))}
            {!!working.mappings?.length && (
              <details className="text-sm">
                <summary>Match extracted fields to the actual database schema</summary>
                {working.mappings.map((mapping, i) => (
                  <p key={i}>
                    {mapping.source_key} →{" "}
                    {mapping.target_table && mapping.target_column
                      ? `${mapping.target_table}.${mapping.target_column}`
                      : "Historical document payload · manual review required"}{" "}
                    · {mapping.reason}
                  </p>
                ))}
                <p>
                  Mappings are recommendations only. Saving this historical document does not insert
                  into any operational table.
                </p>
              </details>
            )}
            {["sales_report", "financial_report"].includes(working.document_type) &&
              (!working.reporting_period.starts_on || !working.reporting_period.ends_on) && (
                <p className="text-sm text-amber-800">
                  Missing required information: reporting dates are needed to compare with
                  transactions. The original report can still be archived as historical evidence.
                </p>
              )}
          </div>
          <div className="rounded-2xl border bg-white overflow-hidden">
            <h3 className="p-4 font-bold">
              Extracted information · {working.records.length} source records
            </h3>
            <div className="max-h-[55vh] overflow-auto">
              <table className="w-full min-w-[650px] text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left">
                  <tr>
                    {["Section", "Field", "Extracted value", "Source evidence"].map((h) => (
                      <th className="p-2" key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields
                    .slice(page * 50, (page + 1) * 50)
                    .map(({ row, rowIndex, field, fieldIndex }, index) => (
                      <tr key={`${rowIndex}-${fieldIndex}`} className="border-t">
                        <td className="p-2">{row.section}</td>
                        <th className="p-2 text-left font-medium">{field.key}</th>
                        <td className="p-2">
                          <input
                            aria-label={`${row.section} ${field.key} row ${rowIndex + 1}`}
                            className={inputCls}
                            disabled={!canEdit || busy || review.status === "committed"}
                            value={field.value ?? ""}
                            placeholder="Not found in source"
                            onChange={(e) =>
                              edit({
                                ...working,
                                records: working.records.map((r, i) =>
                                  i === rowIndex
                                    ? {
                                        ...r,
                                        fields: r.fields.map((f, j) =>
                                          j === fieldIndex
                                            ? { ...f, value: e.target.value || null }
                                            : f,
                                        ),
                                      }
                                    : r,
                                ),
                              })
                            }
                          />
                        </td>
                        <td className="p-2 text-xs text-slate-500">
                          {row.source_refs.join(" · ")}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {!fields.length && (
                <p className="p-4">
                  No tabular records were identified; the document classification and summary remain
                  available.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between p-3">
              <button className={ghostBtn} disabled={!page} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <span className="text-xs">
                {fields.length
                  ? `${page * 50 + 1}–${Math.min((page + 1) * 50, fields.length)} of ${fields.length} fields`
                  : "No fields"}
              </span>
              <button
                className={ghostBtn}
                disabled={(page + 1) * 50 >= fields.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
          <section
            className="rounded-2xl border bg-white p-4 space-y-3"
            aria-label="Compare document with transactions"
          >
            <h3 className="font-bold">Database reconciliation</h3>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                disabled={busy || dirty}
                checked={scopeConfirmed}
                onChange={(e) => {
                  setScopeConfirmed(e.target.checked);
                  setInspection(null);
                }}
              />
              I verified the source report’s branch, reporting period and confirmed-sales basis.
            </label>
            {hasPermission(ws, "reports.organization", null) && (
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={organization}
                  onChange={(e) => {
                    setOrganization(e.target.checked);
                    setInspection(null);
                    setScopeConfirmed(false);
                  }}
                />
                Compare the entire organization rather than this branch
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className={ghostBtn}
                disabled={busy || dirty}
                onClick={() =>
                  void run(async () => {
                    const result = await inspect({
                      data: { reviewId: review.id, scopeConfirmed, organization },
                    });
                    if (alive.current) {
                      setInspection(result);
                      if (result.duplicate) setStatus("duplicate");
                    }
                  })
                }
              >
                Check duplicates, overlaps and transactions
              </button>
              <button
                className={ghostBtn}
                disabled={
                  busy || dirty || !hasPermission(ws, "documents.analyze", branch ?? null, true)
                }
                onClick={() =>
                  void run(async () => {
                    const result = await insights({
                      data: { reviewId: review.id, scopeConfirmed, organization },
                    });
                    if (alive.current) setAdvice(result);
                  })
                }
              >
                AI business analysis
              </button>
            </div>
            {inspection && (
              <div className="space-y-2 text-sm">
                {inspection.duplicate && (
                  <p className="text-amber-800">
                    Duplicate detected: {inspection.duplicate.file_name}. Saving will return the
                    existing archive instead of duplicating revenue.
                  </p>
                )}
                <p>
                  {inspection.overlapCount} existing reports overlap this period. Overlap does not
                  mean a new sale.
                </p>
                {inspection.overlaps.map((r) => (
                  <p className="text-xs" key={r.id}>
                    {r.file_name} · {r.starts_on} – {r.ends_on}
                  </p>
                ))}
                {inspection.reason && <p>{inspection.reason}</p>}
                {inspection.comparison && (
                  <>
                    <p>
                      Recorded net sales: TZS{" "}
                      {inspection.comparison.recordedRevenue.toLocaleString()} · Reported:{" "}
                      {inspection.comparison.reportedRevenue === null
                        ? "Unavailable"
                        : `TZS ${inspection.comparison.reportedRevenue.toLocaleString()}`}{" "}
                      · Difference:{" "}
                      {inspection.comparison.revenueDifference === null
                        ? "Not comparable"
                        : `TZS ${inspection.comparison.revenueDifference.toLocaleString()}`}
                    </p>
                    <p>
                      Recorded transactions: {inspection.comparison.recordedTransactions} · Reported
                      orders: {inspection.comparison.reportedOrders ?? "Unavailable"} · Difference:{" "}
                      {inspection.comparison.orderDifference ?? "Not comparable"}
                    </p>
                    <p className="text-xs">
                      {inspection.comparison.timezone} · As of {inspection.comparison.asOf}. Only
                      confirmed ledger transactions are counted; uploaded archive totals are
                      excluded.
                    </p>
                    <details>
                      <summary>Verified employee performance</summary>
                      {inspection.comparison.employees.map((employee, i) => (
                        <p key={employee.id ?? i}>
                          {employee.name} · TZS {employee.sales.toLocaleString()} ·{" "}
                          {employee.transactions} transactions
                        </p>
                      ))}
                    </details>
                  </>
                )}
              </div>
            )}
            {advice && (
              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <b>{advice.summary}</b>
                {advice.findings.map((v, i) => (
                  <p key={`f${i}`}>{v}</p>
                ))}
                {advice.recommendations.map((v, i) => (
                  <p key={`r${i}`}>Recommendation: {v}</p>
                ))}
                {advice.limitations.map((v, i) => (
                  <p className="text-amber-800" key={`l${i}`}>
                    Limitation: {v}
                  </p>
                ))}
              </div>
            )}
          </section>
          <footer className="sticky bottom-0 rounded-2xl border bg-white p-4 space-y-3 shadow-sm">
            {dirty && (
              <>
                <Field label="Reason for corrections (audited)">
                  <input
                    className={inputCls}
                    value={reason}
                    maxLength={500}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </Field>
                <button
                  className={ghostBtn}
                  disabled={busy || !canEdit || !reason.trim()}
                  onClick={() => void run(saveCorrections)}
                >
                  Save reviewed corrections
                </button>
              </>
            )}
            {review.status !== "committed" && (
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={busy || dirty || !canEdit}
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                I reviewed this document and authorize saving a separate historical record. No sales
                or inventory will be posted.
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className={primaryBtn}
                disabled={busy || dirty || !confirmed || !canEdit || review.status === "committed"}
                onClick={() =>
                  void run(async () => {
                    const saved = await archive({
                      data: {
                        reviewId: review.id,
                        expected: review.business_revision,
                        confirmed: true,
                      },
                    });
                    if (alive.current) {
                      setSavedId(saved.id);
                      setStatus(saved.duplicate ? "duplicate" : "saved");
                      setReview({
                        ...review,
                        status: "committed",
                        business_status: saved.duplicate ? "duplicate" : "saved",
                      });
                      refresh();
                    }
                  })
                }
              >
                <Save className="size-4" />
                Save historical document
              </button>
              <button
                className={ghostBtn}
                disabled={busy || !canExport}
                onClick={() => void run(exportCsv)}
              >
                <Download className="size-4" />
                Export extracted CSV
              </button>
              <button
                className={ghostBtn}
                disabled={busy || !canExport}
                onClick={() =>
                  void run(async () => {
                    await documentReviewAction({ data: { reviewId: review.id, action: "export" } });
                    const url = await DataMapBusinessService.originalUrl(
                      review.original_path,
                      review.file_name,
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = review.file_name;
                    a.click();
                  })
                }
              >
                Download original
              </button>
            </div>
            {savedId && (
              <p className="text-sm text-emerald-700">
                {DOCUMENT_PROCESSING_LABELS[status]} · archive {savedId}. Transactional records
                created: 0.
              </p>
            )}
          </footer>
          <details className="rounded-xl border bg-white p-4 text-sm">
            <summary>Extraction and correction history</summary>
            {versions.error && <p role="alert">{errorText(versions.error)}</p>}
            {versions.data?.map((v) => (
              <details key={v.id} className="border-t py-2">
                <summary>
                  Revision {v.revision} · {v.stage} · {v.reason}
                </summary>
                <p>{v.created_at}</p>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-xs">
                  {JSON.stringify({ before: v.before_value, after: v.after_value }, null, 2)}
                </pre>
              </details>
            ))}
          </details>
        </>
      )}
      <details className="rounded-xl border bg-white p-4 text-sm">
        <summary>Recent historical documents ({archives.data?.length ?? 0}, up to 50)</summary>
        {archives.data?.map((a) => (
          <div key={a.id} className="border-t py-2">
            <b>{a.file_name}</b> · {a.document_type.replaceAll("_", " ")} ·{" "}
            {a.starts_on ?? "Period unknown"} – {a.ends_on ?? "Period unknown"}
            <p className="text-xs">Saved {a.created_at}; historical evidence only.</p>
            <details>
              <summary>View saved extracted information</summary>
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs">
                {JSON.stringify(a.payload, null, 2)}
              </pre>
            </details>
          </div>
        ))}
      </details>
    </section>
  );
}
