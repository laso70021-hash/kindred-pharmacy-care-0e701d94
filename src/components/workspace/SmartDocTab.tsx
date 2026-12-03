import { lazy, Suspense, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, Globe, Loader2 } from "lucide-react";
import { WorkspaceService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { extractSmartDoc } from "@/lib/smart-doc.functions";
import { smartDocCsv, smartDocRequest, type SmartDocResult } from "@/lib/smart-doc";
import { Button } from "@/components/ui/button";
import { inputCls } from "./ws-ui";
import { hasPermission } from "@/lib/access";
import { DataMapBusinessCanvas } from "./DataMapBusinessCanvas";

const SmartImport = lazy(() => import("./SmartImport"));
const TmdaMedicineLibrary = lazy(() => import("./TmdaMedicineLibrary"));

export function SmartDocTab({ ws }: { ws: Workspace }) {
  const [view, setView] = useState<"web" | "documents" | "library" | "inventory">("documents");
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-violet-100 bg-gradient-to-r from-violet-50 via-white to-blue-50 p-5">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-violet-600 p-3 text-white">
            <FileText className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold text-slate-950">Smart Doc</h2>
            <p className="text-sm text-slate-600">
              Classify and review Excel, CSV, PDF, Word and images. Route valid business documents
              to the correct module; save historical reports separately from transactions and stock.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="Smart Doc sources">
          {hasPermission(ws, "documents.upload", ws.active_branch_id ?? null, true) && (
            <Button variant="outline" onClick={() => setView("documents")}>
              <FileText className="mr-2 h-4 w-4" />
              Analyze a document or report
            </Button>
          )}
          <Button
            role="tab"
            aria-selected={view === "documents"}
            variant={view === "documents" ? "default" : "outline"}
            onClick={() => setView("documents")}
          >
            <FileText className="mr-2 h-4 w-4" />
            AI scan &amp; import
          </Button>
          {hasPermission(ws, "documents.import", ws.active_branch_id ?? null, true) &&
            hasPermission(ws, "products.import", ws.active_branch_id ?? null, true) && (
              <Button
                role="tab"
                aria-selected={view === "inventory"}
                variant={view === "inventory" ? "default" : "outline"}
                onClick={() => setView("inventory")}
              >
                Inventory datasheet
              </Button>
            )}
          <Button
            role="tab"
            aria-selected={view === "web"}
            variant={view === "web" ? "default" : "outline"}
            onClick={() => setView("web")}
          >
            <Globe className="mr-2 h-4 w-4" />
            Website extraction
          </Button>
          <Button
            role="tab"
            aria-selected={view === "library"}
            variant={view === "library" ? "default" : "outline"}
            onClick={() => setView("library")}
          >
            <FileText className="mr-2 h-4 w-4" />
            TMDA medicine library
          </Button>
        </div>
      </div>
      {view === "library" ? (
        <Suspense fallback={<p role="status">Opening TMDA library…</p>}>
          <TmdaMedicineLibrary key={`${ws.id}:${ws.active_branch_id ?? ""}`} ws={ws} />
        </Suspense>
      ) : view === "web" ? (
        <SmartDocWebsite key={`${ws.id}:${ws.active_branch_id ?? ""}`} ws={ws} />
      ) : view === "documents" ? (
        <DataMapBusinessCanvas
          key={`${ws.id}:${ws.active_branch_id ?? ""}:${ws.access?.revision ?? ""}`}
          ws={ws}
        />
      ) : hasPermission(ws, "documents.import", ws.active_branch_id ?? null, true) &&
        hasPermission(ws, "products.import", ws.active_branch_id ?? null, true) ? (
        <Suspense fallback={<p role="status">Opening document workspace…</p>}>
          <SmartImport key={ws.id} ws={ws} autoPrepare />
        </Suspense>
      ) : (
        <p className="rounded-xl border bg-white p-4 text-sm">
          Use “Analyze a document or report” above. Inventory import additionally requires
          documents.import and products.import for this branch.
        </p>
      )}
    </section>
  );
}

function SmartDocWebsite({ ws }: { ws: Workspace }) {
  const extract = useServerFn(extractSmartDoc);
  const { data: branches = [] } = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  const [branchId, setBranchId] = useState(ws.active_branch_id ?? "");
  const [scraperId, setScraperId] = useState("");
  const [urls, setUrls] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SmartDocResult | null>(null);
  const [page, setPage] = useState(0);
  const requestLock = useRef(false);
  const columns = [...new Set(result?.rows.flatMap((row) => Object.keys(row)) ?? [])];
  const clear = () => {
    setResult(null);
    setPage(0);
    setError("");
  };
  async function run(more = false) {
    if (requestLock.current) return;
    const checked = smartDocRequest.safeParse({
      pharmacyId: ws.id,
      branchId,
      scraperId: Number(scraperId),
      urls: [
        ...new Set(
          urls
            .split(/\r?\n/)
            .map((url) => url.trim())
            .filter(Boolean),
        ),
      ],
      ...(more && result?.next ? { next: result.next } : {}),
    });
    if (!checked.success) {
      setError(
        checked.error.issues[0]?.message ?? "Check the branch, scraper ID and website URLs.",
      );
      return;
    }
    requestLock.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await extract({ data: checked.data });
      setResult((previous) => ({
        ...next,
        rows: more ? [...(previous?.rows ?? []), ...next.rows] : next.rows,
        failedPages: next.failedPages + (more ? (previous?.failedPages ?? 0) : 0),
      }));
      if (!more) setPage(0);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Website extraction failed. Please try again.",
      );
    } finally {
      requestLock.current = false;
      setBusy(false);
    }
  }
  function download() {
    if (!result?.rows.length) return;
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", smartDocCsv(result.rows)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "smart-doc-extraction.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="space-y-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
        className="space-y-4 rounded-2xl border bg-white p-5"
      >
        <div>
          <h3 className="font-semibold">Extract from a website</h3>
          <p className="mt-1 text-sm text-slate-500">
            Use your trained Minexa scraper with pages that share the same layout. Extracted values
            remain unchanged in this preview.
          </p>
        </div>
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">
            Branch
            <select
              className={inputCls}
              value={branchId}
              required
              onChange={(event) => {
                setBranchId(event.target.value);
                clear();
              }}
            >
              <option value="">Choose a branch</option>
              {branches
                .filter((branch) => branch.is_active)
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            Minexa scraper ID
            <input
              className={inputCls}
              type="number"
              min="1"
              step="1"
              required
              value={scraperId}
              onChange={(event) => {
                setScraperId(event.target.value);
                clear();
              }}
              placeholder="Your trained scraper ID"
            />
          </label>
          <label className="space-y-1 text-sm font-medium sm:col-span-2">
            Website URLs
            <textarea
              className={`${inputCls} min-h-28`}
              required
              value={urls}
              onChange={(event) => {
                setUrls(event.target.value);
                clear();
              }}
              placeholder="https://… (one public page URL per line, up to 10)"
            />
          </label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || !branchId || !scraperId || !urls.trim()}>
            {busy ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Globe className="mr-2 h-4 w-4" />
            )}
            {busy ? "Extracting…" : "Extract preview"}
          </Button>
          <span className="text-xs text-slate-500">
            Uses your Minexa credits. Does not insert inventory records.
          </span>
        </div>
        <a
          className="text-sm text-violet-700 underline"
          href="https://www.minexa.ai/page/api-docs"
          target="_blank"
          rel="noreferrer"
        >
          Minexa scraper setup and API documentation
        </a>
      </form>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {result ? (
        <section
          className="overflow-hidden rounded-2xl border bg-white"
          aria-label="Smart Doc preview"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div>
              <h3 className="font-semibold">Source preview</h3>
              <p role="status" className="text-sm text-slate-500">
                {result.rows.length} extracted rows
                {result.failedPages ? ` · ${result.failedPages} empty or failed results` : ""}
              </p>
            </div>
            <Button variant="outline" disabled={!result.rows.length || busy} onClick={download}>
              <Download className="mr-2 h-4 w-4" />
              Download CSV
            </Button>
          </div>
          {result.rows.length ? (
            <div className="max-h-[55vh] overflow-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50">
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column}
                        className="whitespace-nowrap border-b px-4 py-3 font-semibold"
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.slice(page * 50, (page + 1) * 50).map((row, index) => (
                    <tr key={index} className="even:bg-slate-50">
                      {columns.map((column) => (
                        <td
                          key={column}
                          className="min-w-44 max-w-sm whitespace-pre-wrap break-words border-b px-4 py-3"
                        >
                          {row[column] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p-6 text-sm text-slate-500">
              No rows were found. Check that these pages match your trained scraper.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                disabled={page === 0}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>
              <span className="text-sm">
                Page {page + 1} of {Math.max(1, Math.ceil(result.rows.length / 50))}
              </span>
              <Button
                variant="outline"
                disabled={(page + 1) * 50 >= result.rows.length}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
            {result.next && (
              <Button disabled={busy} onClick={() => void run(true)}>
                Extract remaining pages
              </Button>
            )}
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed bg-white p-8 text-center text-slate-500">
          <Globe className="mx-auto mb-3 h-8 w-8 text-violet-400" />
          <p>Your extracted data will appear here.</p>
          <p className="mt-1 text-sm">Every row includes its original source URL.</p>
        </div>
      )}
    </div>
  );
}
