import { useState, useRef, useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Plus, Eye, Check } from "lucide-react";
import Papa from "papaparse";
import {
  EnterpriseService,
  EntryService,
  WorkspaceService,
  type EnterprisePreview,
} from "@/lib/pharmacy-service";
import {
  enterpriseEnabled,
  ENTERPRISE_IMPORT_COLUMNS,
  priceFromMarkup,
  markupFromPrice,
  type EnterpriseConfiguration,
  type EnterpriseImportKind,
  emptyEnterprise,
  matchingEnterpriseTemplate,
  enterpriseTemplatePreviewValues,
} from "@/lib/enterprise-elite";
import type { Workspace } from "@/lib/pharmacy-types";
import { ImportBranchSetup } from "./ImportBranchSetup";
import { ImportFeedback } from "./ImportFeedback";
import { importErrorMessage } from "@/lib/import-error";
import { Modal, Field, SectionHeader, inputCls, primaryBtn, ghostBtn, cardCls } from "./ws-ui";
import { SupplierProductForm } from "./SupplierProductForm";

function EnterpriseEntryFrame({
  manual,
  open,
  onClose,
  children,
}: {
  manual: boolean;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return manual ? (
    open ? (
      <Modal title="Enterprise product / stock" contained onClose={onClose}>
        {children}
      </Modal>
    ) : null
  ) : (
    <>{children}</>
  );
}

export function EnterpriseWorkspace({
  ws,
  templateKind,
  initialFile = null,
}: {
  ws: Workspace;
  templateKind?: EnterpriseImportKind;
  initialFile?: File | null;
}) {
  const config = ws.enterprise;
  const imports = enterpriseEnabled(config, "custom_imports"),
    pricing = enterpriseEnabled(config, "custom_pricing");
  if (!templateKind && (!config || (!imports && !pricing)))
    return <p role="alert">Enterprise services are not active for this business.</p>;
  return (
    <EnterprisePanel
      key={`${ws.id}:${config?.revision ?? 0}:${templateKind ?? "workspace"}`}
      ws={ws}
      config={config ?? emptyEnterprise(ws.id)}
      imports={!!templateKind || imports}
      pricing={!templateKind && pricing}
      branch={ws.active_branch_id ?? ""}
      {...(templateKind ? { templateKind } : {})}
      initialFile={initialFile}
      serviceAvailable={!templateKind || imports}
    />
  );
}
function EnterprisePanel({
  ws,
  config,
  imports,
  pricing,
  branch,
  templateKind,
  initialFile,
  serviceAvailable,
}: {
  ws: Workspace;
  config: EnterpriseConfiguration;
  imports: boolean;
  pricing: boolean;
  branch: string;
  templateKind?: EnterpriseImportKind;
  initialFile: File | null;
  serviceAvailable: boolean;
}) {
  const client = useQueryClient();
  const [mode, setMode] = useState<"import" | "manual">(imports ? "import" : "manual");
  const [manualOpen, setManualOpen] = useState(false);
  const [kind, setKind] = useState<"products" | "stock">(templateKind ?? "products");
  const initialFileRead = useRef<File | null>(null);
  useEffect(() => {
    if (initialFile && initialFileRead.current !== initialFile) {
      initialFileRead.current = initialFile;
      void loadFile(initialFile);
    }
  }, [initialFile]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [preview, setPreview] = useState<EnterprisePreview | null>(null);
  const [page, setPage] = useState(0);
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const batchInput = useRef<HTMLInputElement>(null);
  const expiryInput = useRef<HTMLInputElement>(null);
  const [missingStockDetail, setMissingStockDetail] = useState<"batch" | "expiry" | null>(null);
  const [distinctCodes, setDistinctCodes] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"info" | "success" | "error">("info");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [category, setCategory] = useState("");
  const [minimum, setMinimum] = useState("0");
  const categoryChoices = useQuery({
    queryKey: ["supplier-product-categories", ws.id],
    queryFn: () => EntryService.categoryChoices(ws.id),
    enabled: ws.business_type === "supplier" && mode === "manual" && kind === "products",
  });
  const [product, setProduct] = useState("");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [retail, setRetail] = useState("");
  const [wholesale, setWholesale] = useState("");
  const [retailPercent, setRetailPercent] = useState(String(config.retail_markup));
  const [wholesalePercent, setWholesalePercent] = useState(String(config.wholesale_markup));
  const [markupEditing, setMarkupEditing] = useState<"retail" | "wholesale" | null>(null);
  const request = useRef<{ payload: string; id: string } | null>(null);
  const choices = useQuery({
    queryKey: ["enterprise-product-choices", ws.id, branch],
    queryFn: () => EnterpriseService.products(ws.id, branch),
    enabled: pricing && !!branch,
    retry: false,
  });
  const selected = choices.data?.find((p) => p.id === product);
  const currentBranch = useRef(branch);
  currentBranch.current = branch;
  useEffect(() => {
    setPreview(null);
    setConfirmed(false);
    setProduct("");
    request.current = null;
  }, [branch]);
  const clearPreview = () => {
    setMissingStockDetail(null);
    setPreview(null);
    setConfirmed(false);
    setNotice("");
    setNoticeTone("info");
  };
  const edit = (update: () => void) => {
    update();
    clearPreview();
  };
  const changeCost = (value: string) => {
    setCost(value);
    setRetail(value === "" ? "" : String(priceFromMarkup(Number(value), Number(retailPercent))));
    setWholesale(
      value === "" ? "" : String(priceFromMarkup(Number(value), Number(wholesalePercent))),
    );
    clearPreview();
  };
  const changePrice = (which: "retail" | "wholesale", value: string) => {
    const percent = value === "" ? null : markupFromPrice(Number(cost), Number(value));
    if (which === "retail") {
      setRetail(value);
      setRetailPercent(percent == null ? "" : String(percent));
    } else {
      setWholesale(value);
      setWholesalePercent(percent == null ? "" : String(percent));
    }
    clearPreview();
  };
  const changePercent = (which: "retail" | "wholesale", value: string) => {
    if (which === "retail") {
      setRetailPercent(value);
      setRetail(value === "" ? "" : String(priceFromMarkup(Number(cost), Number(value))));
    } else {
      setWholesalePercent(value);
      setWholesale(value === "" ? "" : String(priceFromMarkup(Number(cost), Number(value))));
    }
    clearPreview();
  };
  const defaults: Record<string, string> = {
    batch_number: batch,
    expiry_date: expiry,
    ...(kind === "stock" && distinctCodes ? { keep_distinct_codes: "true" } : {}),
  };
  const feature = mode === "import" ? "custom_imports" : "custom_pricing";
  async function loadFile(file: File) {
    setBusy(true);
    clearPreview();
    setRows([]);
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("Choose a file under 10 MB");
      let values: string[][];
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const { readSheet } = await import("read-excel-file/browser");
        values = (await readSheet(file, 1)).map((row) =>
          row.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""))),
        );
      } else if (file.name.toLowerCase().endsWith(".csv")) {
        const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: "greedy" });
        if (parsed.errors.length) throw Error(parsed.errors[0]?.message ?? "Unreadable CSV");
        values = parsed.data;
      } else throw Error("Choose XLSX or CSV");
      const headers = (values[0] ?? []).map((s) => s.trim());
      if (templateKind && matchingEnterpriseTemplate(headers) !== templateKind)
        throw Error(
          `Use exactly these columns in this order: ${ENTERPRISE_IMPORT_COLUMNS[templateKind].join(", ")}`,
        );
      if (new Set(headers.map((h) => h.toLowerCase())).size !== headers.length)
        throw Error("Column headers must be unique");
      const canonical = [
        ...ENTERPRISE_IMPORT_COLUMNS[kind],
        "Wholesale Price",
        "Batch No",
        "Expiry Date",
      ];
      const headerMap = headers.map(
        (h) => canonical.find((c) => c.toLowerCase() === h.toLowerCase()) ?? h,
      );
      for (const required of ENTERPRISE_IMPORT_COLUMNS[kind])
        if (!headerMap.includes(required)) throw Error(`Missing column: ${required}`);
      const data = values.slice(1).filter((row) => row.some((v) => v.trim()));
      if (!data.length || data.length > 5000) throw Error("Choose between 1 and 5000 rows");
      setRows(
        data.map((row) => Object.fromEntries(headerMap.map((header, i) => [header, row[i] ?? ""]))),
      );
      setPage(0);
      setNotice(`${data.length} rows loaded. Review values, then validate the import.`);
    } catch (error) {
      setNoticeTone("error");
      setNotice(error instanceof Error ? error.message : "Could not read file");
    } finally {
      setBusy(false);
    }
  }
  async function template() {
    try {
      const { default: write } = await import("write-excel-file/browser");
      await write([
        ENTERPRISE_IMPORT_COLUMNS[kind].map((value) => ({ value, type: String })),
      ]).toFile(
        templateKind
          ? `${kind === "products" ? "products" : "stock"}_import_template.xlsx`
          : `enterprise-${kind}-template.xlsx`,
      );
    } catch (error) {
      setNoticeTone("error");
      setNotice(error instanceof Error ? error.message : "Template could not be downloaded");
    }
  }
  async function validate(e?: React.FormEvent) {
    e?.preventDefault();
    if (!serviceAvailable || !branch) return;
    setBusy(true);
    setNotice("");
    setNoticeTone("info");
    setConfirmed(false);
    setMissingStockDetail(null);
    try {
      const source =
        mode === "import"
          ? rows
          : kind === "products"
            ? [
                {
                  "Product Name": name,
                  Barcode: barcode,
                  Category: category,
                  "Min Stock": minimum,
                  Type: "Stockable",
                },
              ]
            : [
                {
                  "Product Name": selected?.name ?? "",
                  "Product ID": selected?.id ?? "",
                  Code: config.code_mode === "sku" ? (selected?.sku ?? "") : (selected?.sku ?? ""),
                  "Buy Price": cost,
                  "Sell Price": retail,
                  "Wholesale Price": wholesale,
                  Quantity: qty,
                },
              ];
      if (mode === "import" && kind === "stock") {
        const missingBatch = source.some((row) => !(row["Batch No"]?.trim() || batch.trim()));
        const missingExpiry = source.some((row) => !(row["Expiry Date"]?.trim() || expiry.trim()));
        if (missingBatch || missingExpiry) {
          setMissingStockDetail(missingBatch ? "batch" : "expiry");
          const missing = [missingBatch ? "Batch No" : "", missingExpiry ? "Expiry Date" : ""]
            .filter(Boolean)
            .join(" and ");
          throw Error(
            `Your file rows are loaded. Enter ${missing} in the shared stock fields above, then validate again. These details are separate from your spreadsheet columns.`,
          );
        }
      }
      setRows(source);
      const result = await EnterpriseService.preview(
        ws.id,
        branch,
        kind,
        source,
        defaults,
        feature,
      );
      if (currentBranch.current !== branch) return;
      setNoticeTone(result.valid ? "info" : "error");
      setPreview(result);
      setPage(0);
      setNotice(
        result.valid
          ? "Validation passed. Nothing has been imported yet. Review the preview, tick the confirmation, then click Save reviewed records."
          : "Resolve the row errors below, then validate again.",
      );
    } catch (error) {
      setPreview(null);
      setNoticeTone("error");
      setNotice(importErrorMessage(error, "Validation failed"));
    } finally {
      setBusy(false);
      if (mode === "manual") setManualOpen(false);
    }
  }
  async function commit() {
    if (!serviceAvailable || !branch || !preview?.valid || !confirmed) return;
    setBusy(true);
    setNotice(
      `Importing ${rows.length} records. Large files may take a few minutes. Keep this page open until the result appears.`,
    );
    setNoticeTone("info");
    try {
      const payload = JSON.stringify({
        branch,
        kind,
        rows,
        defaults,
        feature,
        revision: preview.revision,
      });
      if (request.current?.payload !== payload)
        request.current = { payload, id: crypto.randomUUID() };
      const result = await EnterpriseService.commit(
        ws.id,
        branch,
        kind,
        rows,
        defaults,
        feature,
        preview.revision,
        request.current.id,
      );
      // A confirmed save finishes this request. A later import of the same file
      // needs a fresh key; uncertain saves keep their key in the catch path.
      request.current = null;
      setRows([]);
      setPreview(null);
      setConfirmed(false);
      setPage(0);
      setNoticeTone("success");
      setNotice(`${result.saved} row(s) saved successfully.\nImport reference: ${result.id}`);
    } catch (error) {
      setNoticeTone("error");
      setNotice(
        `Import could not be confirmed: ${importErrorMessage(error, "Please try again.")}\nYour preview is kept. You can retry the save safely.`,
      );
      return;
    } finally {
      setBusy(false);
    }
    // A refresh failure must never turn a confirmed save into an import failure.
    await Promise.allSettled([
      client.invalidateQueries({ queryKey: ["enterprise-product-choices", ws.id] }),
      client.invalidateQueries({ queryKey: ["ws", ws.id] }),
    ]);
  }
  const visibleRows = rows.slice(page * 15, page * 15 + 15);
  const newProducts = new Set(preview?.rows.filter((r) => r.create_product).map((r) => r.sku)).size;
  const sourceColumns = templateKind
    ? [...ENTERPRISE_IMPORT_COLUMNS[templateKind]]
    : [
        ...ENTERPRISE_IMPORT_COLUMNS[kind],
        ...["Wholesale Price", "Batch No", "Expiry Date"].filter((h) =>
          rows.some((r) => Object.hasOwn(r, h)),
        ),
      ];
  return (
    <div className="space-y-4">
      <SectionHeader
        title={
          templateKind
            ? templateKind === "products"
              ? "Bulk imports · Products template"
              : "Bulk imports · Stock template"
            : "Product & stock tools"
        }
        subtitle={`${ws.business_category ?? "Medicine"} · ${ws.business_type === "supplier" ? "Supplier" : "Retail"} workspace · all stock is scoped to the selected branch`}
      />
      <div className={`${cardCls} p-4 space-y-3`}>
        {!templateKind && (
          <>
            <div className="flex flex-wrap gap-2">
              {imports && (
                <button
                  className={mode === "import" ? primaryBtn : ghostBtn}
                  onClick={() =>
                    edit(() => {
                      setMode("import");
                      setRows([]);
                    })
                  }
                >
                  <FileSpreadsheet className="size-4" />
                  Template imports
                </button>
              )}
              {pricing && (
                <button
                  className={mode === "manual" ? primaryBtn : ghostBtn}
                  onClick={() =>
                    edit(() => {
                      setMode("manual");
                      setManualOpen(true);
                      setRows([]);
                    })
                  }
                >
                  <Plus className="size-4" />
                  Add product / receive stock
                </button>
              )}
            </div>
            <Field label="Record type">
              <select
                className={inputCls}
                value={kind}
                onChange={(e) =>
                  edit(() => {
                    setKind(e.target.value as "products" | "stock");
                    setRows([]);
                    setPage(0);
                  })
                }
              >
                <option value="products">Products catalogue</option>
                <option value="stock">Stock and pricing</option>
              </select>
            </Field>
          </>
        )}
        <p className="text-xs text-slate-500">
          {kind === "products"
            ? "Product Name · Barcode · Category · Min Stock · Type"
            : "Code · Product Name · Buy Price · Sell Price · Quantity"}
        </p>
        {kind === "products" && (
          <p className="text-xs text-slate-500">
            Catalogue only: existing prices are retained. Set prices when receiving stock for a new
            product.
          </p>
        )}
      </div>
      {!branch && <ImportBranchSetup ws={ws} />}
      {!serviceAvailable && (
        <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm">
          You can review this template locally. Ask the platform administrator to enable custom
          product and stock imports for this business before validating or saving.
        </p>
      )}
      {ws.business_type === "supplier" &&
        mode === "manual" &&
        kind === "products" &&
        manualOpen && (
          <SupplierProductForm
            references={{ category_name: categoryChoices.data ?? [] }}
            onClose={() => setManualOpen(false)}
            onSave={async (row) => {
              if (!serviceAvailable)
                throw new Error("Product entry is unavailable. Refresh this workspace.");
              await EntryService.save(ws.id, "products", row);
              setNoticeTone("success");
              setNotice("Product added successfully.");
              await Promise.allSettled([
                client.invalidateQueries({ predicate: ({ queryKey }) => queryKey.includes(ws.id) }),
              ]);
            }}
          />
        )}
      <EnterpriseEntryFrame
        manual={mode === "manual"}
        open={manualOpen && !(ws.business_type === "supplier" && kind === "products")}
        onClose={() => {
          if (!busy) setManualOpen(false);
        }}
      >
        <form
          onSubmit={validate}
          className={
            mode === "manual"
              ? "min-h-0 flex flex-1 flex-col overflow-hidden"
              : `${cardCls} p-4 space-y-4`
          }
        >
          <div className={mode === "manual" ? "min-h-0 flex-1 overflow-y-auto" : ""}>
            <fieldset
              disabled={busy}
              className={mode === "manual" ? "min-w-0 p-4 space-y-4" : "space-y-4"}
            >
              {mode === "import" ? (
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Import XLSX or CSV">
                    <input
                      aria-label="Enterprise import file"
                      type="file"
                      accept=".xlsx,.csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void loadFile(f);
                        e.target.value = "";
                      }}
                      className={inputCls}
                    />
                  </Field>
                  <button type="button" className={ghostBtn} onClick={() => void template()}>
                    <Download className="size-4" />
                    Download template
                  </button>
                </div>
              ) : kind === "products" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Product Name">
                    <input
                      required
                      className={inputCls}
                      value={name}
                      onChange={(e) => edit(() => setName(e.target.value))}
                    />
                  </Field>
                  <Field label="Barcode">
                    <input
                      className={inputCls}
                      value={barcode}
                      onChange={(e) => edit(() => setBarcode(e.target.value))}
                    />
                  </Field>
                  <Field label="Category">
                    <input
                      className={inputCls}
                      value={category}
                      onChange={(e) => edit(() => setCategory(e.target.value))}
                    />
                  </Field>
                  <Field label="Min Stock">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      className={inputCls}
                      value={minimum}
                      onChange={(e) => edit(() => setMinimum(e.target.value))}
                    />
                  </Field>
                  <Field label="Type">
                    <input className={inputCls} value="Stockable" readOnly />
                  </Field>
                </div>
              ) : (
                <>
                  {choices.error && (
                    <p role="alert">
                      Could not load products.{" "}
                      <button
                        type="button"
                        className={ghostBtn}
                        onClick={() => void choices.refetch()}
                      >
                        Retry
                      </button>
                    </p>
                  )}
                  <Field label="Product">
                    <select
                      required
                      className={inputCls}
                      value={product}
                      onChange={(e) =>
                        edit(() => {
                          setProduct(e.target.value);
                          const p = choices.data?.find((p) => p.id === e.target.value);
                          setCost(String(p?.cost_price ?? ""));
                          setRetail(
                            String(
                              config.allow_price_override
                                ? (p?.selling_price ?? "")
                                : priceFromMarkup(p?.cost_price ?? 0, config.retail_markup),
                            ),
                          );
                          setWholesale(
                            String(
                              config.allow_price_override
                                ? (p?.wholesale_price ?? "")
                                : priceFromMarkup(p?.cost_price ?? 0, config.wholesale_markup),
                            ),
                          );
                          setRetailPercent(
                            String(
                              (config.allow_price_override
                                ? markupFromPrice(p?.cost_price ?? 0, p?.selling_price ?? 0)
                                : null) ?? config.retail_markup,
                            ),
                          );
                          setWholesalePercent(
                            String(
                              (config.allow_price_override
                                ? markupFromPrice(p?.cost_price ?? 0, p?.wholesale_price ?? 0)
                                : null) ?? config.wholesale_markup,
                            ),
                          );
                        })
                      }
                    >
                      <option value="">
                        {choices.isPending
                          ? "Loading products…"
                          : "Choose product from this branch"}
                      </option>
                      {choices.data?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} · {p.strength || p.unit_of_measurement || ""} (
                          {p.sku || p.id.slice(0, 8)})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Quantity to add">
                      <input
                        required
                        type="number"
                        min="1"
                        step="1"
                        className={inputCls}
                        value={qty}
                        onChange={(e) => edit(() => setQty(e.target.value))}
                      />
                    </Field>
                    <Field label="Unit Cost (TZS)">
                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        className={inputCls}
                        value={cost}
                        onChange={(e) => changeCost(e.target.value)}
                      />
                    </Field>
                    {(["retail", "wholesale"] as const).map((which) => (
                      <div key={which} className="grid grid-cols-[minmax(0,1fr)_110px] gap-2">
                        <Field label={which === "retail" ? "Retail Price" : "Wholesale Price"}>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            readOnly={!config.allow_price_override}
                            className={inputCls}
                            value={which === "retail" ? retail : wholesale}
                            onChange={(e) => changePrice(which, e.target.value)}
                          />
                        </Field>
                        <Field label="Markup %">
                          <input
                            type="number"
                            step="any"
                            readOnly={!config.allow_price_override || Number(cost) <= 0}
                            className={inputCls}
                            value={
                              Number(cost) > 0
                                ? markupEditing === which
                                  ? which === "retail"
                                    ? retailPercent
                                    : wholesalePercent
                                  : (which === "retail" ? retailPercent : wholesalePercent) === ""
                                    ? ""
                                    : String(
                                        Number(
                                          Number(
                                            which === "retail" ? retailPercent : wholesalePercent,
                                          ).toFixed(4),
                                        ),
                                      )
                                : ""
                            }
                            onFocus={() => setMarkupEditing(which)}
                            onBlur={() => setMarkupEditing(null)}
                            placeholder="—"
                            onChange={(e) => changePercent(which, e.target.value)}
                          />
                        </Field>
                      </div>
                    ))}
                    <Field label="Total Cost (TZS)">
                      <output className={`${inputCls} block`}>
                        {cost !== "" && qty !== ""
                          ? (Number(cost) * Number(qty)).toLocaleString(undefined, {
                              maximumFractionDigits: 2,
                            })
                          : "—"}
                      </output>
                    </Field>
                    <Field label="Available Quantity (this branch)">
                      <output className={`${inputCls} block`}>{selected?.quantity ?? "—"}</output>
                    </Field>
                  </div>
                </>
              )}
              {kind === "stock" && (
                <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
                  <Field
                    label="Batch No"
                    hint={
                      mode === "import"
                        ? templateKind
                          ? "Required once for this file. Your five spreadsheet columns remain unchanged."
                          : "Default for rows without a Batch No column."
                        : ""
                    }
                  >
                    <input
                      ref={batchInput}
                      aria-label="Batch No"
                      aria-required={
                        mode === "manual" || rows.some((row) => !row["Batch No"]?.trim())
                      }
                      required={mode === "manual"}
                      className={inputCls}
                      value={batch}
                      onChange={(e) => edit(() => setBatch(e.target.value))}
                    />
                  </Field>
                  <Field
                    label="Expiry Date"
                    hint={
                      mode === "import"
                        ? "Required for rows without expiry. Enter the actual expiry; it is not read from the five-column template."
                        : "Use the actual expiry from the product packaging."
                    }
                  >
                    <input
                      ref={expiryInput}
                      aria-label="Expiry Date"
                      aria-required={
                        mode === "manual" || rows.some((row) => !row["Expiry Date"]?.trim())
                      }
                      required={mode === "manual"}
                      type="date"
                      className={inputCls}
                      value={expiry}
                      onChange={(e) => edit(() => setExpiry(e.target.value))}
                    />
                  </Field>
                </div>
              )}
              {kind === "stock" && mode === "import" && (
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={distinctCodes}
                    onChange={(e) => edit(() => setDistinctCodes(e.target.checked))}
                  />
                  Products with matching names are different products identified by their Codes.
                </label>
              )}
            </fieldset>
          </div>
          <footer
            className={mode === "manual" ? "relative z-10 shrink-0 border-t bg-white p-4" : ""}
          >
            <button
              className={primaryBtn}
              disabled={!serviceAvailable || !branch || busy || (mode === "import" && !rows.length)}
            >
              <Eye className="size-4" />
              {busy ? "Working…" : "Validate & preview"}
            </button>
          </footer>
        </form>
      </EnterpriseEntryFrame>
      {mode === "import" && (rows.length > 0 || !!templateKind) && (
        <section className={`${cardCls} p-4 space-y-3`}>
          <h3 className="font-bold">Review and edit source rows</h3>
          <div className="max-h-[420px] overflow-auto">
            <table aria-label="Template source rows" className="w-full text-xs">
              <thead>
                <tr>
                  {!templateKind && <th className="p-2 text-left">Row</th>}
                  {sourceColumns.map((h) => (
                    <th key={h} className="p-2 text-left whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row, i) => (
                  <tr key={page * 15 + i}>
                    {!templateKind && <td className="p-2">{page * 15 + i + 2}</td>}
                    {sourceColumns.map((h) => (
                      <td key={h} className="p-1">
                        <input
                          aria-label={`Row ${page * 15 + i + 2} ${h}`}
                          className="min-w-32 rounded-lg border px-2 py-2"
                          value={row[h] ?? ""}
                          disabled={busy}
                          onChange={(e) =>
                            edit(() =>
                              setRows((current) =>
                                current.map((r, n) =>
                                  n === page * 15 + i ? { ...r, [h]: e.target.value } : r,
                                ),
                              ),
                            )
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={sourceColumns.length} className="p-4 text-slate-500">
                      Upload the selected template to review its rows.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <button
              className={ghostBtn}
              disabled={page === 0 || busy}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </button>
            <span>
              {page + 1} / {Math.max(1, Math.ceil(rows.length / 15))} · {rows.length} rows
            </span>
            <button
              className={ghostBtn}
              disabled={(page + 1) * 15 >= rows.length || busy}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
      {preview && (
        <section className={`${cardCls} p-4 space-y-3`}>
          <h3 className="font-bold">
            Resolved preview · {preview.rows.length} {preview.rows.length === 1 ? "row" : "rows"}
          </h3>
          {kind === "stock" && (
            <p className="text-sm text-slate-600" role="status">
              {newProducts} new catalogue {newProducts === 1 ? "product" : "products"} will be
              created with this stock import. Existing products will be
              matched within this business and branch. Products and stock save together after
              review.
            </p>
          )}
          <div className="max-h-80 overflow-auto">
            <table aria-label="Validated template preview" className="w-full text-xs">
              {templateKind ? (
                <>
                  <thead>
                    <tr>
                      {ENTERPRISE_IMPORT_COLUMNS[templateKind].map((h) => (
                        <th className="p-2 text-left whitespace-nowrap" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(page * 15, page * 15 + 15).map((r) => (
                      <tr
                        key={r.row}
                        className={r.errors.length ? "border-t bg-red-50" : "border-t"}
                      >
                        {enterpriseTemplatePreviewValues(
                          templateKind,
                          r,
                          rows[r.row - 2] ?? {},
                        ).map((value, i) => (
                          <td key={i} className="p-2 whitespace-nowrap">
                            {value}
                            {kind === "stock" && i === 1 && r.create_product && (
                              <span className="ml-2 text-xs text-blue-700">New product</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead>
                    <tr>
                      {[
                        "Row",
                        "Product / SKU",
                        "Quantity",
                        "Unit cost",
                        "Retail",
                        "Wholesale",
                        "Total cost",
                        "Batch No",
                        "Expiry Date",
                        "Result",
                      ].map((h) => (
                        <th key={h} className="p-2 text-left whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(page * 15, page * 15 + 15).map((r) => (
                      <tr key={r.row} className="border-t">
                        <td className="p-2">{r.row}</td>
                        <td className="p-2 min-w-40">
                          {r.name}
                          <small className="block text-slate-500">
                            {r.product_id ? "Existing product" : "New product"} ·{" "}
                            {r.sku ?? "Unresolved"}
                          </small>
                        </td>
                        <td className="p-2">{r.quantity ?? "—"}</td>
                        <td className="p-2">{r.cost ?? "—"}</td>
                        <td className="p-2">{r.retail ?? "—"}</td>
                        <td className="p-2">{r.wholesale ?? "—"}</td>
                        <td className="p-2">{r.total_cost ?? "—"}</td>
                        <td className="p-2 whitespace-nowrap">{r.batch_number || "—"}</td>
                        <td className="p-2 whitespace-nowrap">{r.expiry_date || "—"}</td>
                        <td
                          className={`p-2 min-w-48 ${r.errors.length ? "text-red-700" : "text-emerald-700"}`}
                        >
                          {r.errors.join("; ") || "Ready"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
            </table>
          </div>
          {templateKind && preview.rows.some((r) => r.errors.length > 0) && (
            <ul role="alert" className="max-h-48 overflow-y-auto space-y-2 text-sm text-red-700">
              {preview.rows
                .filter((r) => r.errors.length > 0)
                .map((r) => (
                  <li key={r.row}>
                    Row {r.row} · {r.name}: {r.errors.join("; ")}
                  </li>
                ))}
            </ul>
          )}
          {preview.rows.length > 15 && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                className={ghostBtn}
                disabled={page === 0 || busy}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous preview rows
              </button>
              <span>
                Page {page + 1} of {Math.ceil(preview.rows.length / 15)}
              </span>
              <button
                className={ghostBtn}
                disabled={(page + 1) * 15 >= preview.rows.length || busy}
                onClick={() => setPage((p) => p + 1)}
              >
                Next preview rows
              </button>
            </div>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              disabled={!preview.valid || busy}
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I reviewed the new and matched products, prices, quantities and selected branch.
          </label>
          <button
            className={primaryBtn}
            disabled={!preview.valid || !confirmed || busy}
            onClick={() => void commit()}
          >
            <Check className="size-4" />
            {busy ? `Importing ${rows.length} records…` : "Save reviewed records"}
          </button>
        </section>
      )}
      <ImportFeedback
        message={notice}
        tone={noticeTone}
        reveal={noticeTone !== "info" || !!preview}
        focusTarget={
          missingStockDetail === "batch"
            ? batchInput
            : missingStockDetail === "expiry"
              ? expiryInput
              : undefined
        }
      />
    </div>
  );
}
