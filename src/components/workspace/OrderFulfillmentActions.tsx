import { OrderReceiptReview } from "./OrderReceiptReview";
import { OrderResolutionPanel } from "./OrderResolutionPanel";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { WholesaleService, type ReceivedOrderEntry } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { canReceive, ORDER_STATUS_LABEL, supplierNextStep } from "@/lib/supplier-portal";
import { PlanFeatureGate } from "./PlanFeatureGate";
import { errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

/** Actions carry only the order ID and notes. Quantities always come from the locked server manifest. */
export function OrderFulfillmentActions({
  order,
  ws,
  side,
}: {
  order: ReceivedOrderEntry;
  ws: Workspace;
  side: "buyer" | "supplier";
}) {
  const qc = useQueryClient();
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const held = !!order.discrepancy && !order.discrepancy.resolved;
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      setNote("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["received-order-ledger"] }),
        qc.invalidateQueries({ queryKey: ["wholesale"] }),
        qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
        qc.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const next = supplierNextStep(order.status);
  return (
    <div className="border-t pt-4 space-y-3">
      {order.discrepancy && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
          <b>{held ? "Receipt on hold" : "Delivery discrepancy reviewed"}:</b>{" "}
          {order.discrepancy.note}
          {order.discrepancy.resolution && <> - {order.discrepancy.resolution}</>}
        </p>
      )}
      {order.status === "completed" ? (
        <p className="font-semibold text-emerald-700">
          Received and added to inventory. This order cannot add stock again.
        </p>
      ) : (
        <>
          {((side === "supplier" && (order.canManage || order.canAdvance)) ||
            (side === "buyer" && order.canReceive && canReceive(order.status))) && (
            <label className="block text-sm">
              Order / receiving note
              <textarea
                className={inputCls}
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
                disabled={busy}
              />
            </label>
          )}
          {side === "supplier" && order.status === "payment_submitted" && order.canManage && (
            <div className="flex flex-wrap gap-2">
              <button
                className={primaryBtn}
                disabled={busy}
                onClick={() => void run(() => WholesaleService.review(order.id, "accept", note))}
              >
                Accept & confirm order
              </button>
              <button
                className={ghostBtn}
                disabled={busy}
                onClick={() => void run(() => WholesaleService.review(order.id, "reject", note))}
              >
                Reject order
              </button>
            </div>
          )}
          {side === "supplier" && next && order.canAdvance && (
            <PlanFeatureGate ws={ws} feature="delivery">
              <button
                className={primaryBtn}
                disabled={busy}
                onClick={() => void run(() => WholesaleService.advance(order.id, next, note))}
              >
                Mark {ORDER_STATUS_LABEL[next]?.toLowerCase()}
              </button>
            </PlanFeatureGate>
          )}
          {side === "supplier" && ["quote_requested", "quoted"].includes(order.status) && (
            <p className="text-sm">Review pricing and respond to the quote in Purchase Orders.</p>
          )}
          {side === "buyer" &&
            order.canReceive &&
            ["dispatched", "in_transit", "delivered"].includes(order.status) && (
              <button className={primaryBtn} disabled={busy} onClick={() => setReviewing(true)}>
                Review delivered products
              </button>
            )}
          {side === "buyer" && !canReceive(order.status) && (
            <p className="text-sm text-slate-500">
              Incoming order only. Final receipt is available after the supplier marks delivery
              complete and your authorized receipt confirmation.
            </p>
          )}
        </>
      )}
      {order.discrepancy && <OrderResolutionPanel order={order} ws={ws} side={side} />}
      {reviewing && <OrderReceiptReview order={order} onClose={() => setReviewing(false)} />}
      {busy && <p role="status">Saving order...</p>}
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
