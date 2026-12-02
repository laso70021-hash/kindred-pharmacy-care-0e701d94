import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Search, ExternalLink } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { searchTmdaMedicines } from "@/lib/tmda-reference.functions";
import { Button } from "@/components/ui/button";
import { inputCls } from "./ws-ui";

export default function TmdaMedicineLibrary({ ws }: { ws: Workspace }) {
  const search = useServerFn(searchTmdaMedicines);
  const [query, setQuery] = useState(""),
    [term, setTerm] = useState(""),
    [page, setPage] = useState(0);
  const [branchId, setBranchId] = useState(ws.active_branch_id ?? "");
  const { data: branches = [] } = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(query);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);
  const result = useQuery({
    queryKey: ["tmda-library", ws.id, branchId, term, page],
    queryFn: () => search({ data: { pharmacyId: ws.id, branchId, query: term, page } }),
    enabled: !!branchId,
    retry: false,
    staleTime: 60000,
  });
  const data = result.data;
  return (
    <section
      className="space-y-4 rounded-2xl border bg-white p-5"
      aria-label="TMDA medicine library"
    >
      <div className="flex items-center gap-3">
        <BookOpen className="h-6 w-6 text-violet-600" />
        <div>
          <h3 className="text-lg font-semibold">TMDA medicine library</h3>
          <p className="text-sm text-slate-500">
            Official medicine references for Smart Import validation and autofill.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-52 text-sm">
          Branch
          <select
            className={inputCls}
            value={branchId}
            onChange={(event) => {
              setBranchId(event.target.value);
              setPage(0);
            }}
          >
            <option value="">Choose a branch</option>
            {branches
              .filter((item) => item.is_active)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        </label>
        <label className="min-w-60 flex-1 text-sm">
          Search medicines
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              className={`${inputCls} pl-9`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Brand, generic, ingredient, manufacturer or registration…"
            />
          </div>
        </label>
      </div>
      {result.isFetching && (
        <p role="status" className="text-sm text-slate-500">
          Loading TMDA references…
        </p>
      )}
      {result.error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">
          {result.error instanceof Error ? result.error.message : "Could not load TMDA references."}
        </p>
      )}
      {data && (
        <>
          <div className="rounded-xl bg-violet-50 p-3 text-sm text-slate-700">
            <strong>
              {data.catalogueCount.toLocaleString()} medicine records ·{" "}
              {data.publicationCount.toLocaleString()} linked publications
            </strong>
            <p>
              Source retrieved:{" "}
              {new Date(data.retrievedAt).toLocaleString("en-GB", {
                timeZone: "Africa/Dar_es_Salaam",
              })}{" "}
              (East Africa time)
            </p>
            <p className="mt-1">{data.coverageNote}</p>
            <p className="mt-1">
              Registration validity dates describe marketing authorization; they are never stock
              expiry dates. Reference records do not create inventory.
            </p>
          </div>
          {data.warnings.map((note) => (
            <p
              key={note}
              role="status"
              className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
            >
              {note}
            </p>
          ))}
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {data.rows.map((item) => (
              <article key={item.id} className="rounded-xl border p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h4 className="font-semibold text-slate-950">{item.brand || item.generic}</h4>
                  <span className="text-xs text-slate-500">{item.registrationNumber}</span>
                </div>
                <p className="text-sm">
                  {item.generic} · {item.dosageForm}
                </p>
                {item.activeIngredient && (
                  <p className="mt-1 text-sm text-slate-600">{item.activeIngredient}</p>
                )}
                <p className="mt-2 text-xs text-slate-500">
                  {item.classification} · Manufacturer: {item.manufacturer || "Not published"}
                  {item.manufacturerCountry ? ` (${item.manufacturerCountry})` : ""}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  TMDA source status: {item.registrationStatus || "Not published"}
                  {item.registrationValidUntil
                    ? ` · Authorization valid until ${item.registrationValidUntil}`
                    : ""}
                </p>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-sm text-violet-700 underline"
                >
                  Verify with TMDA <ExternalLink className="h-3 w-3" />
                </a>
              </article>
            ))}
            {!data.rows.length && (
              <p className="p-6 text-center text-slate-500">
                No matching reference found. This does not establish that a product is unregistered.
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span>{data.total.toLocaleString()} matching records</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                disabled={page === 0 || result.isFetching}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </Button>
              <span>Page {page + 1}</span>
              <Button
                variant="outline"
                disabled={(page + 1) * 20 >= data.total || result.isFetching}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </Button>
            </div>
          </div>
          {!!data.publications.length && (
            <div className="space-y-2 border-t pt-3">
              <h4 className="font-semibold">
                Related TMDA publications — verify the exact formulation
              </h4>
              {data.publications.map((item) => (
                <a
                  className="block text-sm text-violet-700 underline"
                  key={`${item.url}:${item.product}`}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.product} — {item.generic} ({item.kind})
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
