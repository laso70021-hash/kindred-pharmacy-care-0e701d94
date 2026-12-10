import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { EntryService, WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import type { OrderStock } from "@/lib/order-stock";
import { Modal, errorText, inputCls, primaryBtn, ghostBtn, Field } from "./ws-ui";

export function OrderStockFix({
  order,
  onClose,
  onChanged,
  onDiscuss,
}: {
  order: WholesaleOrder;
  onClose: () => void;
  onChanged: () => void;
  onDiscuss: () => void;
}) {
  const stock = useQuery({
    queryKey: ["wholesale", "stock-check", order.id, order.revision],
    queryFn: () => WholesaleService.stockCheck(order.id),
    refetchInterval: 15000,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const line = stock.data?.lines.find((l) => l.product_id === selected);
  return (
    <Modal title={`Fix stock shortages · ${order.order_number}`} onClose={onClose} contained>
      <div className="min-h-0 overflow-y-auto p-4 space-y-4">
        <p className="text-sm">
          Receive stock you have physically obtained, then recheck availability. This does not
          confirm the order or change its products, quantities or payment.
        </p>
        {stock.isPending && <p role="status">Checking available stock…</p>}
        {stock.error && <p role="alert">{errorText(stock.error)}</p>}
        {stock.data?.lines.map((l) => (
          <section
            key={l.product_id}
            className="rounded-xl border p-3 space-y-2"
            aria-label={l.name}
          >
            <b>{l.name}</b>
            <p className="text-xs">
              Stock unit: {l.unit || "unit"} · Ordered: {l.requested} · Available: {l.available} ·
              Reserved / unavailable: {l.reserved}
            </p>
            <p className={l.shortfall ? "text-sm text-red-700" : "text-sm text-green-700"}>
              {l.shortfall ? `Short by ${l.shortfall}` : "Enough stock available"}
            </p>
            {l.shortfall > 0 && (
              <button
                className={ghostBtn}
                disabled={!l.sku || !stock.data?.branches.length}
                onClick={() => setSelected(l.product_id)}
              >
                Receive stock for {l.name}
              </button>
            )}
          </section>
        ))}
        {stock.data && !stock.data.branches.length && (
          <p>
            No receiving warehouse is available with your permissions. Ask an authorized stock
            manager to receive the goods.
          </p>
        )}
        <p className="text-xs text-slate-600">
          Reserved stock remains protected. Offline reservations must be reconciled through the
          existing offline stock workflow. Discuss any quantity changes with the pharmacy; submitted
          payment is not changed here.
        </p>
        {line && stock.data && (
          <StockReceipt
            key={line.product_id}
            line={line}
            branches={stock.data.branches}
            supplier={order.supplier_id}
            onCancel={() => setSelected(null)}
            onSaved={async () => {
              setSelected(null);
              await stock.refetch();
              onChanged();
            }}
          />
        )}
      </div>
      <div className="shrink-0 border-t p-4 flex flex-wrap justify-end gap-2">
        <button className={ghostBtn} onClick={onDiscuss}>
          Discuss revised quantities with pharmacy
        </button>
        <button
          className={ghostBtn}
          disabled={stock.isFetching}
          onClick={() => void stock.refetch()}
        >
          Recheck availability
        </button>
        <button className={primaryBtn} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
function StockReceipt({
  line,
  branches,
  supplier,
  onCancel,
  onSaved,
}: {
  line: OrderStock["lines"][number];
  branches: OrderStock["branches"];
  supplier: string;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [branch, setBranch] = useState(""),
    [quantity, setQuantity] = useState(""),
    [cost, setCost] = useState(""),
    [batch, setBatch] = useState(""),
    [expiry, setExpiry] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const location = branches.find((b) => b.id === branch);
    if (
      !location ||
      !Number.isSafeInteger(Number(quantity)) ||
      Number(quantity) <= 0 ||
      !cost.trim() ||
      !Number.isFinite(Number(cost)) ||
      Number(cost) < 0 ||
      !batch.trim() ||
      !expiry
    ) {
      setError(
        "Enter the receiving warehouse, actual quantity, cost, batch number and expiry date.",
      );
      return;
    }
    setBusy(true);
    try {
      await EntryService.save(supplier, "batches", {
        product_sku: line.sku,
        branch_code: location.code,
        quantity,
        cost_per_unit: cost,
        batch_number: batch.trim(),
        expiry_date: expiry,
      });
      await onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(e) => void save(e)}
      className="rounded-xl border border-blue-200 p-3 space-y-3"
      aria-label={`Receive ${line.name}`}
    >
      <h3 className="font-bold">
        Receive {line.name} ({line.unit})
      </h3>
      <Field label="Receiving warehouse">
        <select
          required
          className={inputCls}
          value={branch}
          onChange={(e) => setBranch(e.target.value)}
        >
          <option value="">Choose warehouse</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Actual quantity received">
        <input
          required
          type="number"
          min="1"
          step="1"
          className={inputCls}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </Field>
      <Field label={`Purchase cost per ${line.unit || "unit"} (TZS)`}>
        <input
          required
          type="number"
          min="0"
          step="any"
          className={inputCls}
          value={cost}
          onChange={(e) => setCost(e.target.value)}
        />
      </Field>
      <Field label="Actual batch number">
        <input
          required
          className={inputCls}
          value={batch}
          onChange={(e) => setBatch(e.target.value)}
        />
      </Field>
      <Field label="Package expiry date">
        <input
          required
          type="date"
          className={inputCls}
          value={expiry}
          onChange={(e) => setExpiry(e.target.value)}
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={ghostBtn} type="button" disabled={busy} onClick={onCancel}>
          Cancel receipt
        </button>
        <button className={primaryBtn} disabled={busy} type="submit">
          {busy ? "Saving receipt…" : "Save actual stock receipt"}
        </button>
      </div>
    </form>
  );
}
