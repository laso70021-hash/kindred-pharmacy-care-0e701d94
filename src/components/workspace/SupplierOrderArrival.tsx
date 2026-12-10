import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  useSupplierPosOrders,
  useSupplierPosInbox,
  supplierPosOrderAccess,
  isIncomingPosOrder,
} from "@/hooks/useSupplierPosOrders";
import { usePosSound } from "@/hooks/usePosSound";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { ghostBtn, primaryBtn, errorText } from "./ws-ui";
export function SupplierOrderArrival({
  ws,
  onCheckout,
}: {
  ws: Workspace;
  onCheckout: (id: string) => void;
}) {
  const query = useSupplierPosOrders(ws),
    inbox = useSupplierPosInbox(ws),
    sound = usePosSound(),
    qc = useQueryClient(),
    { user } = useAuth();
  const latest = useRef(sound);
  latest.current = sound;
  const scope = `${ws.id}:${user?.id}:${ws.active_branch_id}:${ws.access?.revision}`;
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const sounded = useRef(new Set<string>());
  const signature = (o: WholesaleOrder) => `${scope}:${o.id}:${o.revision ?? 1}:${o.status}`;
  const pending = (supplierPosOrderAccess(ws) ? query.data ?? [] : []).filter(
    (o) =>
      isIncomingPosOrder(o) &&
      inbox.data?.some(
        (i) =>
          i.id === o.id &&
          i.revision === (o.revision ?? 1) &&
          i.status === o.status &&
          i.eligible &&
          !i.opened,
      ) &&
      !dismissed.has(signature(o)),
  );
  const pendingKey = pending.map(signature).join("|");
  useEffect(() => {
    if (!supplierPosOrderAccess(ws)) return;
    const unlock = () => latest.current.prepare();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [scope]);
  useEffect(() => {
    const fresh = pending.map(signature).filter((k) => !sounded.current.has(k));
    if (!fresh.length) return;
    fresh.forEach((k) => sounded.current.add(k));
    void latest.current.play("pending");
  }, [pendingKey]);
  const acknowledge = (o: WholesaleOrder, open: boolean) => {
    setDismissed((old) => new Set([...old, signature(o)]));
    if (open) onCheckout(o.id);
    void WholesaleService.acknowledgeOrders(ws.id, [o])
      .then(() => qc.invalidateQueries({ queryKey: ["wholesale"] }))
      .catch((e) =>
        toast.error(`Order opened locally; could not save alert acknowledgement. ${errorText(e)}`),
      );
  };
  if (!supplierPosOrderAccess(ws) || !pending.length) return null;
  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="New sales orders"
      className="fixed z-40 right-4 top-24 w-[calc(100vw-2rem)] max-w-sm max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-2xl border border-blue-200 bg-white shadow-xl p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm">
          {pending.length === 1
            ? "New sales order"
            : `${pending.length} sales orders need attention`}
        </strong>
        <button className={ghostBtn} onClick={() => sound.toggle()}>
          {sound.enabled ? "Mute order sounds" : "Enable order sounds"}
        </button>
      </div>
      <div className="max-h-[50vh] overflow-auto space-y-3">
        {pending.map((o) => (
          <section className="border-t pt-3 text-xs space-y-2" key={signature(o)}>
            <strong>
              {o.buyer_name} · {o.order_number}
            </strong>
            <p>{o.delivery_address || o.buyer_location || o.branch_name}</p>
            <p>{o.items.map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</p>
            <div className="flex gap-2">
              <button className={primaryBtn} onClick={() => acknowledge(o, true)}>
                Open order in checkout
              </button>
              <button className={ghostBtn} onClick={() => acknowledge(o, false)}>
                Dismiss
              </button>
            </div>
          </section>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">
        Opening or dismissing clears this alert. Pending orders remain in Sales Orders.
      </p>
    </aside>
  );
}
