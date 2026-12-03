import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WholesaleService, type ReceivedOrderEntry } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { errorText, inputCls, primaryBtn, ghostBtn } from "./ws-ui";
export function OrderResolutionPanel({
  order,
  ws,
  side,
}: {
  order: ReceivedOrderEntry;
  ws: Workspace;
  side: "buyer" | "supplier";
}) {
  const { user } = useAuth();
  const qc = useQueryClient(),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["order-case", user?.id, ws.id, order.id, ws.access?.revision],
    queryFn: () => WholesaleService.resolutionDetails(order.id),
    refetchInterval: 15000,
  });
  const detail = query.data,
    record = detail?.case,
    canAct = side === "buyer" ? order.canReceive : order.canManage;
  const act = async (action: string) => {
    if (!record || busy) return;
    setBusy(true);
    setError("");
    try {
      await WholesaleService.resolutionAction(order.id, action, note, record.revision);
      setNote("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["order-case"] }),
        qc.invalidateQueries({ queryKey: ["resolution-cases"] }),
        qc.invalidateQueries({ queryKey: ["received-order-ledger"] }),
        qc.invalidateQueries({ queryKey: ["wholesale"] }),
      ]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (query.error) return <p role="alert">{errorText(query.error)}</p>;
  if (!record) return query.isPending ? <p>Loading resolution history...</p> : null;
  return (
    <section
      className="rounded-xl border border-amber-200 p-4 space-y-3"
      aria-label="Order resolution"
    >
      <h3 className="font-bold">Resolution Center - {record.state}</h3>
      <p>{record.note}</p>
      <ul className="space-y-1 text-sm">
        {record.item_issues.map((i) => (
          <li key={i.item_id}>
            <b>{order.items.find((p) => p.id === i.item_id)?.name ?? "Order product"}</b>:{" "}
            {i.condition.replaceAll("_", " ")}
            {i.note && <> - {i.note}</>}
          </li>
        ))}
      </ul>
      {record.proposal_note && (
        <p className="rounded-lg bg-blue-50 p-3 text-sm">
          <b>Source proposal:</b> {record.proposal_note}
        </p>
      )}
      <p className="text-xs text-slate-500">
        Agreement releases the receipt hold only. No quantities are changed and no stock is added
        here. Replacement, return or refund arrangements must be documented and verified separately.
      </p>
      {detail.events.length > 0 && (
        <ol className="space-y-2 text-sm max-h-52 overflow-auto">
          {detail.events.map((e) => (
            <li key={e.id} className="border-l-2 pl-3">
              <b>{e.action.replaceAll("_", " ")}</b> - {e.note}
              <div className="text-xs text-slate-500">
                {new Date(e.created_at).toLocaleString()}
              </div>
            </li>
          ))}
        </ol>
      )}
      {(canAct || ws.role === "admin") && (
        <>
          <label className="block text-sm">
            Resolution / response note
            <textarea
              className={inputCls}
              maxLength={4000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className={ghostBtn}
              disabled={busy || !note.trim()}
              onClick={() => void act("comment")}
            >
              Add comment
            </button>
            {side === "supplier" &&
              order.canManage &&
              ["open", "proposed"].includes(record.state) && (
                <button
                  className={primaryBtn}
                  disabled={busy || !note.trim()}
                  onClick={() => void act("propose")}
                >
                  Propose resolution
                </button>
              )}
            {side === "buyer" && order.canReceive && record.state === "proposed" && (
              <button
                className={primaryBtn}
                disabled={busy || !note.trim()}
                onClick={() => void act("agree")}
              >
                Agree to documented resolution
              </button>
            )}
            {["open", "proposed"].includes(record.state) && (
              <button
                className={ghostBtn}
                disabled={busy || !note.trim()}
                onClick={() => void act("escalate")}
              >
                Escalate for administrator review
              </button>
            )}
            {ws.role === "admin" && record.state === "escalated" && (
              <>
                <button
                  className={primaryBtn}
                  disabled={busy || note.trim().length < 10}
                  onClick={() => void act("admin_release")}
                >
                  Authorize final receipt review
                </button>
                <button
                  className={ghostBtn}
                  disabled={busy || note.trim().length < 10}
                  onClick={() => void act("admin_hold")}
                >
                  Keep receipt on hold
                </button>
              </>
            )}
          </div>
        </>
      )}
      {(error || query.error) && (
        <p role="alert" className="text-rose-700">
          {error || errorText(query.error)}
        </p>
      )}
    </section>
  );
}
