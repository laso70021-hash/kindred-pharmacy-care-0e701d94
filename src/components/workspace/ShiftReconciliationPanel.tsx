import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShiftService } from "@/lib/shift-service";
import { errorText, inputCls, primaryBtn, ghostBtn } from "./ws-ui";
const money = (value: number) =>
  `TZS ${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value)}`;
export function ShiftReconciliationPanel({
  shiftId,
  pharmacyId,
}: {
  shiftId: string;
  pharmacyId: string;
}) {
  const qc = useQueryClient(),
    result = useQuery({
      queryKey: ["shift", pharmacyId, "reconciliation", shiftId],
      queryFn: () => ShiftService.reconciliation(shiftId),
    });
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const r = result.data;
  if (result.isLoading) return <p>Loading reconciliation…</p>;
  if (result.error) return <p role="alert">{errorText(result.error)}</p>;
  if (!r)
    return (
      <p className="text-xs text-slate-500">
        No blind declaration has been submitted for this shift.
      </p>
    );
  const recorded = r.rows.reduce((n, row) => n + row.recorded, 0),
    declared = r.rows.reduce((n, row) => n + row.declared, 0),
    variance = r.variance;
  const review = async (decision: "approved" | "flagged") => {
    setBusy(true);
    try {
      await ShiftService.reviewReconciliation(shiftId, r.revision, decision, note);
      await qc.invalidateQueries({ queryKey: ["shift", pharmacyId] });
      toast.success("Reconciliation review recorded");
      setNote("");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rounded-xl border border-slate-200 p-4 space-y-3">
      <h3 className="font-black">Blind cash reconciliation</h3>
      <p className="text-xs">
        Submitted {new Date(r.submitted_at).toLocaleString()} ·{" "}
        {r.status === "pending" ? "Pending review" : r.status}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr>
              <th className="text-left p-2">Payment method</th>
              <th>System recorded</th>
              <th>Cashier declared</th>
              <th>Variance</th>
            </tr>
          </thead>
          <tbody>
            {[...r.rows, { method: "Total", recorded, declared, variance }].map((row) => (
              <tr key={row.method} className="border-t">
                <td className="p-2 font-semibold">{row.method}</td>
                <td className="text-right">{money(row.recorded)}</td>
                <td className="text-right">{money(row.declared)}</td>
                <td className="text-right">{money(row.variance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={variance < 0 ? "text-rose-700 font-bold" : "font-bold"}>
        {variance < 0
          ? `Shortage ${money(-variance)}`
          : variance > 0
            ? `Surplus ${money(variance)}`
            : "Amounts match"}{" "}
        · {r.status === "pending" ? "Pending review" : r.status}
      </p>
      <p className="text-xs">
        Cash compares the physical drawer count with receipts plus opening float, less refunds,
        paid-outs and drops. Declarations are locked.
      </p>
      <p className="whitespace-pre-wrap text-sm">Cashier notes: {r.notes || "—"}</p>
      {r.exceptions.map((e) => (
        <p key={e} className="text-amber-800 text-xs">
          {e}
        </p>
      ))}
      {r.review_note && <p className="text-sm">Review note: {r.review_note}</p>}
      <textarea
        aria-label="Reconciliation review note"
        placeholder="Management review note (required)"
        className={inputCls}
        maxLength={5000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex gap-2">
        <button
          className={primaryBtn}
          disabled={busy || !note.trim() || r.exceptions.length > 0}
          onClick={() => void review("approved")}
        >
          Approve reconciliation
        </button>
        <button
          className={ghostBtn}
          disabled={busy || !note.trim()}
          onClick={() => void review("flagged")}
        >
          Flag handover
        </button>
      </div>
      <details>
        <summary className="text-xs cursor-pointer">Reconciliation audit history</summary>
        <ul className="text-xs space-y-1 mt-2">
          {r.audit.map((entry, i) => (
            <li key={i}>
              {new Date(entry.at).toLocaleString()} · {entry.action} · {entry.actor}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
