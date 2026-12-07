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

  const [chosen, setChosen] = useState(""),
    [id, setId] = useState(""),
    [legacy, setLegacy] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(""),
    [paste, setPaste] = useState<string | null>(null),
    [all, setAll] = useState(false),
    [filter, setFilter] = useState("All rows"),
    [panel, setPanel] = useState<BulkField>("selling_price"),
    [fill, setFill] = useState("");

  const [google, setGoogle] = useState<string | null>(null);

  const branch = chosen || branches.data?.find((b) => b.is_active && b.code)?.id || "";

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

  async function start(kind: "paste" | "blank" | "upload", upload?: File) {
    if (!branch) throw new Error("Select an active branch first.");

    if (upload && (!upload.size || upload.size > BULK_LIMITS.bytes))
      throw new Error("Choose a file up to 20 MB.");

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
      width: 75,
      pinned: "left",
      valueGetter: (p) =>
        p.data
          ? String(p.data.row_index + 1) + " " + (Object.keys(errors(p.data)).length || "✓")
          : "",
    },
    ...fields.map((f): ColDef<BulkRow> => ({
      colId: f.key,
      headerName: f.label,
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
        <button className="underline" onClick={() => setLegacy(false)}>
          Back to product bulk import
        </button>
        <ImportsTab ws={ws} />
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
              <select disabled={!!busy} value="products" onChange={() => setLegacy(true)}>
                <option value="products">Products</option>
                <option>Other import modules</option>
              </select>
            </label>
            <label>
              Branch
              <select
                disabled={!!busy}
                value={branch}
                onChange={(e) => {
                  setId("");
                  setChosen(e.target.value);
                }}
              >
                {branches.data
                  ?.filter((b) => b.is_active && b.code)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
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

        {busy && (
          <div role="status" className="card scan">
            {busy}
          </div>
        )}

        {(message || review.error || history.error || branches.error) && (
          <p role="alert">{message || String(review.error ?? history.error ?? branches.error)}</p>
        )}

        {!id ? (
          <section
            className="card drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void run("Reading document…", () => start("upload", f));
            }}
          >
            <div className="dz">
              <h2>Drop your stock list here</h2>
              <p>
                Excel, CSV, PDF, photo or Word. Covlo reads it, matches your columns, fixes names
                and tells you what is missing.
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
                    className="f"
                    value={google}
                    onChange={(e) => setGoogle(e.target.value)}
                  />
                  <button
                    className="btn"
                    disabled={!google}
                    onClick={() =>
                      void run("Reading Google Sheet…", async () => {
                        const j = await api<BulkJob>({
                          action: "google",
                          pharmacyId: ws.id,
                          branchId: branch,
                          url: google,
                        });
                        setId(j.id);
                        await enrich(j.id);
                      })
                    }
                  >
                    Import
                  </button>
                  <button
                    className="link"
                    onClick={() =>
                      void run("Connecting Google Sheets…", async () => {
                        location.assign(
                          await api<string>({
                            action: "connect",
                            pharmacyId: ws.id,
                            branchId: branch,
                          }),
                        );
                      })
                    }
                  >
                    Connect private Sheets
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
            </div>
            <aside className="side">
              <h3>Try an example</h3>
              {["Supplier stock list", "Workbook with 3 sheets", "Filled product template"].map(
                (title, index) => (
                  <button
                    key={title}
                    className="ex"
                    onClick={() =>
                      void run("Downloading example…", async () => {
                        const x = await import("xlsx"),
                          book = x.utils.book_new();
                        const source =
                          index === 0
                            ? [
                                ["Product", "Qty", "Buying price"],
                                ...Array.from({ length: 18 }, (_, i) => [
                                  "Example stock item " + (i + 1),
                                  i % 6 === 0 ? "" : i + 1,
                                  i === 3 ? "" : 100 + i * 10,
                                ]),
                              ]
                            : [
                                [...BULK_KEYS],
                                BULK_KEYS.map(
                                  (k) =>
                                    (
                                      ({
                                        name: "Example stock item",
                                        quantity: "3",
                                        cost_price: "100",
                                        selling_price: "150",
                                        category_name: "Replace with your category",
                                      }) as Record<string, string>
                                    )[k] ?? "",
                                ),
                              ];
                        for (const tab of index === 1
                          ? ["Warehouse A", "Warehouse B", "Warehouse C"]
                          : ["Products"])
                          x.utils.book_append_sheet(book, x.utils.aoa_to_sheet(source), tab);
                        x.writeFile(book, title + ".xlsx");
                      })
                    }
                  >
                    <b>{title}</b>
                    <small>Download sample workbook</small>
                  </button>
                ),
              )}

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
                    : ".xlsx,.xlsm,.xls,.ods,.csv,.tsv,.txt,.pdf,.doc,.docx,.rtf,.heic,image/*"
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
          <>
            <div className="bar">
              <b>{view?.job.file_name ?? "Loading worksheet…"}</b>
              <span className="chip">{view?.job.file_type || view?.job.status}</span>
              {view && (
                <span className="chip">
                  Covlo corrected {corrected.length} rows, filled{" "}
                  {rows.reduce(
                    (n, r) =>
                      n + Object.values(r.meta_json).filter((m) => m?.source === "ai").length,
                    0,
                  )}{" "}
                  cells
                </span>
              )}
              <button className="link" disabled={!!busy} onClick={() => setId("")}>
                Replace file
              </button>
              {(view?.job.sheet_names.length ?? 0) > 1 && (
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
              )}
            </div>

            {progress && <p role="status">{progress}</p>}
            {view?.job.error_message && <p role="alert">{view.job.error_message}</p>}

            {view?.job.warnings_json.map((w) => (
              <p key={w}>{w}</p>
            ))}

            {view && ["review", "partial", "committed", "undone"].includes(view.job.status) && (
              <>
                <details className="card map">
                  <summary>
                    Column mapping · {view.mapping.filter((m) => m.target).length} of{" "}
                    {view.headers.length} columns matched
                  </summary>
                  <div className="mapbody">
                    {view.mapping.map((m) => (
                      <label className="mc" key={m.source}>
                        {view.headers[m.source]} <small>{view.sample[m.source]}</small>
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
                            {f}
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
                      Filled by Covlo · Corrected · Needs info · ↹ Tab accepts a suggestion
                    </div>
                    <div
                      style={{ height: "min(58vh,540px)", minHeight: 240 }}
                      onPaste={(e) => {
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
                        theme={themeQuartz}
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
                        {ready.length} ready,{" "}
                        {rows.filter((r) => Object.keys(errors(r)).length).length} need info
                      </span>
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
                        Import {ready.length} ready rows
                      </button>
                    </div>
                  </section>

                  <aside className="card cov">
                    <h2>Covlo</h2>
                    <div className="ptabs">
                      {panels.map((k) => (
                        <button
                          key={k}
                          className={"pt " + (k === panel ? "on" : "")}
                          onClick={() => {
                            setPanel(k);
                            setFill("");
                          }}
                        >
                          {BULK_FIELDS.find((f) => f.key === k)?.label}{" "}
                          <b>{rows.filter((r) => !r.values_json[k]).length}</b>
                        </button>
                      ))}
                    </div>
                    <div className="learn">
                      {panel === "selling_price"
                        ? markup === null
                          ? "Enter three selling prices to learn your markup."
                          : "Learned markup " + Math.round(markup * 100) + "%"
                        : panel === "quantity"
                          ? "Enter three quantities to find a repeated amount."
                          : "Complete missing values or accept a suggestion."}
                      <button
                        className="btn sm"
                        disabled={!!busy || !missing.some((r) => suggest(r, panel))}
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
                        Apply suggestions
                      </button>
                    </div>
                    <input
                      className="f"
                      aria-label="Bulk value"
                      value={fill}
                      list={panel === "category_name" ? "bulk-categories" : undefined}
                      onChange={(e) => setFill(e.target.value)}
                    />
                    <button
                      className="btn sm"
                      disabled={!fill || !missing.length || !!busy}
                      onClick={() =>
                        void run("Filling cells…", () =>
                          edit(
                            missing.map((r) => ({
                              id: r.id,
                              revision: r.revision,
                              values: { [panel]: fill },
                              bulk: true,
                            })),
                          ),
                        )
                      }
                    >
                      Fill {missing.length} missing cells
                    </button>
                    {missing.slice(0, 100).map((r) => (
                      <label key={r.id}>
                        {r.values_json.name || "Row " + (r.row_index + 1)}
                        <input
                          className="f w-full"
                          aria-label={panel}
                          list={panel === "category_name" ? "bulk-categories" : undefined}
                          placeholder={suggest(r, panel) || "Enter value"}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          onBlur={(e) => {
                            if (e.target.value) change(r, panel, e.target.value);
                          }}
                        />
                      </label>
                    ))}
                    <datalist id="bulk-categories">
                      {view.categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </datalist>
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

                {view.job.committed_at && !view.job.undone_at && (
                  <div className="card banner">
                    Imported {view.job.summary_json["saved"]} rows.{" "}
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

                {view.receipts.map((r) => (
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
              </>
            )}
          </>
        )}

        <section className="card p-4">
          <h2>Import history</h2>
          {history.isLoading ? (
            "Loading history…"
          ) : history.data?.length ? (
            <div className="scroll">
              <table className="grid">
                <thead>
                  <tr>
                    {["Date", "File", "Module", "Saved", "Failed", "Result"].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history.data.map((j) => (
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
                </tbody>
              </table>
            </div>
          ) : (
            "No imports for this branch yet."
          )}
        </section>
      </div>
    </div>
  );
}
