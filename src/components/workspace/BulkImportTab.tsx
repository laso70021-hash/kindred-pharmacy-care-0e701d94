import { useInventoryScope } from "@/hooks/useInventoryScope";
import { useEffect, useRef, useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { AgGridReact } from "ag-grid-react";

import { AllCommunityModule, themeQuartz, type ColDef } from "ag-grid-community";

import { useServerFn } from "@tanstack/react-start";

import { WorkspaceService } from "@/lib/pharmacy-service";

import type { Workspace } from "@/lib/pharmacy-types";

import { bulkImportCommand, type ImportCommand } from "@/lib/bulk-import.functions";

import {
  BULK_FIELDS,
  BULK_KEYS,
  BULK_LIMITS,
  googleSheetShortcutUrl,
  learnedMarkup,
  learnedQuantity,
  suggestedSellingPrice,
  bulkRowErrors,
  type BulkField,
  type BulkJob,
  type BulkMapping,
  type BulkRow,
} from "@/lib/bulk-import";

import { ImportsTab } from "./ImportsTab";

import "./bulk-import.css";

type Receipt = {
  id: string;
  name: string;
  quantity: number;
  batch_number: string | null;
  expiry_date: string | null;
};

type Review = {
  job: BulkJob;
  rows: BulkRow[];
  total: number;
  nextOffset: number;
  mapping: BulkMapping[];
  headers: string[];
  sample: string[];
  categories: string[];
  branchCode: string;
  receipts: Receipt[];
};

const modules = [AllCommunityModule];
const gridTheme = themeQuartz.withParams({
  backgroundColor: "var(--surface)",
  foregroundColor: "var(--ink)",
  headerBackgroundColor: "var(--head)",
  borderColor: "var(--line)",
  accentColor: "var(--accent)",
  fontFamily: "Inter, system-ui, sans-serif",
  fontSize: 13,
  wrapperBorderRadius: 0,
});

const panels: BulkField[] = [
  "selling_price",
  "quantity",
  "cost_price",
  "category_name",
  "expiry_date",
  "batch_number",
];

export function BulkImportTab({ ws }: { ws: Workspace }) {
  return <ImportWorkspace key={ws.id} ws={ws} />;
}

function ImportWorkspace({ ws }: { ws: Workspace }) {
  const call = useServerFn(bulkImportCommand),
    cache = useQueryClient();

  async function api<T>(data: ImportCommand): Promise<T> {
    return JSON.parse(await call({ data }));
  }

  const branches = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });

  const inventoryScope = useInventoryScope(ws, true, false);
  const setChosen = inventoryScope.setBranch;
  const [id, setId] = useState(""),
    [legacy, setLegacy] = useState<"products" | "suppliers" | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(""),
    [paste, setPaste] = useState<string | null>(null),
    [all, setAll] = useState(false),
    [filter, setFilter] = useState("All rows"),
    [panel, setPanel] = useState<BulkField>("selling_price"),
    [fill, setFill] = useState("30");

  const [previous, setPrevious] = useState("");
  const [dragging, setDragging] = useState(false);
  function replaceFile() {
    setPrevious(id);
    setId("");
    setPaste(null);
    setGoogle(null);
  }
  const [google, setGoogle] = useState<string | null>(null);

  const branch = inventoryScope.branch;

  useEffect(() => {
    setId("");
    setPrevious("");
  }, [branch]);
  useEffect(
    () => inventoryScope.registerBranchGuard?.(() => !busy),
    [inventoryScope.registerBranchGuard, busy],
  );
  const file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  const gate = useRef(false);

  const history = useQuery({
    queryKey: ["bulk-history", ws.id, branch],
    enabled: !!branch,
    queryFn: () => api<BulkJob[]>({ action: "history", pharmacyId: ws.id, branchId: branch }),
  });

  const review = useQuery({
    queryKey: ["bulk-review", ws.id, branch, id],
    enabled: !!id,
    queryFn: async () => {
      const result = await api<Review>({ action: "review", id });
      while (result.nextOffset < result.total) {
        const page = await api<Review>({ action: "review", id, offset: result.nextOffset });
        if (page.nextOffset <= result.nextOffset)
          throw new Error("Could not finish loading worksheet");
        result.rows.push(...page.rows);
        result.nextOffset = page.nextOffset;
      }
      return result;
    },
  });

  const [progress, setProgress] = useState("");
  const status = review.data?.job.status,
    step = review.data?.job.step;
  useEffect(() => {
    setProgress("");
    if (
      !id ||
      !status ||
      (!["uploading", "queued", "processing"].includes(status) &&
        !(status === "review" && step === 3))
    )
      return;
    const stream = new EventSource("/api/imports/progress?id=" + encodeURIComponent(id));
    stream.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setProgress(data.progress);
      if (
        (data.status === "review" && data.step === 4) ||
        ["failed", "partial"].includes(data.status)
      ) {
        stream.close();
        void cache.invalidateQueries({ queryKey: ["bulk-review", ws.id, branch, id] });
      }
    };
    return () => stream.close();
  }, [id, status, step, branch, ws.id, cache]);
  const view = review.data,
    rows = view?.rows.filter((r) => r.status === "review") ?? [];

  const errors = (r: BulkRow) => ({
    ...r.errors_json,
    ...bulkRowErrors(r, view?.categories ?? [], view?.branchCode ?? ""),
  });

  const ready = rows.filter((r) => r.mode !== "skip" && !Object.keys(errors(r)).length);

  const corrected = rows.filter((r) =>
    Object.values(r.meta_json).some((m) => m?.source === "corrected"),
  );

  const shown =
    filter === "Corrected"
      ? corrected
      : filter === "Needs info"
        ? rows.filter((r) => Object.keys(errors(r)).length)
        : rows;

  const missing = rows.filter((r) => r.mode !== "skip" && !r.values_json[panel]);
  const markup = learnedMarkup(rows),
    qty = learnedQuantity(rows);

  const suggest = (r: BulkRow, k: BulkField) =>
    r.values_json[k]
      ? ""
      : k === "selling_price" && markup !== null && r.values_json.cost_price
        ? String(suggestedSellingPrice(Number(r.values_json.cost_price), markup))
        : k === "quantity" && qty
          ? qty
          : (r.meta_json[k]?.suggestion ?? "");

  const needed = rows.filter((r) => Object.keys(errors(r)).length > 0).length;
  const suggested = missing.filter((r) => suggest(r, panel));
  const examplesTyped = rows.filter(
    (r) =>
      r.meta_json[panel]?.source === "user" &&
      Number(r.values_json[panel]) > 0 &&
      (panel !== "selling_price" || Number(r.values_json.cost_price) > 0),
  ).length;
  const panelRows = rows.filter(
    (r) => r.mode !== "skip" && (!r.values_json[panel] || r.meta_json[panel]?.source === "user"),
  );
  const [panelLimit, setPanelLimit] = useState(100);
  const reading =
    busy.startsWith("Reading") ||
    busy.startsWith("Fixing") ||
    busy.startsWith("Matching") ||
    ["queued", "processing", "uploading"].includes(status ?? "") ||
    (status === "review" && step === 3);
  const phase = busy.startsWith("Matching")
    ? 4
    : busy.startsWith("Fixing")
      ? 3
      : step && step < 4
        ? Math.max(1, step)
        : 1;
  async function run(label: string, fn: () => Promise<void>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(label);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not complete this action");
    } finally {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["bulk-review", ws.id, branch] }),
        cache.invalidateQueries({ queryKey: ["bulk-history", ws.id, branch] }),
      ]);
      gate.current = false;
      setBusy("");
    }
  }

  async function enrich(job: string) {
    while (await api<boolean>({ action: "enrich", id: job })) {
      setBusy("Matching categories and forms…");
    }
  }

  async function importGoogleSheet(url: string, branchId = branch) {
    url = googleSheetShortcutUrl(JSON.stringify({ url: url.trim() }));
    const job = await api<BulkJob>({ action: "google", pharmacyId: ws.id, branchId, url });
    setId(job.id);
    await enrich(job.id);
  }

  async function connectGoogleSheet(link: string) {
    const url = googleSheetShortcutUrl(JSON.stringify({ url: link.trim() }));
    const destination = await api<string>({
      action: "connect",
      pharmacyId: ws.id,
      branchId: branch,
    });
    const state = new URL(destination).searchParams.get("state");
    if (!state) throw new Error("Could not start the Google connection. Please try again.");
    sessionStorage.setItem("bulk-sheet:" + ws.id, JSON.stringify({ state, branch, url }));
    location.assign(destination);
  }

  useEffect(() => {
    const match = /^#imports\/connected\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!match || !branches.data) return;
    const key = "bulk-sheet:" + ws.id;
    const raw = sessionStorage.getItem(key);
    window.history.replaceState(
      window.history.state,
      "",
      location.pathname + location.search + "#imports",
    );
    if (!raw) {
      setGoogle("");
      return;
    }
    sessionStorage.removeItem(key);
    let pending;
    try {
      pending = JSON.parse(raw);
    } catch {
      setGoogle("");
      return;
    }
    if (
      pending?.state !== match[1] ||
      typeof pending.url !== "string" ||
      !branches.data.some((b) => b.id === pending.branch && b.is_active)
    ) {
      setGoogle("");
      setMessage("Select an active branch and paste your Google Sheets link.");
      return;
    }
    setChosen(pending.branch);
    setGoogle(pending.url);
    void run("Reading Google Sheet…", () => importGoogleSheet(pending.url, pending.branch));
  }, [branches.data, ws.id]);

  async function start(kind: "paste" | "blank" | "upload", upload?: File) {
    if (!branch) throw new Error("Select an active branch first.");

    if (upload && (!upload.size || upload.size > BULK_LIMITS.bytes))
      throw new Error("Choose a file up to 20 MB.");

    if (upload && /\.gsheet$/i.test(upload.name)) {
      if (upload.size > 65536)
        throw new Error("Choose a Google Sheets shortcut or paste the document link.");
      return importGoogleSheet(googleSheetShortcutUrl(await upload.text()));
    }

    const job = await api<BulkJob>({
      action: "start",
      pharmacyId: ws.id,
      branchId: branch,
      kind,
      name: upload?.name ?? (kind === "paste" ? "Pasted stock list" : "Blank sheet"),
      text: kind === "paste" ? (paste ?? "") : undefined,
      size: upload?.size,
    });

    setId(job.id);
    if (upload) {
      for (let offset = 0; offset < upload.size; offset += BULK_LIMITS.partBytes) {
        const blob = upload.slice(offset, offset + BULK_LIMITS.partBytes);
        const bytes = await new Promise<string>((ok, no) => {
          const reader = new FileReader();
          reader.onload = () => ok(String(reader.result).split(",")[1]!);
          reader.onerror = no;
          reader.readAsDataURL(blob);
        });
        await api({ action: "part", id: job.id, index: offset / BULK_LIMITS.partBytes, bytes });
      }
      let outcome: string | boolean;
      do {
        outcome = await api<string | boolean>({ action: "finish", id: job.id });
      } while (outcome === "continue");
      if (outcome === "queued") return;
    }

    if (kind !== "blank") {
      setBusy("Fixing names and spelling…");
      await enrich(job.id);
    }
  }

  async function edit(edits: Extract<ImportCommand, { action: "edit" }>["edits"]) {
    for (let n = 0; n < edits.length; n += 200)
      await api({ action: "edit", id, edits: edits.slice(n, n + 200) });
  }

  function change(r: BulkRow, k: BulkField, value: string, bulk = false) {
    void run("Saving…", async () => {
      await edit([{ id: r.id, revision: r.revision, values: { [k]: value }, bulk }]);
      if (k === "name") await enrich(id);
    });
  }

  async function template(format: "csv" | "xlsx") {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[...BULK_KEYS]]), "Products");
    XLSX.writeFile(wb, "Products-template." + format);
  }

  const fields = BULK_FIELDS.filter((f) => all || f.core);

  const grid = useRef<AgGridReact<BulkRow>>(null);

  const cols: ColDef<BulkRow>[] = [
    {
      headerName: "#",
      width: 58,
      cellRenderer: ({ data: r }: { data?: BulkRow }) =>
        r ? (
          <>
            <span className="ix">{r.row_index + 1}</span>
            <i className={"dot " + (Object.keys(errors(r)).length ? "bad" : "ok")}>
              {Object.keys(errors(r)).length || "✓"}
            </i>
          </>
        ) : null,
      pinned: "left",
      valueGetter: (p) =>
        p.data
          ? String(p.data.row_index + 1) + " " + (Object.keys(errors(p.data)).length || "✓")
          : "",
    },
    ...fields.map((f): ColDef<BulkRow> => ({
      colId: f.key,
      headerName: f.label,
      headerComponent: () => {
        const column = view?.mapping.find((m) => m.target === f.key);
        const sub = [
          ["cost_price", "selling_price"].includes(f.key) ? "TSh" : "",
          column ? "← " + view?.headers[column.source] : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <div className="import-col-head">
            {f.label}
            {["name", "quantity", "cost_price", "selling_price", "category_name"].includes(
              f.key,
            ) && <i className="rq">*</i>}
            <small>{sub}</small>
          </div>
        );
      },
      cellClass: (p) =>
        p.data
          ? [
              "bi-" + (p.data.meta_json[f.key]?.source ?? "empty"),
              ["quantity", "cost_price", "selling_price", "min_stock_level"].includes(f.key)
                ? "bi-number"
                : "",
              !p.value && suggest(p.data, f.key) ? "bi-ghost" : "",
              !p.value && errors(p.data)[f.key] ? "bi-required" : "",
            ].join(" ")
          : "",
      width: f.width,
      pinned: f.key === "name" ? "left" : null,
      editable: !busy,
      valueGetter: (p) => p.data?.values_json[f.key] ?? "",
      valueFormatter: (p) =>
        p.value ||
        (p.data && suggest(p.data, f.key)
          ? "↹ " + suggest(p.data, f.key)
          : p.data && errors(p.data)[f.key]
            ? "Required"
            : ""),
      tooltipValueGetter: (p) =>
        p.data?.meta_json[f.key]?.source === "corrected"
          ? "Covlo corrected from " + p.data.meta_json[f.key]?.original
          : p.data && errors(p.data)[f.key],
      cellStyle: (p) => ({
        backgroundColor:
          p.data && errors(p.data)[f.key]
            ? "var(--miss)"
            : p.data?.meta_json[f.key]?.source === "ai"
              ? "var(--ai)"
              : p.data?.meta_json[f.key]?.source === "corrected"
                ? "var(--fix)"
                : "var(--surface)",
      }),
    })),
  ];

  if (legacy)
    return (
      <>
        <button className="underline" onClick={() => setLegacy(null)}>
          Back to product bulk import
        </button>
        <ImportsTab ws={ws} initialModule={legacy} />
      </>
    );

  return (
    <div className="bulk-import">
      <div className="wrap">
        <header className="head">
          <h1>Bulk import</h1>
          <div className="ctrls">
            <label>
              Module
              <select
                disabled={!!busy}
                value="products"
                onChange={(e) => {
                  if (e.target.value === "customers")
                    setMessage("Customer imports are unavailable in this product worksheet.");
                  else setLegacy(e.target.value === "suppliers" ? "suppliers" : "products");
                }}
              >
                <option value="products">Products</option>
                <option value="customers">Customers</option>
                <option value="suppliers">Suppliers</option>
                <option value="other">Other import modules</option>
              </select>
            </label>
            {(["csv", "xlsx"] as const).map((t) => (
              <button
                className="btn"
                key={t}
                onClick={() => void run("Downloading…", () => template(t))}
              >
                {t === "csv" ? "CSV" : "Excel"} template
              </button>
            ))}
          </div>
        </header>

        {view?.job.committed_at && !view.job.undone_at && (
          <div className="card banner">
            Imported {view.job.summary_json["saved"]} rows.{" "}
            {needed > 0 && needed + " incomplete rows stay in the sheet."}{" "}
            <button
              className="btn"
              disabled={!!busy}
              onClick={() =>
                void run("Reversing import…", async () => {
                  await api({ action: "undo", id });
                  await cache.invalidateQueries({ queryKey: ["ws", ws.id] });
                })
              }
            >
              Undo
            </button>
          </div>
        )}

        {view?.receipts.map((r) => (
          <form
            className="card ibar"
            key={r.id}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run("Receiving stock…", async () => {
                await api({
                  action: "receive",
                  id,
                  receipt: r.id,
                  batch: String(f.get("batch")),
                  expiry: String(f.get("expiry")),
                });
              });
            }}
          >
            <b>
              {r.name} · {r.quantity} held
            </b>
            <input
              className="f"
              aria-label="Batch number"
              name="batch"
              required
              defaultValue={r.batch_number ?? ""}
            />
            <input
              className="f"
              aria-label="Expiry"
              name="expiry"
              type="date"
              required
              defaultValue={r.expiry_date ?? ""}
            />
            <button className="btn" disabled={!!busy}>
              Confirm receipt
            </button>
          </form>
        ))}
        {reading && (
          <section className="card" role="status" aria-live="polite">
            <div className="scan">
              {[
                "Reading document",
                "Finding product columns",
                "Fixing names and spelling",
                "Matching categories and forms",
              ].map((label, i) => (
                <div
                  key={label}
                  className={i + 1 <= phase ? "on" : ""}
                  aria-current={i + 1 === phase ? "step" : undefined}
                >
                  <span className="tick">{i + 1 < phase ? "✓" : i + 1 === phase ? "…" : ""}</span>
                  {label}
                </div>
              ))}
              {progress && <small>{progress}</small>}
            </div>
          </section>
        )}
        {busy && !reading && (
          <div role="status" className="card scan">
            {busy}
          </div>
        )}

        {(message || review.error || history.error || branches.error) && (
          <p role="alert">{message || String(review.error ?? history.error ?? branches.error)}</p>
        )}

        {reading ? null : !id || view?.job.status === "committed" ? (
          <section
            className={"card drop" + (dragging ? " over" : "")}
            onDragEnter={() => setDragging(true)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) void run("Reading document…", () => start("upload", f));
            }}
          >
            <div className="dz">
              <h2>Drop your stock list here</h2>
              <p>
                Excel, CSV, plain text, PDF, images, Word or Google Sheets. Covlo reads it, matches
                your columns, fixes names and tells you what is missing.
              </p>
              <div className="acts">
                <button className="btn pri" onClick={() => file.current?.click()}>
                  Choose file
                </button>
                <button className="btn" onClick={() => camera.current?.click()}>
                  Scan with camera
                </button>
                <button className="btn" onClick={() => setPaste(paste === null ? "" : null)}>
                  Paste text
                </button>
                <button
                  className="btn"
                  onClick={() => void run("Opening sheet…", () => start("blank"))}
                >
                  Blank sheet
                </button>
              </div>
              <div className="acts">
                {[
                  "Excel",
                  "Workbook (many sheets)",
                  "Plain text",
                  "CSV",
                  "PDF",
                  "Image",
                  "Word",
                  "Google Sheet",
                ].map((x) => (
                  <span className="chip" key={x}>
                    {x}
                  </span>
                ))}
              </div>
              <button className="link" onClick={() => setGoogle(google === null ? "" : null)}>
                Import from a Google Sheet link
              </button>
              {google !== null && (
                <div className="acts">
                  <input
                    aria-label="Google Sheet URL"
                    autoFocus
                    type="url"
                    placeholder="Paste your Google Sheets link"
                    className="f"
                    value={google}
                    onChange={(e) => setGoogle(e.target.value)}
                  />
                  <button
                    className="btn"
                    disabled={!google.trim() || !!busy || !branch}
                    onClick={() =>
                      void run("Reading Google Sheet…", () => importGoogleSheet(google))
                    }
                  >
                    Import
                  </button>
                  <button
                    className="link"
                    disabled={!google.trim() || !!busy || !branch}
                    onClick={() =>
                      void run("Connecting Google Sheets…", () => connectGoogleSheet(google))
                    }
                  >
                    Connect my Google account
                  </button>
                </div>
              )}
              {paste !== null && (
                <>
                  <textarea
                    aria-label="Stock list"
                    className="f w-full"
                    value={paste}
                    onChange={(e) => setPaste(e.target.value)}
                  />
                  <button
                    className="btn pri"
                    disabled={!paste.trim() || !!busy}
                    onClick={() => void run("Reading document…", () => start("paste"))}
                  >
                    Read with Covlo
                  </button>
                </>
              )}
              {previous && (
                <button className="link" onClick={() => setId(previous)}>
                  Back to sheet
                </button>
              )}
            </div>
            <aside className="side">
              <p className="note">
                Rows with missing batch or expiry details create product records. Their quantities
                become available after you verify the receipt.
              </p>
            </aside>
            {[false, true].map((cam) => (
              <input
                key={String(cam)}
                hidden
                ref={cam ? camera : file}
                type="file"
                accept={
                  cam
                    ? "image/*"
                    : ".gsheet,.xlsx,.xlsm,.xls,.ods,.csv,.tsv,.txt,.pdf,.doc,.docx,.rtf,.jpg,.jpeg,.png,.webp,.heic,.heif"
                }
                capture={cam ? "environment" : undefined}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void run("Reading document…", () => start("upload", f));
                }}
              />
            ))}
          </section>
        ) : (
          <div className="sheet-review">
            <div className="bar">
              <div className="file">
                <b>{view?.job.file_name ?? "Loading worksheet…"}</b>
                <span className="chip">{view?.job.file_type || view?.job.status}</span>
                {(view?.job.sheet_names.length ?? 0) > 1 && (
                  <label className="sheet-label">
                    Sheet{" "}
                    <select
                      aria-label="Worksheet"
                      value={view?.job.selected_sheet}
                      onChange={(e) =>
                        void run("Opening sheet…", async () => {
                          await api({ action: "sheet", id, sheet: e.target.value });
                        })
                      }
                    >
                      {view?.job.sheet_names.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                )}
                <button className="link" disabled={!!busy} onClick={replaceFile}>
                  Replace file
                </button>
              </div>
              {view && (
                <span className="chip">
                  Covlo corrected {corrected.length} names · filled{" "}
                  {rows.reduce(
                    (n, r) =>
                      n + Object.values(r.meta_json).filter((m) => m?.source === "ai").length,
                    0,
                  )}{" "}
                  cells
                </span>
              )}
            </div>

            {progress && <p role="status">{progress}</p>}
            {view?.job.error_message && <p role="alert">{view.job.error_message}</p>}

            {view?.job.warnings_json.map((w) => (
              <p key={w}>{w}</p>
            ))}

            {view && ["review", "partial", "committed", "undone"].includes(view.job.status) && (
              <>
                <details className="card map" hidden={!view.headers.length}>
                  <summary>
                    Column mapping: {view.mapping.filter((m) => m.target).length} of{" "}
                    {view.headers.length} columns matched
                  </summary>
                  <div className="mapbody">
                    {view.mapping.map((m) => (
                      <label className="mc" key={m.source}>
                        <b>{view.headers[m.source]}</b>
                        <small>e.g. {view.sample[m.source]}</small>
                        <select
                          disabled={!!busy || !!view.job.committed_at}
                          value={m.target ?? ""}
                          onChange={(e) =>
                            void run("Rebuilding worksheet…", async () => {
                              await api({
                                action: "map",
                                id,
                                mapping: view.mapping.map((x) =>
                                  x.source === m.source
                                    ? { ...x, target: (e.target.value as BulkField) || null }
                                    : x,
                                ),
                              });
                            })
                          }
                        >
                          <option value="">Skip this column</option>
                          {BULK_FIELDS.map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                        <small>{Math.round(m.confidence * 100)}% sure</small>
                      </label>
                    ))}
                  </div>
                </details>

                <div className="work">
                  <section className="card min-w-0">
                    <div className="tools">
                      <div className="tabs">
                        {["All rows", "Needs info", "Corrected"].map((f) => (
                          <button
                            className={"tab " + (f === filter ? "on" : "")}
                            key={f}
                            onClick={() => setFilter(f)}
                          >
                            {f}{" "}
                            {f === "All rows"
                              ? rows.length
                              : f === "Corrected"
                                ? corrected.length
                                : rows.filter((r) => Object.keys(errors(r)).length).length}
                          </button>
                        ))}
                      </div>
                      <button className="btn sm" onClick={() => setAll(!all)}>
                        {all ? "Show core columns" : "Show all 21 columns"}
                      </button>
                      <button
                        className="btn sm"
                        disabled={!!busy}
                        onClick={() => void run("Adding row…", () => edit([{ values: {} }]))}
                      >
                        Add row
                      </button>
                    </div>
                    <div className="legend">
                      {(
                        [
                          ["Filled by Covlo", "--ai"],
                          ["Corrected", "--fix"],
                          ["Needs info", "--miss"],
                        ] as const
                      ).map(([label, color]) => (
                        <span key={label} className="lg">
                          <i style={{ background: "var(" + color + ")" }} />
                          {label}
                        </span>
                      ))}
                      <span className="lg">
                        <b>↹</b>Suggestion, press Tab
                      </span>
                      <span className="lg">Paste from Excel works</span>
                    </div>
                    <div
                      style={{ height: "min(58vh,540px)", minHeight: 240 }}
                      onPaste={(e) => {
                        if (
                          !/[\t\n]/.test(e.clipboardData.getData("text/plain")) &&
                          grid.current?.api.getEditingCells().length
                        )
                          return;
                        const focus = grid.current?.api.getFocusedCell();
                        if (!focus || busy) return;
                        const col = fields.findIndex((f) => f.key === focus.column.getColId());
                        if (col < 0) return;
                        e.preventDefault();
                        const lines = e.clipboardData
                          .getData("text/plain")
                          .replace(/\r/g, "")
                          .replace(/\n$/, "")
                          .split("\n");
                        void run("Pasting cells…", () =>
                          edit(
                            lines.map((s, i) => {
                              const row = shown[focus.rowIndex + i];
                              return {
                                id: row?.id,
                                revision: row?.revision,
                                values: Object.fromEntries(
                                  s
                                    .split("\t")
                                    .flatMap((v, j) =>
                                      fields[col + j] ? [[fields[col + j]!.key, v]] : [],
                                    ),
                                ),
                                bulk: true,
                              };
                            }),
                          ),
                        );
                      }}
                    >
                      <AgGridReact
                        ref={grid}
                        onCellKeyDown={(p) => {
                          if (!("column" in p)) return;
                          const k = p.column.getColId() as BulkField;
                          if (
                            (p.event as KeyboardEvent)?.key === "Tab" &&
                            p.data &&
                            suggest(p.data, k)
                          )
                            change(p.data, k, suggest(p.data, k), true);
                        }}
                        enterNavigatesVertically
                        enterNavigatesVerticallyAfterEdit
                        rowHeight={36}
                        headerHeight={40}
                        theme={gridTheme}
                        modules={modules}
                        rowData={shown}
                        columnDefs={cols}
                        readOnlyEdit
                        singleClickEdit
                        getRowId={(p) => p.data.id}
                        onCellEditRequest={(p) =>
                          change(p.data, p.column.getColId() as BulkField, String(p.newValue ?? ""))
                        }
                      />
                    </div>

                    <div className="ibar">
                      <span>
                        <b style={{ color: "var(--good)" }}>{ready.length} ready</b> ·{" "}
                        {rows.filter((r) => Object.keys(errors(r)).length).length} need info
                      </span>
                      <div className="acts">
                        <button className="btn" disabled={!!busy} onClick={replaceFile}>
                          Start over
                        </button>
                        <button
                          className="btn pri"
                          disabled={!ready.length || !!busy}
                          onClick={() =>
                            void run("Importing ready rows…", async () => {
                              await api({ action: "commit", id });
                              await cache.invalidateQueries({ queryKey: ["ws", ws.id] });
                            })
                          }
                        >
                          Import {ready.length}{" "}
                          {ready.length === rows.length && rows.length ? "products" : "ready rows"}
                        </button>
                      </div>
                    </div>
                  </section>

                  <aside className="card cov">
                    <div className="cov-h">
                      <span className="logo">C</span>
                      <div>
                        <b>Covlo</b>
                        <small>
                          {rows.length - ready.length
                            ? rows.length - ready.length + " products need details"
                            : "Everything is filled in"}
                        </small>
                      </div>
                    </div>
                    <div className="ptabs">
                      {panels.map((k) => (
                        <button
                          key={k}
                          className={"pt " + (k === panel ? "on" : "")}
                          onClick={() => {
                            setPanel(k);
                            setFill(k === "selling_price" ? "30" : "");
                          }}
                        >
                          {BULK_FIELDS.find((f) => f.key === k)?.label}{" "}
                          <b>{rows.filter((r) => !r.values_json[k]).length || "✓"}</b>
                        </button>
                      ))}
                    </div>
                    {ready.length === rows.length && !panelRows.length ? (
                      <p className="learn">All set. Every row has the details it needs.</p>
                    ) : (
                      <>
                        <div className="learn">
                          {panel === "selling_price" ? (
                            markup === null ? (
                              <>
                                <b>
                                  {examplesTyped >= 3
                                    ? "Your prices vary a lot"
                                    : "Type 3 selling prices"}
                                </b>
                                <span>
                                  {examplesTyped >= 3
                                    ? "Add a couple more and Covlo will look for a pattern again."
                                    : "Covlo learns your markup and suggests the rest."}
                                </span>
                                <span
                                  aria-label={examplesTyped + " pricing examples"}
                                  className="dots"
                                >
                                  {[0, 1, 2].map((i) => (
                                    <i key={i} className={i < examplesTyped ? "f" : ""} />
                                  ))}
                                </span>
                              </>
                            ) : (
                              <>
                                <b>Covlo learned your pricing</b>
                                <span>
                                  From your {examplesTyped} prices: selling price is buying price
                                  plus about {Math.round(markup * 100)}%.
                                </span>
                              </>
                            )
                          ) : panel === "quantity" ? (
                            <>
                              <b>
                                {qty
                                  ? "You often use " + qty
                                  : "Quantity is not in your file for some rows"}
                              </b>
                              <span>
                                Enter it below. After 3 entries Covlo suggests the most common
                                value.
                              </span>
                            </>
                          ) : panel === "cost_price" ? (
                            <>
                              <b>Buying price comes from the invoice</b>
                              <span>Type it below or fill all empty rows at once.</span>
                            </>
                          ) : panel === "category_name" ? (
                            <>
                              <b>
                                {suggested.length
                                  ? "Covlo has a guess for " + suggested.length + " products"
                                  : "Pick a category"}
                              </b>
                              <span>Choose from your category list.</span>
                            </>
                          ) : (
                            <>
                              <b>
                                {panel === "expiry_date" ? "Expiry" : "Batch"} is not in your file
                              </b>
                              <span>
                                Enter it per product or fill all empty rows.{" "}
                                {panel === "expiry_date" && "Use YYYY-MM-DD."} Quantities stay in
                                receipt review until both details are verified.
                              </span>
                            </>
                          )}
                          <button
                            className="btn sm"
                            hidden={!suggested.length}
                            disabled={!!busy}
                            onClick={() =>
                              void run("Applying suggestions…", () =>
                                edit(
                                  missing
                                    .filter((r) => suggest(r, panel))
                                    .map((r) => ({
                                      id: r.id,
                                      revision: r.revision,
                                      values: { [panel]: suggest(r, panel) },
                                      bulk: true,
                                    })),
                                ),
                              )
                            }
                          >
                            {panel === "category_name"
                              ? "Accept " + suggested.length + " guesses"
                              : "Apply to " + suggested.length + " rows"}
                          </button>
                        </div>
                        <div className="bulk">
                          {panel === "selling_price" ? "Or set markup" : "Set all empty to"}{" "}
                          <input
                            className="f"
                            aria-label={panel === "selling_price" ? "Markup percent" : "Bulk value"}
                            value={fill}
                            list={panel === "category_name" ? "bulk-categories" : undefined}
                            onChange={(e) => setFill(e.target.value)}
                          />
                          {panel === "selling_price" ? " % " : ""}
                          <button
                            className="btn sm"
                            disabled={
                              !fill.trim() ||
                              !missing.length ||
                              !!busy ||
                              (panel === "selling_price" &&
                                (!Number.isFinite(Number(fill)) || Number(fill) < 0))
                            }
                            onClick={() =>
                              void run("Filling cells…", () =>
                                edit(
                                  missing
                                    .filter(
                                      (r) =>
                                        panel !== "selling_price" ||
                                        Number(r.values_json.cost_price) > 0,
                                    )
                                    .map((r) => ({
                                      id: r.id,
                                      revision: r.revision,
                                      values: {
                                        [panel]:
                                          panel === "selling_price"
                                            ? String(
                                                suggestedSellingPrice(
                                                  Number(r.values_json.cost_price),
                                                  Number(fill) / 100,
                                                ),
                                              )
                                            : fill,
                                      },
                                      bulk: true,
                                    })),
                                ),
                              )
                            }
                          >
                            Apply{panel === "selling_price" ? " to empty" : ""}
                          </button>
                        </div>
                        {panelRows.slice(0, panelLimit).map((r) => (
                          <div
                            className={"qrow" + (r.values_json[panel] ? " done" : "")}
                            key={panel + r.id}
                          >
                            <div className="nm">
                              <span>{r.values_json.name || "Row " + (r.row_index + 1)}</span>
                              {panel === "selling_price" && r.values_json.cost_price && (
                                <small>cost {r.values_json.cost_price}</small>
                              )}
                            </div>
                            <div className="qin">
                              <input
                                className="f pin"
                                aria-label={
                                  panel +
                                  " for " +
                                  (r.values_json.name || "row " + (r.row_index + 1))
                                }
                                defaultValue={r.values_json[panel]}
                                readOnly={!!busy}
                                list={panel === "category_name" ? "bulk-categories" : undefined}
                                placeholder={suggest(r, panel) || "Enter value"}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const pins = Array.from(
                                      e.currentTarget
                                        .closest("aside")!
                                        .querySelectorAll<HTMLInputElement>("input.pin"),
                                    );
                                    const next = pins[pins.indexOf(e.currentTarget) + 1];
                                    if (next) next.focus();
                                    else e.currentTarget.blur();
                                  }
                                  if (
                                    e.key === "Tab" &&
                                    !e.shiftKey &&
                                    !e.currentTarget.value &&
                                    suggest(r, panel)
                                  )
                                    e.currentTarget.value = suggest(r, panel);
                                }}
                                onBlur={(e) => {
                                  if (e.target.value !== r.values_json[panel])
                                    change(
                                      r,
                                      panel,
                                      e.target.value,
                                      !!suggest(r, panel) && e.target.value === suggest(r, panel),
                                    );
                                }}
                              />
                              {suggest(r, panel) && (
                                <button
                                  className="use"
                                  onClick={() => change(r, panel, suggest(r, panel), true)}
                                >
                                  Use {suggest(r, panel)}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        {panelRows.length > panelLimit && (
                          <button className="link" onClick={() => setPanelLimit((n) => n + 100)}>
                            Show more products
                          </button>
                        )}
                        <datalist id="bulk-categories">
                          {view.categories.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </datalist>
                      </>
                    )}
                  </aside>
                </div>

                {rows
                  .filter((r) => r.mode === "unresolved" || r.mode === "skip")
                  .map((r) => (
                    <div className="card ibar" key={r.id}>
                      {r.values_json.name} · {r.match_label}
                      {(
                        (r.mode === "skip" && !r.existing_product_id
                          ? ["new", "skip"]
                          : ["update_stock", "skip"]) as ("new" | "skip" | "update_stock")[]
                      ).map((mode) => (
                        <button
                          className="btn"
                          key={mode}
                          disabled={!!busy || (mode === "update_stock" && !r.existing_product_id)}
                          onClick={() =>
                            void run("Saving match…", () =>
                              edit([{ id: r.id, revision: r.revision, values: {}, mode }]),
                            )
                          }
                        >
                          {mode === "new"
                            ? "Include row"
                            : mode === "skip"
                              ? r.mode === "skip"
                                ? "Skipped"
                                : "Skip"
                              : "Update stock"}
                        </button>
                      ))}
                    </div>
                  ))}
              </>
            )}
          </div>
        )}

        <section className="card hist" aria-label="Import history">
          <div className="scroll">
            <table className="h">
              <thead>
                <tr>
                  {["Date", "File", "Module", "Saved", "Failed", "Result"].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.data?.map((j) => (
                  <tr key={j.id}>
                    <td>{new Date(j.created_at).toLocaleDateString()}</td>
                    <td>
                      <button className="link" disabled={!!busy} onClick={() => setId(j.id)}>
                        {j.file_name}
                      </button>
                    </td>
                    <td>Products</td>
                    <td>{j.summary_json["saved"] ?? 0}</td>
                    <td>{j.summary_json["failed"] ?? 0}</td>
                    <td>{j.status}</td>
                  </tr>
                ))}
                {!history.data?.length && (
                  <tr>
                    <td colSpan={6}>
                      {history.isLoading
                        ? "Loading history…"
                        : history.error
                          ? "Import history unavailable."
                          : "No imports for this branch yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
