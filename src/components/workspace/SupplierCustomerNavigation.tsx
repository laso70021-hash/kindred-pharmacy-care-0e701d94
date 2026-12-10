import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";

export function SupplierCustomerNavigation({
  ws,
  onOpen,
}: {
  ws: Workspace;
  onOpen: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const searchId = useId();
  const query = useQuery({
    queryKey: ["supplier-customers", ws.id, ws.access?.revision],
    queryFn: () => SupplierSalesService.customers(ws.id),
    staleTime: 15000,
  });
  const rows = (query.data ?? []).filter((c) =>
    `${c.full_name} ${c.phone ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div className="px-3 py-2 space-y-1">
      <label className="sr-only" htmlFor={searchId}>
        Search customer directory
      </label>
      <input
        id={searchId}
        className="w-full rounded-lg border border-slate-700 bg-slate-800 p-2 text-xs text-white"
        placeholder="Find customer…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {query.isPending ? (
        <p className="text-xs py-2">Loading customers…</p>
      ) : query.isError ? (
        <button className="text-xs text-amber-300 py-2" onClick={() => void query.refetch()}>
          Reload customer directory
        </button>
      ) : (
        rows.slice(0, 25).map((c) => (
          <button
            key={c.id}
            className="block w-full text-left rounded-lg p-2 text-xs hover:bg-slate-800"
            onClick={() => onOpen(c.id)}
          >
            <b>{c.full_name}</b>
            <span className="block text-slate-500">{c.phone}</span>
          </button>
        ))
      )}
      {query.data && !rows.length && (
        <p className="text-xs py-2 text-slate-500">No matching customers.</p>
      )}
      {rows.length > 25 && (
        <p className="text-[10px] text-slate-500">Search to narrow {rows.length} customers.</p>
      )}
    </div>
  );
}
