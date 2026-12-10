import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import {
  canAmendOrder,
  type OrderAmendment,
  type OrderAmendmentLine,
} from "@/lib/order-amendments";
import { Modal, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";

export function OrderAmendments({
  order,
  side,
  amendments,
  disabled,
  onDone,
}: {
  order: WholesaleOrder;
  side: "buyer" | "supplier";
  amendments: OrderAmendment[];
  disabled: boolean;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const keys = useRef(new Map<string, string>());
  const pending = amendments.find((a) => a.status === "pending");
  const review = async (decision: "accept" | "reject" | "withdraw") => {
    if (!pending) return;
    const operation = JSON.stringify([pending.id, decision, note]);
    let key = keys.current.get(operation);
    if (!key) {
      key = crypto.randomUUID();
      keys.current.set(operation, key);
    }
    setBusy(true);
    try {
      await WholesaleService.reviewAmendment(pending.id, decision, note, key);
      setNote("");
      onDone();
      toast.success(
        decision === "accept"
          ? "Changes accepted. Send a fresh quote for the revised order."
          : decision === "reject"
            ? "Change request rejected. Original order retained."
            : "Change request withdrawn.",
      );
    } catch (error) {
      toast.error(errorText(error));
      onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="rounded-xl border border-blue-200 p-3 space-y-3"
      aria-label={`Changes for ${order.order_number}`}
    >
      {side === "buyer" && canAmendOrder(order.status) && !pending && (
        <button className={ghostBtn} disabled={disabled} onClick={() => setOpen(true)}>
          Request product or quantity changes
        </button>
      )}
      {pending && (
        <div className="space-y-2" role="status">
          <b className="text-sm">Order change awaiting supplier review</b>
          <p className="text-xs">
            The current order stays unchanged until the supplier accepts. Quotes and payment are
            paused while this request is pending.
          </p>
          <p className="text-xs">Reason: {pending.note}</p>
          <ul
            className="max-h-48 overflow-auto text-xs space-y-1"
            aria-label="Proposed order items"
          >
            {pending.items.map((i) => (
              <li key={i.product_id}>
                {i.quantity} × {i.product_name}
              </li>
            ))}
          </ul>
          {side === "supplier" ? (
            <div className="flex flex-wrap gap-2">
              <input
                aria-label={`Change review note ${order.order_number}`}
                className={inputCls}
                value={note}
                maxLength={2000}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Reply to pharmacy; required to reject"
              />
              <button
                className={primaryBtn}
                disabled={disabled || busy}
                onClick={() => void review("accept")}
              >
                Accept requested changes
              </button>
              <button
                className={ghostBtn}
                disabled={disabled || busy || !note.trim()}
                onClick={() => void review("reject")}
              >
                Reject changes
              </button>
            </div>
          ) : (
            <button
              className={ghostBtn}
              disabled={disabled || busy}
              onClick={() => void review("withdraw")}
            >
              Withdraw change request
            </button>
          )}
        </div>
      )}
      {amendments.some((a) => a.status !== "pending") && (
        <details>
          <summary className="text-xs font-bold">Order change history</summary>
          <ul className="text-xs space-y-2 mt-2 max-h-48 overflow-auto">
            {amendments
              .filter((a) => a.status !== "pending")
              .map((a) => (
                <li key={a.id}>
                  <b>{a.status}</b> · {a.note}
                  {a.review_note && <p>Supplier response: {a.review_note}</p>}
                </li>
              ))}
          </ul>
        </details>
      )}
      {!canAmendOrder(order.status) && side === "buyer" && (
        <p className="text-xs text-slate-500">
          For changes after payment, contact the supplier through order chat. Dispatch and receipt
          records stay intact.
        </p>
      )}
      {open && (
        <AmendmentEditor
          key={`${order.id}:${order.revision}`}
          order={order}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </section>
  );
}

function AmendmentEditor({
  order,
  onClose,
  onDone,
}: {
  order: WholesaleOrder;
  onClose: () => void;
  onDone: () => void;
}) {
  const [lines, setLines] = useState(() =>
    order.items.map((i) => ({
      key: i.id,
      product_id: i.supplier_product_id ?? "",
      quantity: i.quantity,
    })),
  );
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  const keys = useRef(new Map<string, string>());
  const catalogue = useQuery({
    queryKey: ["wholesale", "amendment-catalogue", order.supplier_id],
    queryFn: () => WholesaleService.catalog(),
  });
  const products = (catalogue.data ?? []).filter((p) => p.supplier_id === order.supplier_id);
  const valid =
    lines.length > 0 &&
    lines.length <= 500 &&
    new Set(lines.map((l) => l.product_id)).size === lines.length &&
    lines.every(
      (l) =>
        products.some((p) => p.product_id === l.product_id) &&
        Number.isSafeInteger(l.quantity) &&
        l.quantity > 0 &&
        l.quantity <= 999999,
    ) &&
    !!note.trim() &&
    !catalogue.isPending &&
    !catalogue.error;
  const submit = async () => {
    if (!valid) return;
    const items: OrderAmendmentLine[] = lines.map(({ product_id, quantity }) => ({
      product_id,
      quantity,
    }));
    const operation = JSON.stringify([items, note]);
    let key = keys.current.get(operation);
    if (!key) {
      key = crypto.randomUUID();
      keys.current.set(operation, key);
    }
    setBusy(true);
    try {
      await WholesaleService.requestAmendment(order, items, note, key);
      toast.success("Requested changes sent to your chosen supplier for review.");
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Request changes · ${order.order_number}`}
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="min-h-0 overflow-y-auto p-4 space-y-3">
        <p className="text-sm font-bold">Supplier: {order.supplier_name}</p>
        <p className="text-xs">
          Choose replacement products from this supplier, change quantities or remove lines. The
          supplier reviews this proposal before it replaces the current order. A new quote is
          required after acceptance.
        </p>
        {catalogue.error && <p role="alert">{errorText(catalogue.error)}</p>}
        {lines.map((line, index) => (
          <div key={line.key} className="grid grid-cols-[1fr_6rem_auto] gap-2 items-end">
            <label className="text-xs">
              Product {index + 1}
              <select
                aria-label={`Change product ${index + 1}`}
                className={inputCls}
                value={line.product_id}
                disabled={busy || catalogue.isPending}
                onChange={(e) =>
                  setLines((all) =>
                    all.map((l) => (l.key === line.key ? { ...l, product_id: e.target.value } : l)),
                  )
                }
              >
                <option value="">Choose supplier product…</option>
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.name} {p.strength}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Quantity
              <input
                aria-label={`Change quantity ${index + 1}`}
                type="number"
                min={1}
                max={999999}
                step={1}
                className={inputCls}
                value={line.quantity || ""}
                disabled={busy}
                onChange={(e) =>
                  setLines((all) =>
                    all.map((l) =>
                      l.key === line.key ? { ...l, quantity: Number(e.target.value) } : l,
                    ),
                  )
                }
              />
            </label>
            <button
              className={ghostBtn}
              aria-label={`Remove change product ${index + 1}`}
              disabled={busy}
              onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          className={ghostBtn}
          disabled={busy || lines.length >= 500}
          onClick={() =>
            setLines((all) => [...all, { key: crypto.randomUUID(), product_id: "", quantity: 1 }])
          }
        >
          Add product
        </button>
        <label className="block text-xs font-bold">
          Reason for changes
          <textarea
            aria-label="Reason for order changes"
            className={inputCls}
            maxLength={2000}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
      <div className="shrink-0 border-t p-4 flex gap-2 justify-end">
        <button className={ghostBtn} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button className={primaryBtn} disabled={!valid || busy} onClick={() => void submit()}>
          {busy ? "Submitting…" : "Submit change request"}
        </button>
      </div>
    </Modal>
  );
}
