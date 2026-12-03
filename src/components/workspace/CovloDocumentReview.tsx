import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { EntryService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import {
  analyzeCovloDocumentSection,
  commitCovloDocument,
  readCovloLegacyDoc,
  startCovloDocument,
  documentReviewAction,
} from "@/lib/covlo-document.functions";
import {
  normalizedProductName,
  reviewPrescriptions,
  reviewProductRows,
  safeCsvValue,
  validateProductProposal,
  type DocumentReview,
  type ProductProposal,
  type PrescriptionProposal,
} from "@/lib/covlo-documents";
import { DOCUMENT_ACCEPT, readCovloDocument } from "@/lib/covlo-document-reader";
import { hasPermission } from "@/lib/access";
import { Field, Modal, inputCls, primaryBtn, ghostBtn } from "./ws-ui";
const textFields = [
  "name",
  "sku",
  "generic_name",
  "brand_name",
  "dosage_form",
  "strength",
  "unit_of_measurement",
  "packaging",
  "category_name",
  "batch_number",
  "expiry_date",
] as const;
const labels: Record<string, string> = {
  name: "Product name",
  sku: "SKU",
  generic_name: "Generic name",
  brand_name: "Brand",
  dosage_form: "Form",
  strength: "Strength",
  unit_of_measurement: "Selling unit",
  packaging: "Packaging",
  category_name: "Category",
  batch_number: "Batch",
  expiry_date: "Expiry date",
  quantity: "Quantity",
  cost_price: "Purchase cost (TZS)",
  selling_price: "Selling price (TZS)",
};
export function CovloDocumentReview({
  ws,
  onClose,
  initialKind = "inventory",
}: {
  ws: Workspace;
  onClose: () => void;
  initialKind?: "inventory" | "prescription" | "general";
}) {
  const qc = useQueryClient();
  const canEditDocument = hasPermission(ws, "documents.edit", ws.active_branch_id ?? null, true);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [kind, setKind] = useState<"inventory" | "prescription" | "general">(initialKind);
  const [review, setReview] = useState<DocumentReview | null>(null);
  const [rows, setRows] = useState<ProductProposal[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionProposal[]>([]);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [progress, setProgress] = useState("");
  const [page, setPage] = useState(0);
  const [receive, setReceive] = useState(false);
  const [categories, setCategories] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [markup, setMarkup] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const {
    data: products = [],
    isLoading: loadingProducts,
    error: productError,
  } = useQuery({
    queryKey: ["ws", ws.id, "entry-products"],
    queryFn: () => EntryService.list(ws.id, "products"),
    enabled: kind !== "general" && hasPermission(ws, "products.view", ws.active_branch_id ?? null),
  });
  const updateRow = (index: number, patch: Partial<ProductProposal>) => {
    setRows((old) => old.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setConfirmed(false);
  };
  const updateRx = (index: number, patch: Partial<PrescriptionProposal>) => {
    setPrescriptions((old) => old.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    setConfirmed(false);
  };
  const count = kind === "inventory" ? rows.length : prescriptions.length;
  const invalid =
    kind === "inventory"
      ? rows.flatMap((row, index) =>
          excluded.has(index)
            ? []
            : validateProductProposal(row, receive).map((field) => `Row ${index + 1}: ${field}`),
        )
      : prescriptions.flatMap((rx, index) =>
          excluded.has(index)
            ? []
            : !rx.patient_name?.trim() ||
                rx.medicines.some((m) => !m.product_id || !m.quantity || m.uncertain)
              ? [
                  `Prescription ${index + 1}: verify patient, exact products, quantities and uncertain instructions`,
                ]
              : [],
        );
  const close = () => {
    if (committing) return;
    alive.current = false;
    onClose();
  };
  const choose = async (file: File) => {
    if (!ws.active_branch_id) return;
    setBusy(true);
    setProgress("Reading document…");
    setConfirmed(false);
    setResult(null);
    try {
      const document = await readCovloDocument(file, {
        progress: (message) => {
          if (alive.current) setProgress(message);
        },
        legacyDoc: (base64) =>
          readCovloLegacyDoc({
            data: { pharmacyId: ws.id, branchId: ws.active_branch_id!, kind, base64 },
          }),
      });
      if (!alive.current) return;
      let current = await startCovloDocument({
        data: {
          pharmacyId: ws.id,
          branchId: ws.active_branch_id,
          kind,
          name: document.name,
          fingerprint: document.fingerprint,
          chunks: document.chunks.length,
          sources: document.sourceCount,
        },
      });
      if (!alive.current) return;
      setReview(current);
      for (const [index, chunk] of document.chunks.entries()) {
        if (!alive.current) return;
        setProgress(
          `Analyzing section ${index + 1} of ${document.chunks.length} · ${document.sourceCount} source rows`,
        );
        current = await analyzeCovloDocumentSection({
          data: { reviewId: current.id, expected: current.revision, index, ...chunk },
        });
        if (!alive.current) return;
        setReview(current);
      }
      const proposed = reviewProductRows(current).map((row) => {
        const matches = products.filter(
          (p) =>
            (row.sku && p["sku"]?.toLowerCase() === row.sku.toLowerCase()) ||
            normalizedProductName(p["name"] ?? "") ===
              normalizedProductName(row.name ?? row.source_name),
        );
        return matches.length === 1
          ? {
              ...row,
              existing_product_id: matches[0]!.id,
              sku: matches[0]!["sku"] ?? row.sku,
              issues: [
                ...row.issues,
                "Existing product matched by name or SKU. Verify formulation and selling unit; existing prices will not be overwritten.",
              ],
            }
          : row;
      });
      setRows(proposed);
      setPrescriptions(reviewPrescriptions(current));
      setPage(0);
      setExcluded(new Set());
      setProgress("Analysis complete. Review every row before inserting.");
    } catch (error) {
      if (!alive.current) return;
      toast.error(error instanceof Error ? error.message : "Document review failed.");
      setProgress(
        "Analysis stopped. Nothing was inserted. Choose the file again to start a new review.",
      );
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const save = async () => {
    if (!review || busy || !confirmed || invalid.length) return;
    setCommitting(true);
    setBusy(true);
    try {
      const saved = await commitCovloDocument({
        data: {
          reviewId: review.id,
          expected: review.revision,
          rows: rows.filter((_, i) => !excluded.has(i)),
          prescriptions: prescriptions.filter((_, i) => !excluded.has(i)),
          excluded: excluded.size,
          receiveStock: receive,
          createCategories: categories,
          confirmed: true,
        },
      });
      setResult(saved);
      toast.success(
        kind === "inventory"
          ? "Approved inventory records saved."
          : "Prescription ledger entries saved as pending.",
      );
      await qc.invalidateQueries({ queryKey: ["ws", ws.id] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the approved records.");
    } finally {
      if (alive.current) {
        setBusy(false);
        setCommitting(false);
      }
    }
  };
  return (
    <Modal title="Review a document with Covlo" contained onClose={close}>
      <div className="min-h-0 overflow-y-auto p-4 space-y-4">
        <p className="text-sm text-slate-600">
          Read a PDF, photo, Word document or workbook. Covlo proposes mappings and flags missing
          information. You approve the corrected records before anything is inserted.
        </p>
        <p className="text-xs text-slate-500">
          Document contents are sent to the configured OpenRouter AI provider for analysis. Upload
          only records you are authorized to process. Prescription capture creates pending records
          for separate professional review.
        </p>
        {!ws.active_branch_id ? (
          <p role="alert" className="rounded-xl bg-amber-50 p-3 text-amber-900">
            Select an assigned branch in the workspace before reviewing a document.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <Field label="Document purpose">
              <select
                className={inputCls}
                value={kind}
                disabled={busy || !!review}
                onChange={(e) => setKind(e.target.value as typeof kind)}
              >
                <option value="inventory">Product catalogue / stock receipt</option>
                <option value="general">Analyze / classify document (no inventory changes)</option>
                <option value="prescription">Prescription ledger draft</option>
              </select>
            </Field>
            <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50 p-3 text-sm font-semibold text-indigo-700 cursor-pointer">
              <FileUp className="size-5" />
              {review ? "Choose another file" : "Choose document"}
              <input
                aria-label="Upload document for review"
                type="file"
                accept={DOCUMENT_ACCEPT}
                className="sr-only"
                disabled={busy || loadingProducts || !!productError || !!result}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void choose(file);
                }}
              />
            </label>
          </div>
        )}
        {productError && (
          <p role="alert">
            Could not load the permitted product catalogue. Reconnect before matching products.
          </p>
        )}
        {progress && (
          <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm">
            {progress}
          </p>
        )}
        {review && (
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={ghostBtn}
                disabled={
                  busy || !hasPermission(ws, "documents.export", ws.active_branch_id ?? null)
                }
                onClick={async () => {
                  try {
                    await documentReviewAction({ data: { reviewId: review.id, action: "export" } });
                    const csv = [
                      ["Section", "Classification", "Analysis"],
                      ...review.chunks.map((c) => [
                        String(c.index + 1),
                        c.analysis.document_type,
                        c.analysis.summary,
                      ]),
                    ]
                      .map((row) => row.map(safeCsvValue).join(","))
                      .join("\r\n");
                    const url = URL.createObjectURL(
                      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
                    );
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "document-analysis.csv";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Export denied");
                  }
                }}
              >
                <Download className="size-4" />
                Download analysis
              </button>
              {review.status === "draft" && (
                <button
                  type="button"
                  className={ghostBtn}
                  disabled={
                    busy ||
                    !hasPermission(ws, "documents.delete", ws.active_branch_id ?? null, true)
                  }
                  onClick={async () => {
                    try {
                      await documentReviewAction({
                        data: { reviewId: review.id, action: "delete" },
                      });
                      setReview(null);
                      setRows([]);
                      setPrescriptions([]);
                      setProgress("Draft deleted; audit history retained.");
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Delete denied");
                    }
                  }}
                >
                  Delete draft
                </button>
              )}
            </div>
            {review.chunks.map((c) => (
              <div key={c.index}>
                <p className="text-xs font-semibold text-blue-700">
                  Classification: {c.analysis.document_type.replaceAll("_", " ")}
                  {c.analysis.document_type !== "inventory" &&
                  c.analysis.document_type !== "prescription"
                    ? " · Analysis only; no inventory changes"
                    : ""}
                </p>
                <p className="font-semibold">{c.analysis.summary}</p>
                {c.analysis.warnings.map((w, i) => (
                  <p className="text-amber-800" key={i}>
                    {w}
                  </p>
                ))}
                {c.analysis.ignored.length > 0 && (
                  <details className="mt-2 text-xs text-slate-500">
                    <summary className="cursor-pointer">
                      Review {c.analysis.ignored.length} source rows classified as headers, totals
                      or other non-records
                    </summary>
                    <ul className="mt-2 space-y-1">
                      {c.analysis.ignored.map((row, i) => (
                        <li key={i}>
                          {row.source_ref}: {row.reason}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
        {count > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm">
                {count} proposed {kind === "inventory" ? "product rows" : "prescriptions"} ·{" "}
                {excluded.size} excluded
              </strong>
              <div className="flex gap-2">
                <button
                  className={ghostBtn}
                  disabled={!page}
                  onClick={() => setPage((n) => n - 1)}
                  aria-label="Previous rows"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs self-center">
                  {page * 20 + 1}–{Math.min(count, (page + 1) * 20)} of {count}
                </span>
                <button
                  className={ghostBtn}
                  disabled={(page + 1) * 20 >= count}
                  onClick={() => setPage((n) => n + 1)}
                  aria-label="Next rows"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>
            {kind === "inventory" ? (
              <>
                <div className="flex flex-wrap items-end gap-3 rounded-xl bg-indigo-50 p-3">
                  <Field
                    label="Set selling price from purchase cost"
                    hint="Only fills missing selling prices using your chosen markup."
                  >
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      step="0.1"
                      value={markup}
                      onChange={(e) => setMarkup(e.target.value)}
                      placeholder="Markup %"
                      className={inputCls}
                    />
                  </Field>
                  <button
                    className={ghostBtn}
                    disabled={
                      busy || !markup || Number(markup) < 0 || Number(markup) > 10000 || !!result
                    }
                    onClick={() => {
                      setRows((old) =>
                        old.map((r) =>
                          r.selling_price === null && r.cost_price !== null
                            ? {
                                ...r,
                                selling_price:
                                  Math.round(r.cost_price * (1 + Number(markup) / 100) * 100) / 100,
                              }
                            : r,
                        ),
                      );
                      setConfirmed(false);
                    }}
                  >
                    Apply markup
                  </button>
                  <button
                    className={ghostBtn}
                    disabled={!hasPermission(ws, "documents.export", ws.active_branch_id ?? null)}
                    onClick={async () => {
                      try {
                        await documentReviewAction({
                          data: { reviewId: review!.id, action: "export" },
                        });
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Export denied");
                        return;
                      }
                      const fields = [
                        "source_name",
                        ...textFields,
                        "quantity",
                        "cost_price",
                        "selling_price",
                        "issues",
                      ] as const;
                      const csv = [
                        fields.map(safeCsvValue).join(","),
                        ...rows.map((r) =>
                          fields
                            .map((f) =>
                              safeCsvValue(
                                Array.isArray(r[f]) ? (r[f] as string[]).join("; ") : r[f],
                              ),
                            )
                            .join(","),
                        ),
                      ].join("\r\n");
                      const url = URL.createObjectURL(
                        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
                      );
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "covlo-corrected-products.csv";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                  >
                    <Download className="size-4" />
                    Corrected CSV
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[45dvh] rounded-xl border">
                  <table className="text-xs w-full">
                    <thead className="sticky top-0 bg-slate-100 z-10">
                      <tr>
                        <th className="p-2">Include / source</th>
                        <th className="p-2">Match existing product</th>
                        {[...textFields, "quantity", "cost_price", "selling_price"].map((f) => (
                          <th key={f} className="p-2 whitespace-nowrap">
                            {labels[f]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(page * 20, (page + 1) * 20).map((row, offset) => {
                        const index = page * 20 + offset;
                        return (
                          <tr key={index} className="border-t align-top">
                            <td className="p-2 min-w-52">
                              <label className="flex gap-2">
                                <input
                                  type="checkbox"
                                  checked={!excluded.has(index)}
                                  disabled={busy || !!result || !canEditDocument}
                                  onChange={(e) => {
                                    setExcluded((old) => {
                                      const next = new Set(old);
                                      if (e.target.checked) next.delete(index);
                                      else next.add(index);
                                      return next;
                                    });
                                    setConfirmed(false);
                                  }}
                                />
                                #{index + 1} {row.source_name}
                              </label>
                              <small className="block text-slate-500">
                                {row.source_refs.join(", ")}
                              </small>
                              {row.issues.map((issue, i) => (
                                <p className="mt-1 text-amber-800" key={i}>
                                  {issue}
                                </p>
                              ))}
                            </td>
                            <td className="p-2 min-w-64">
                              <select
                                aria-label={`Existing product row ${index + 1}`}
                                className={inputCls}
                                value={row.existing_product_id ?? ""}
                                disabled={busy || !!result || !canEditDocument}
                                onChange={(e) => {
                                  const product = products.find((p) => p.id === e.target.value);
                                  updateRow(index, {
                                    existing_product_id: product?.id ?? null,
                                    ...(product ? { sku: product["sku"] ?? row.sku } : {}),
                                  });
                                }}
                              >
                                <option value="">Create new product</option>
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p["name"]} · {p["sku"]}
                                  </option>
                                ))}
                              </select>
                            </td>
                            {[...textFields, "quantity", "cost_price", "selling_price"].map((f) => (
                              <td className="p-2 min-w-36" key={f}>
                                <input
                                  className={inputCls}
                                  aria-label={`${labels[f]} row ${index + 1}`}
                                  type={
                                    f === "expiry_date"
                                      ? "date"
                                      : ["quantity", "cost_price", "selling_price"].includes(f)
                                        ? "number"
                                        : "text"
                                  }
                                  min="0"
                                  step="any"
                                  value={(row[f as keyof ProductProposal] as string | number) ?? ""}
                                  disabled={busy || !!result || !canEditDocument}
                                  onChange={(e) =>
                                    updateRow(index, {
                                      [f]: ["quantity", "cost_price", "selling_price"].includes(f)
                                        ? e.target.value === ""
                                          ? null
                                          : Number(e.target.value)
                                        : e.target.value || null,
                                    })
                                  }
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-2 text-sm">
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={receive}
                      disabled={
                        busy ||
                        !!result ||
                        !hasPermission(ws, "inventory.receive", ws.active_branch_id, true)
                      }
                      onChange={(e) => {
                        setReceive(e.target.checked);
                        setConfirmed(false);
                      }}
                    />
                    Receive verified stock quantities, batches and expiry dates. Otherwise create
                    catalogue records with zero stock.
                  </label>
                  <label className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={categories}
                      disabled={busy || !!result || !canEditDocument}
                      onChange={(e) => {
                        setCategories(e.target.checked);
                        setConfirmed(false);
                      }}
                    />
                    Create approved category names that do not exist, subject to my permissions.
                  </label>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {prescriptions.slice(page * 20, (page + 1) * 20).map((rx, offset) => {
                  const index = page * 20 + offset;
                  return (
                    <article className="rounded-xl border p-3 space-y-3" key={index}>
                      <label className="flex gap-2 font-semibold text-sm">
                        <input
                          type="checkbox"
                          checked={!excluded.has(index)}
                          disabled={busy || !!result || !canEditDocument}
                          onChange={(e) => {
                            setExcluded((old) => {
                              const next = new Set(old);
                              if (e.target.checked) next.delete(index);
                              else next.add(index);
                              return next;
                            });
                            setConfirmed(false);
                          }}
                        />
                        Prescription {index + 1} · {rx.source_refs.join(", ")}
                      </label>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {(["patient_name", "patient_phone", "prescriber", "notes"] as const).map(
                          (f) => (
                            <Field key={f} label={f.replaceAll("_", " ")}>
                              <input
                                className={inputCls}
                                value={rx[f] ?? ""}
                                disabled={busy || !!result || !canEditDocument}
                                onChange={(e) => updateRx(index, { [f]: e.target.value || null })}
                              />
                            </Field>
                          ),
                        )}
                      </div>
                      {rx.issues.map((issue, i) => (
                        <p className="text-xs text-amber-800" key={i}>
                          {issue}
                        </p>
                      ))}
                      {rx.medicines.map((medicine, mi) => (
                        <div
                          className="grid gap-2 sm:grid-cols-2 rounded-lg bg-slate-50 p-3"
                          key={mi}
                        >
                          <p className="text-sm sm:col-span-2">Written: {medicine.written_name}</p>
                          <Field label="Exact inventory product">
                            <select
                              className={inputCls}
                              value={medicine.product_id ?? ""}
                              disabled={busy || !!result || !canEditDocument}
                              onChange={(e) =>
                                updateRx(index, {
                                  medicines: rx.medicines.map((m, i) =>
                                    i === mi ? { ...m, product_id: e.target.value || null } : m,
                                  ),
                                })
                              }
                            >
                              <option value="">Select exact medicine</option>
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p["name"]} · {p["strength"]} · {p["dosage_form"]}
                                </option>
                              ))}
                            </select>
                          </Field>
                          <Field label="Verified quantity">
                            <input
                              type="number"
                              min="1"
                              max="100000"
                              className={inputCls}
                              value={medicine.quantity ?? ""}
                              disabled={busy || !!result || !canEditDocument}
                              onChange={(e) =>
                                updateRx(index, {
                                  medicines: rx.medicines.map((m, i) =>
                                    i === mi
                                      ? {
                                          ...m,
                                          quantity: e.target.value ? Number(e.target.value) : null,
                                        }
                                      : m,
                                  ),
                                })
                              }
                            />
                          </Field>
                          <Field label="Transcribed instructions">
                            <input
                              className={inputCls}
                              value={medicine.instructions}
                              disabled={busy || !!result || !canEditDocument}
                              onChange={(e) =>
                                updateRx(index, {
                                  medicines: rx.medicines.map((m, i) =>
                                    i === mi ? { ...m, instructions: e.target.value } : m,
                                  ),
                                })
                              }
                            />
                          </Field>
                          <label className="text-sm flex gap-2 items-center">
                            <input
                              type="checkbox"
                              checked={!medicine.uncertain}
                              disabled={busy || !!result || !canEditDocument}
                              onChange={(e) =>
                                updateRx(index, {
                                  medicines: rx.medicines.map((m, i) =>
                                    i === mi ? { ...m, uncertain: !e.target.checked } : m,
                                  ),
                                })
                              }
                            />
                            I verified this transcription against the source
                          </label>
                        </div>
                      ))}
                    </article>
                  );
                })}
              </div>
            )}
            {invalid.length > 0 && (
              <p role="status" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                {invalid.length} required details remain. {invalid.slice(0, 5).join(" · ")}
                {invalid.length > 5 ? " · Review remaining rows using Next rows." : ""}
              </p>
            )}
            {!result && (
              <label className="flex gap-2 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy || !!invalid.length}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                {kind === "inventory"
                  ? "I reviewed the included rows, product matches, prices, units and any proposed stock. Insert these approved records."
                  : "I verified the patient and medicine transcription. Save pending ledger entries for separate clinical review; do not dispense."}
              </label>
            )}
          </>
        )}
        {result && (
          <div role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900 text-sm">
            <strong>Saved successfully</strong>
            {Object.entries(result)
              .filter(([key]) => key !== "ids")
              .map(([key, value]) => (
                <p key={key}>
                  {key.replaceAll("_", " ")}: {String(value)}
                </p>
              ))}
          </div>
        )}
      </div>
      <footer className="shrink-0 border-t p-3 flex justify-end gap-2">
        <button className={ghostBtn} disabled={committing} onClick={close}>
          {result ? "Done" : busy ? "Stop review" : "Cancel"}
        </button>
        {kind !== "general" && !review?.chunks.some((c) => c.analysis.document_type !== kind) && (
          <button
            className={primaryBtn}
            disabled={
              busy ||
              !review ||
              !hasPermission(ws, "documents.import", ws.active_branch_id ?? null, true) ||
              !canEditDocument ||
              review.chunks.some((c) => c.analysis.document_type !== kind) ||
              !count ||
              !confirmed ||
              !!invalid.length ||
              !!result ||
              review.chunks.length !== review.expected_chunks ||
              excluded.size === count
            }
            onClick={() => void save()}
          >
            {busy
              ? "Working…"
              : kind === "inventory"
                ? "Insert approved inventory"
                : "Save pending prescription"}
          </button>
        )}
      </footer>
    </Modal>
  );
}
