import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { DataMapBusinessService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { hasPermission } from "@/lib/access";
import { BUSINESS_DESTINATIONS, type BusinessDocumentAnalysis } from "@/lib/datamap-business";
import { ghostBtn, errorText } from "./ws-ui";

/** Historical uploads are evidence alongside reports, never input to revenue totals. */
export function BusinessDocumentArchive({ ws }: { ws: Workspace }) {
  const { user } = useAuth();
  const [page, setPage] = useState(0),
    [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: [
      "datamap-business",
      user?.id,
      ws.id,
      ws.active_branch_id,
      ws.access?.revision,
      "report-archive",
      page,
    ],
    queryFn: () => DataMapBusinessService.archives(ws.id, ws.active_branch_id, page * 50),
    enabled: open && hasPermission(ws, "documents.view", ws.active_branch_id ?? null),
    retry: false,
  });
  return (
    <details
      className="rounded-xl border bg-white p-4 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="font-semibold cursor-pointer">
        Historical uploaded business reports · DataMap
      </summary>
      <p className="my-2 text-slate-500">
        Uploaded reports are retained separately. Their revenue is never added to recorded sales.
      </p>
      {query.isLoading && <p role="status">Loading authorized historical documents…</p>}
      {query.error && <p role="alert">{errorText(query.error)}</p>}
      {query.data?.map((report) => (
        <article key={report.id} className="border-t py-3">
          <b>{report.file_name}</b>
          <p>
            {report.starts_on ?? "Period unknown"} – {report.ends_on ?? "Period unknown"} ·{" "}
            {BUSINESS_DESTINATIONS[
              report.document_type as BusinessDocumentAnalysis["document_type"]
            ]?.label ?? report.document_type}
          </p>
          <details>
            <summary>Inspect extracted report</summary>
            <p>{report.payload.summary}</p>
            {report.payload.records.map((row, i) => (
              <div key={i} className="my-2">
                <b>{row.section}</b>
                {row.fields.map((field, j) => (
                  <p key={j}>
                    {field.key}: {field.value ?? "Not found in source"}
                  </p>
                ))}
              </div>
            ))}
          </details>
        </article>
      ))}
      {query.isSuccess && !query.data.length && (
        <p>No historical reports in this authorized scope.</p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          className={ghostBtn}
          disabled={!page || query.isFetching}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </button>
        <button
          className={ghostBtn}
          disabled={query.data?.length !== 50 || query.isFetching}
          onClick={() => setPage((p) => p + 1)}
        >
          Load more
        </button>
      </div>
    </details>
  );
}
