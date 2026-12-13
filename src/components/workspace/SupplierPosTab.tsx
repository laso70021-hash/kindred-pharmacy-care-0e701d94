import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Workspace } from "@/lib/pharmacy-types";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import {
  useSupplierPosOrders,
  supplierPosOrderAccess,
  isIncomingPosOrder,
} from "@/hooks/useSupplierPosOrders";
import { usePosSound } from "@/hooks/usePosSound";
import { useAuth } from "@/hooks/useAuth";
import { useShiftState } from "@/hooks/useShiftState";
import { hasPermission } from "@/lib/access";
import { formatNumber } from "@/lib/utils";
import { PosTab } from "./PosTab";
import { Empty, errorText, ghostBtn, primaryBtn } from "./ws-ui";
import { ORDER_STATUS_LABEL } from "@/lib/supplier-portal";
const NewWholesalePos = lazy(() =>
  import("./NewWholesalePos").then((m) => ({ default: m.NewWholesalePos })),
);
export function SupplierPosTab({
  ws,
  initialOrder,
  openVersion,
  onReview,
  onNavigate,
  canCreateWholesale,
}: {
  ws: Workspace;
  initialOrder?: string | undefined;
  openVersion?: number | undefined;
  onReview: (id: string) => void;
  onNavigate: (tab: string) => void;
  canCreateWholesale: boolean;
}) {
  const [mode, setMode] = useState<"retail" | "orders" | "new">(initialOrder ? "orders" : "retail");
  const [selected, setSelected] = useState(initialOrder),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [queueOpen, setQueueOpen] = useState(false);
  const [confirmed, setConfirmed] = useState<Set<string>>(() => new Set());
  const request = useRef<{ order: string; revision: number; key: string } | undefined>(undefined),
    sounds = usePosSound(),
    qc = useQueryClient();
  const { user } = useAuth(),
    shift = useShiftState(ws.id, user?.id ?? "", ws.active_branch_id ?? null, "status"),
    orders = useSupplierPosOrders(ws);
  const incoming = (orders.data ?? []).filter((o) => isIncomingPosOrder(o) && !confirmed.has(o.id));
  const order = orders.data?.find((o) => o.id === selected);
  useEffect(() => {
    if (initialOrder) {
      setSelected(initialOrder);
      setMode("orders");
      setQueueOpen(false);
    }
  }, [initialOrder, openVersion]);
  useEffect(() => {
    if (order && !isIncomingPosOrder(order)) {
      setSelected(undefined);
      setMode("retail");
    }
  }, [order]);
  const canConfirm =
    ["procurement.manage", "finance.reconcile", "sales.payments", "sales.pos"].every((p) =>
      hasPermission(ws, p, null, true),
    ) &&
    !!ws.active_branch_id &&
    ["sales.pos", "sales.payments"].every((p) => hasPermission(ws, p, ws.active_branch_id, true));
  const activeShift =
    !shift.stale &&
    shift.mine?.status === "active" &&
    !shift.mine.ended_at &&
    shift.mine.branch_id === ws.active_branch_id;
  const reason = busy
    ? "Confirming payment…"
    : !order
      ? "Select an incoming order."
      : !ws.active_branch_id
        ? "Select a warehouse at the top."
        : !canConfirm
          ? "Your access does not allow payment confirmation. Ask the owner or manager to assign payment review permissions."
          : shift.isLoading
            ? "Checking your shift…"
            : shift.stale
              ? "Your shift could not be verified. Reconnect and refresh your shift."
              : !activeShift
                ? shift.mine?.status === "on_break"
                  ? "Resume your shift before confirming payment."
                  : "Start your shift in this warehouse before confirming payment."
                : order.supplier_customer_id
                  ? "Open this order in Sales Orders to manage its invoice."
                  : order.status === "quote_requested"
                    ? "Send a quotation from Sales Orders first."
                    : order.status === "quoted"
                      ? "Waiting for customer acceptance and payment submission."
                      : order.status !== "payment_submitted"
                        ? "This order no longer needs payment confirmation."
                        : "";
  const open = (o: WholesaleOrder) => {
    setSelected(o.id);
    setMode("orders");
    setQueueOpen(false);
    setError("");
    sounds.prepare();
    void sounds.play("add");
    void WholesaleService.acknowledgeOrders(ws.id, [o])
      .then(() => qc.invalidateQueries({ queryKey: ["wholesale"] }))
      .catch((e) => toast.error(errorText(e)));
  };
  const charge = async () => {
    if (reason || !order || busy) return;
    sounds.prepare();
    setBusy(true);
    setError("");
    if (request.current?.order !== order.id || request.current.revision !== (order.revision ?? 1))
      request.current = {
        order: order.id,
        revision: order.revision ?? 1,
        key: crypto.randomUUID(),
      };
    try {
      await WholesaleService.posCheckout(ws.id, ws.active_branch_id!, order, request.current.key);
      setConfirmed((old) => new Set([...old, order.id]));
      setSelected(undefined);
      setMode("retail");
      setQueueOpen(false);
      void sounds.play("success");
      toast.success("Payment confirmed. Continue with picking and dispatch in Sales Orders.", {
        action: { label: "View sales order", onClick: () => onReview(order.id) },
      });
      await Promise.all(
        [
          "wholesale",
          "ws",
          "business-dashboard-v2",
          "business-dashboard-previous",
          "business-dashboard-demand",
          "supplier-sales",
        ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
    } catch (e) {
      setError(errorText(e));
      void sounds.play("error");
    } finally {
      setBusy(false);
    }
  };
  const checkout = (
    <section
      className="pos-checkout bg-white rounded-2xl border border-slate-200"
      aria-label="Wholesale order checkout"
    >
      <div className="pos-checkout-heading flex items-center justify-between gap-2">
        <strong>Order checkout</strong>
        <button
          className={ghostBtn}
          disabled={busy}
          onClick={() => {
            setMode("retail");
            setSelected(undefined);
          }}
        >
          Back to current sale
        </button>
      </div>
      <div className="pos-checkout-scroll space-y-3">
        {!order ? (
          <Empty>Select an incoming order.</Empty>
        ) : (
          <>
            <strong>{order.buyer_name}</strong>
            <p>
              {order.contact_name} {order.contact_phone || order.buyer_phone}
            </p>
            <p>{order.delivery_address || order.buyer_location || order.branch_name}</p>
            <p className="text-xs text-slate-500">
              {order.order_number} · {ORDER_STATUS_LABEL[order.status]}
            </p>
            <ul className="divide-y">
              {order.items.map((i) => (
                <li className="py-2 text-sm" key={i.id}>
                  <strong>{i.product_name}</strong>
                  <div className="flex justify-between">
                    <span>
                      {i.quantity} × TZS {formatNumber(i.unit_price)}
                    </span>
                    <b>TZS {formatNumber(i.total_price)}</b>
                  </div>
                </li>
              ))}
            </ul>
            <p>
              Payment: {order.payment_method} · {order.payment_reference || "Not submitted"}
            </p>
            {order.status === "quoted" && (
              <p className="text-xs text-amber-800">
                Quote sent. Customer acceptance and payment submission are still pending.
              </p>
            )}
            {order.status === "quote_requested" && (
              <p className="text-xs text-amber-800">
                A quotation must be sent from Sales Orders before this order can proceed to payment.
              </p>
            )}
            <button className={ghostBtn} disabled={busy} onClick={() => onReview(order.id)}>
              Full order & payment proof in Sales Orders
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
      </div>
      <footer className="pos-checkout-footer !block space-y-3">
        <div className="flex justify-between font-bold">
          <span>Total</span>
          <span>TZS {formatNumber(order?.total_amount ?? 0)}</span>
        </div>
        {reason && (
          <p id="order-checkout-reason" role="status" className="text-xs text-amber-800">
            {reason}
          </p>
        )}
        <button
          className={`${primaryBtn} w-full justify-center`}
          disabled={!!reason}
          aria-describedby={reason ? "order-checkout-reason" : undefined}
          onClick={() => void charge()}
        >
          {busy ? "Confirming…" : "Confirm submitted payment & allocate products"}
        </button>
      </footer>
    </section>
  );
  const modeControls = (
    <div className="till-modes flex flex-wrap gap-2">
      <button
        aria-pressed={mode === "retail"}
        className={mode === "retail" ? primaryBtn : ghostBtn}
        disabled={busy}
        onClick={() => {
          setMode("retail");
          setQueueOpen(false);
        }}
      >
        Retail till
      </button>
      {(incoming.length > 0 || mode === "orders") && (
        <button
          className={queueOpen ? primaryBtn : ghostBtn}
          disabled={busy || !supplierPosOrderAccess(ws)}
          aria-expanded={queueOpen}
          aria-pressed={mode === "orders" || queueOpen}
          onClick={() => setQueueOpen((v) => !v)}
        >
          Incoming wholesale orders ({incoming.length})
        </button>
      )}
      <button
        aria-pressed={mode === "new"}
        className={mode === "new" ? primaryBtn : ghostBtn}
        disabled={busy || !canCreateWholesale}
        title={
          !canCreateWholesale
            ? "Requires permission to create wholesale orders and record payments."
            : undefined
        }
        onClick={() => {
          setMode("new");
          setQueueOpen(false);
        }}
      >
        New wholesale order
      </button>
      {queueOpen && (
        <aside
          aria-label="Incoming wholesale orders"
          className="absolute top-full left-0 mt-2 z-30 bg-white shadow-xl rounded-xl border p-3 max-h-[50vh] overflow-auto w-full max-w-lg space-y-2"
        >
          {orders.isError ? (
            <p role="alert">{errorText(orders.error)}</p>
          ) : incoming.length ? (
            incoming.map((o) => (
              <button
                className="w-full rounded-xl border p-3 text-left text-xs"
                key={o.id}
                onClick={() => open(o)}
              >
                <strong>
                  {o.order_number} · {o.buyer_name}
                </strong>
                <p>
                  {o.delivery_address || o.buyer_location || o.branch_name} ·{" "}
                  {ORDER_STATUS_LABEL[o.status]}
                </p>
                <p>{o.items.map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</p>
              </button>
            ))
          ) : (
            <Empty>No orders awaiting checkout.</Empty>
          )}
        </aside>
      )}
    </div>
  );
  return (
    <div className="space-y-3">
      {mode === "new" && <div className="relative">{modeControls}</div>}
      <div hidden={mode === "new"}>
        <PosTab
          ws={ws}
          onNavigate={onNavigate}
          modeControls={mode === "new" ? undefined : modeControls}
          checkoutOverride={mode === "orders" ? checkout : undefined}
        />
      </div>
      {mode === "new" && canCreateWholesale && (
        <Suspense fallback={<Empty>Loading wholesale checkout…</Empty>}>
          <NewWholesalePos
            ws={ws}
            onOrder={onReview}
            onOpenCatalogue={
              hasPermission(ws, "inventory.view") ? () => onNavigate("inventory") : undefined
            }
          />
        </Suspense>
      )}
    </div>
  );
}
