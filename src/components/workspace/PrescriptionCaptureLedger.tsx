import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileUp, FileText } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { PrescriptionService } from "@/lib/pharmacy-service";
import { formatDateDeterministic } from "@/lib/utils";
import { CovloDocumentReview } from "./CovloDocumentReview";
import { cardCls, Empty, primaryBtn, SectionHeader } from "./ws-ui";

/** Supplier owner archive only. No dispensing, charging or clinical approval controls. */
export function PrescriptionCaptureLedger({ ws }: { ws: Workspace }) {
  const [review, setReview] = useState(false);
  const {
    data: rows = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["ws", ws.id, "rx-capture", ws.active_branch_id ?? null],
    queryFn: () => PrescriptionService.supplierLedger(ws.id, ws.active_branch_id ?? null),
    enabled: ws.business_type === "supplier" && (ws.role === "owner" || ws.role === "admin"),
  });
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Prescription document ledger"
        subtitle="Owner-only source records for this business. Captured prescriptions remain pending; this ledger does not authorize dispensing or create sales."
        action={
          <button
            className={primaryBtn}
            disabled={!ws.active_branch_id}
            onClick={() => setReview(true)}
          >
            <FileUp className="size-4" />
            Extract prescription
          </button>
        }
      />
      {!ws.active_branch_id && (
        <p className="text-sm text-slate-500">
          Choose an assigned branch to capture a prescription document.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          Could not load the permitted prescription ledger.
        </p>
      ) : isLoading ? (
        <Empty>Loading ledger…</Empty>
      ) : !rows.length ? (
        <Empty>No captured prescriptions in this scope.</Empty>
      ) : (
        rows.map((rx) => (
          <article key={rx.id} className={`${cardCls} p-4 space-y-2`}>
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-indigo-600" />
              <strong className="text-sm">{rx.patient_name}</strong>
              <span className="ml-auto rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-800">
                {rx.status}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {formatDateDeterministic(rx.created_at)}
              {rx.prescriber ? ` · ${rx.prescriber}` : ""}
            </p>
            <ul className="text-sm space-y-1">
              {rx.items.map((item, index) => (
                <li key={index}>
                  {item.quantity} × {item.name}
                  {item.instructions ? ` · ${item.instructions}` : ""}
                </li>
              ))}
            </ul>
            {rx.notes && <p className="whitespace-pre-wrap text-xs text-slate-500">{rx.notes}</p>}
          </article>
        ))
      )}
      {review && (
        <CovloDocumentReview
          key={`${ws.id}:${ws.active_branch_id}`}
          ws={ws}
          initialKind="prescription"
          onClose={() => setReview(false)}
        />
      )}
    </div>
  );
}
