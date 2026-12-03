import { useAuth } from "@/hooks/useAuth";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WholesaleService, type ReceivedOrderEntry } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { Modal, errorText, inputCls, primaryBtn, ghostBtn } from "./ws-ui";
export function OrderReceiptReview({
  order,
  onClose,
}: {
  order: ReceivedOrderEntry;
  onClose: () => void;
}) {
  const qc = useQueryClient(),
    [conditions, setConditions] = useState<Record<string, string>>({}),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [note, setNote] = useState(""),
    [verified, setVerified] = useState(false),
    [stage, setStage] = useState<"review" | "confirm">("review"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [finished, setFinished] = useState(false);
  const held = !!order.discrepancy && !order.discrepancy.resolved;
  const issues = order.items.filter((i) => conditions[i.id] && conditions[i.id] !== "good");
  const complete = order.items.length > 0 && order.items.every((i) => !!conditions[i.id]);
  const save = async () => {
    if (busy || !order.canReceive) return;
    setBusy(true);
    setError("");
    try {
      if (issues.length) {
        await WholesaleService.reportItemIssues(
          order.id,
          issues.map((i) => ({
            item_id: i.id,
            condition: conditions[i.id]!,
            note: notes[i.id] ?? "",
          })),
          note,
        );
      } else {
        if (stage !== "confirm" || !verified || !complete || held || order.status !== "delivered")
          throw new Error("Complete the final receipt review first");
        await WholesaleService.confirmReceipt(
          order.id,
          order.items.map((i) => ({ item_id: i.id, condition: "good" })),
          note,
        );
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["received-order-ledger"] }),
        qc.invalidateQueries({ queryKey: ["wholesale"] }),
        qc.invalidateQueries({ queryKey: ["order-case"] }),
        qc.invalidateQueries({ queryKey: ["resolution-cases"] }),
        qc.invalidateQueries({ queryKey: ["ws"] }),
      ]);
      setFinished(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Receive and confirm products - ${order.number}`} contained onClose={onClose}>
      <div className="min-h-0 overflow-auto p-4 space-y-4">
        {finished ? (
          <>
            <p role="status" className="font-semibold">
              {issues.length
                ? "Problems reported. Receipt is on hold; continue in the Resolution Center."
                : "Products received and confirmed. The original dispatched stock was added once."}
            </p>
            <button className={primaryBtn} onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">
              {stage === "review"
                ? "Step 1 of 2 - Review every delivered product. Expected quantities and batch details are protected."
                : "Step 2 of 2 - Final confirmation. This is the only step that adds these products to stock."}
            </p>
            {order.status !== "delivered" && <p className="rounded-lg bg-blue-50 p-3 text-sm">You can report delivery problems now. The supplier must mark this order Delivered before final stock confirmation becomes available.</p>}
          {held && (
              <p role="alert" className="text-amber-800">
                Receipt is on hold. Resolve the existing case before confirming stock.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr>
                    <th>Product / dispatched batches</th>
                    <th>Protected quantity</th>
                    <th>Delivery condition</th>
                    <th>Problem details</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((i) => (
                    <tr key={i.id} className="border-t">
                      <td className="py-3 pr-3">
                        {i.name}
                        {i.batches?.map((b, index) => (
                          <div key={index} className="text-xs text-slate-500">
                            Batch {b.number} | Expiry {b.expiry} | {b.quantity} units
                          </div>
                        ))}
                      </td>
                      <td>{i.quantity}</td>
                      <td>
                        <select
                          aria-label={`Condition for ${i.name}`}
                          className={inputCls}
                          disabled={busy || stage === "confirm"}
                          value={conditions[i.id] ?? ""}
                          onChange={(e) => setConditions({ ...conditions, [i.id]: e.target.value })}
                        >
                          <option value="">Select condition</option>
                          <option value="good">Good / as ordered</option>
                          <option value="damaged">Damaged</option>
                          <option value="missing">Missing / short</option>
                          <option value="wrong_product">Wrong product</option>
                          <option value="expired">Expired / unacceptable expiry</option>
                          <option value="other">Other problem</option>
                        </select>
                      </td>
                      <td>
                        {conditions[i.id] && conditions[i.id] !== "good" && (
                          <input
                            className={inputCls}
                            aria-label={`Problem details for ${i.name}`}
                            maxLength={1000}
                            value={notes[i.id] ?? ""}
                            onChange={(e) => setNotes({ ...notes, [i.id]: e.target.value })}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <label className="block text-sm">
              Receiving / problem summary
              <textarea
                className={inputCls}
                maxLength={4000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={busy}
              />
            </label>
            {stage === "confirm" && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  disabled={busy}
                />
                I physically checked all products, quantities, batches and expiry dates. I confirm
                they are acceptable and authorize adding the original manifest to inventory.
              </label>
            )}
            {error && (
              <p role="alert" className="text-rose-700">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                className={ghostBtn}
                disabled={busy}
                onClick={
                  stage === "confirm"
                    ? () => {
                        setStage("review");
                        setVerified(false);
                      }
                    : onClose
                }
              >
                {stage === "confirm" ? "Back to product review" : "Cancel"}
              </button>
              {issues.length ? (
                <button
                  className={primaryBtn}
                  disabled={busy || held || !note.trim()}
                  onClick={() => void save()}
                >
                  Report selected product problems
                </button>
              ) : stage === "review" ? (
                <button
                  className={primaryBtn}
                  disabled={
                    busy || held || !complete || order.status !== "delivered" || !order.canReceive
                  }
                  onClick={() => setStage("confirm")}
                >
                  Continue to final confirmation
                </button>
              ) : (
                <button
                  className={primaryBtn}
                  disabled={busy || !verified || held || !order.canReceive}
                  onClick={() => void save()}
                >
                  Receive and confirm products - add to stock
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
export function OrderReceiptReviewLoader({
  ws,
  orderId,
  branch,
  onClose,
}: {
  ws: Workspace;
  orderId: string;
  branch: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["receipt-manifest", user?.id, ws.id, branch, orderId, ws.access?.revision],
    queryFn: () => WholesaleService.receivedOrderLedger(ws.id, "buyer", branch),
  });
  const order = q.data?.find((o) => o.id === orderId);
  if (order) return <OrderReceiptReview key={orderId} order={order} onClose={onClose} />;
  return (
    <Modal title="Delivery manifest" onClose={onClose}>
      <p role={q.error ? "alert" : undefined}>
        {q.error
          ? errorText(q.error)
          : q.isPending
            ? "Loading protected products..."
            : "Order unavailable in this branch."}
      </p>
    </Modal>
  );
}
