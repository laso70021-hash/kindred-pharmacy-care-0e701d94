import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { PurchaseBatchReference, PurchaseDraftItem, PurchasingSnapshot, VendorOrder } from "@/lib/supplier-purchasing";
import { GoodsReceivingForm } from "./GoodsReceivingForm";
import { localPurchaseDay, purchaseTotals } from "@/lib/supplier-purchasing";
import { Field, inputCls, primaryBtn, ghostBtn, Empty } from "./ws-ui";
import { formatNumber } from "@/lib/utils";
const money = (n: number) => `TZS ${formatNumber(n)}`;

export interface PurchaseEntryProps {
  data: PurchasingSnapshot;
  receiving?: boolean;
  order?: VendorOrder | undefined;
  batches?: PurchaseBatchReference[] | undefined;
  onSave: (payload: Record<string, unknown>) => void;
  onCancel: () => void;
  onDirty: () => void;
  busy: boolean;
  locked?: boolean;
}
export function PurchaseEntryForm(props: PurchaseEntryProps) {
  return props.receiving ? <GoodsReceivingForm {...props} /> : <PurchaseOrderEntryForm {...props} />;
}
function PurchaseOrderEntryForm({
  data,
  receiving = false,
  order,
  onSave,
  onCancel,
  onDirty,
  busy,
  locked = false,
}: PurchaseEntryProps) {
  const [supplier, setSupplier] = useState(order?.supplier_id ?? "");
  const [category, setCategory] = useState<"retail" | "wholesale">(order?.category ?? "wholesale");
  const [tax, setTax] = useState(order?.tax_rate ?? 0),
    [invoice, setInvoice] = useState(""),
    [received, setReceived] = useState(localPurchaseDay());
  const [note, setNote] = useState(order?.note ?? ""),
    [search, setSearch] = useState("");
  const [lines, setLines] = useState<PurchaseDraftItem[]>(
    () =>
      order?.items
        .filter((l) => !receiving || l.received < l.quantity)
        .map((l) => ({
          key: l.id,
          product_id: l.product_id,
          line_id: l.id,
          quantity: receiving ? l.quantity - l.received : l.quantity,
          unit_cost: l.unit_cost,
          selling_price: data.products.find((p) => p.id === l.product_id)?.[order.category] ?? 0,
          batch_number: "",
          expiry_date: "",
        })) ?? [],
  );
  const totals = purchaseTotals(lines, tax);
  const change = (work: () => void) => {
    onDirty();
    work();
  };
  const update = (key: string, patch: Partial<PurchaseDraftItem>) =>
    change(() => setLines((old) => old.map((l) => (l.key === key ? { ...l, ...patch } : l))));
  const add = (id: string) => {
    const p = data.products.find((p) => p.id === id);
    if (!p) return;
    change(() =>
      setLines((old) =>
        old.some((l) => l.product_id === id)
          ? old.map((l) => (l.product_id === id ? { ...l, quantity: l.quantity + 1 } : l))
          : [
              ...old,
              {
                key: crypto.randomUUID(),
                product_id: id,
                quantity: 1,
                unit_cost: p.cost,
                selling_price: p[category],
                batch_number: "",
                expiry_date: "",
              },
            ],
      ),
    );
    setSearch("");
  };
  const matches = data.products.filter((p) =>
    `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...(order
            ? receiving
              ? { order_id: order.id }
              : { id: order.id, revision: order.revision }
            : {}),
          supplier_id: supplier,
          category,
          tax_rate: tax,
          invoice,
          received_date: received,
          note,
          items: lines.map(({ key, ...line }) => line),
        });
      }}
    >
      <fieldset disabled={busy || locked} className="space-y-4 min-w-0">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Supplier name">
            <select
              required
              className={inputCls}
              value={supplier}
              disabled={!!order && receiving}
              onChange={(e) => change(() => setSupplier(e.target.value))}
            >
              <option value="">Select supplier…</option>
              {data.suppliers
                .filter((s) => s.active || s.id === supplier)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </Field>
          <Field label="Price category">
            <select
              className={inputCls}
              value={category}
              disabled={!!order && receiving}
              onChange={(e) => {
                const cat = e.target.value as typeof category;
                change(() => {
                  setCategory(cat);
                  setLines((old) =>
                    old.map((l) => ({
                      ...l,
                      selling_price:
                        data.products.find((p) => p.id === l.product_id)?.[cat] ?? l.selling_price,
                    })),
                  );
                });
              }}
            >
              <option value="wholesale">Wholesale</option>
              <option value="retail">Retail</option>
            </select>
          </Field>
          <Field label="VAT (%)">
            <input
              className={inputCls}
              type="number"
              min="0"
              max="100"
              step="0.01"
              required
              value={tax}
              disabled={!!order && receiving}
              onChange={(e) => change(() => setTax(Number(e.target.value)))}
            />
          </Field>
          {receiving && (
            <>
              <Field label="Supplier invoice #">
                <input
                  required
                  maxLength={100}
                  className={inputCls}
                  value={invoice}
                  onChange={(e) => change(() => setInvoice(e.target.value))}
                />
              </Field>
              <Field label="Receive date">
                <input
                  required
                  type="date"
                  max={localPurchaseDay()}
                  className={inputCls}
                  value={received}
                  onChange={(e) => change(() => setReceived(e.target.value))}
                />
              </Field>
            </>
          )}
        </div>
        {!(receiving && order) && (
          <div className="relative">
            <Field label="Products">
              <input
                className={inputCls}
                placeholder="Search your product catalogue…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Field>
            {search && (
              <div
                className="absolute inset-x-0 z-20 max-h-64 overflow-y-auto rounded-xl border bg-white shadow-lg"
                aria-label="Purchase product results"
              >
                {matches.length ? (
                  matches.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      className="w-full p-3 text-left border-b hover:bg-blue-50 flex justify-between gap-3"
                      onClick={() => add(p.id)}
                    >
                      <span className="font-bold">
                        {p.name}
                        <span className="block text-xs text-slate-500">{p.sku}</span>
                      </span>
                      <span>
                        {money(p.cost)}
                        <span className="block text-xs text-blue-600">+ Add product</span>
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="p-3 text-slate-500">
                    No products found. Add products in Product Catalogue.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        <div className="bd-table-scroll">
          <table className="bd-table">
            <thead>
              <tr>
                <th>Product name</th>
                <th>Quantity</th>
                <th>{receiving ? "Buy price" : "Price"}</th>
                {receiving && (
                  <>
                    <th>Sell price</th>
                    <th>Batch #</th>
                    <th>Expiry date</th>
                  </>
                )}
                <th>Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key}>
                  <td>
                    <strong>
                      {data.products.find((p) => p.id === l.product_id)?.name ??
                        order?.items.find((i) => i.product_id === l.product_id)?.name}
                    </strong>
                    {receiving && order && (
                      <span className="block text-xs text-slate-500">
                        {order.items.find((i) => i.id === l.line_id)?.quantity} ordered ·{" "}
                        {order.items.find((i) => i.id === l.line_id)?.received} received
                      </span>
                    )}
                  </td>
                  <td>
                    <input
                      aria-label={`Quantity ${l.product_id}`}
                      className={`${inputCls} min-w-20`}
                      type="number"
                      min="1"
                      max={
                        receiving && order
                          ? Math.max(
                              0,
                              (order.items.find((i) => i.id === l.line_id)?.quantity ?? 0) -
                                (order.items.find((i) => i.id === l.line_id)?.received ?? 0),
                            )
                          : 999999
                      }
                      step="1"
                      required
                      value={l.quantity || ""}
                      onChange={(e) => update(l.key, { quantity: Number(e.target.value) })}
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Buy price ${l.product_id}`}
                      className={`${inputCls} min-w-24`}
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={l.unit_cost}
                      disabled={receiving && !!order}
                      onChange={(e) => update(l.key, { unit_cost: Number(e.target.value) })}
                    />
                  </td>
                  {receiving && (
                    <>
                      <td>
                        <input
                          aria-label={`Sell price ${l.product_id}`}
                          className={`${inputCls} min-w-24`}
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={l.selling_price || ""}
                          onChange={(e) => update(l.key, { selling_price: Number(e.target.value) })}
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`Batch ${l.product_id}`}
                          className={`${inputCls} min-w-28`}
                          required
                          maxLength={100}
                          value={l.batch_number}
                          onChange={(e) => update(l.key, { batch_number: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          aria-label={`Expiry ${l.product_id}`}
                          className={inputCls}
                          type="date"
                          min={localPurchaseDay()}
                          required
                          value={l.expiry_date}
                          onChange={(e) => update(l.key, { expiry_date: e.target.value })}
                        />
                      </td>
                    </>
                  )}
                  <td>{money(l.quantity * l.unit_cost)}</td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Remove ${l.product_id}`}
                      className={ghostBtn}
                      onClick={() =>
                        change(() => setLines((old) => old.filter((i) => i.key !== l.key)))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!lines.length && (
            <Empty>Select products to start {receiving ? "receiving" : "a purchase order"}.</Empty>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Notes">
            <textarea
              className={inputCls}
              maxLength={2000}
              value={note}
              onChange={(e) => change(() => setNote(e.target.value))}
            />
          </Field>
          <dl className="space-y-2 sm:ml-auto sm:min-w-64">
            <div className="flex justify-between gap-5">
              <dt>Subtotal</dt>
              <dd>{money(totals.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-5">
              <dt>VAT</dt>
              <dd>{money(totals.tax)}</dd>
            </div>
            <div className="flex justify-between gap-5 font-bold">
              <dt>Total {receiving ? "buy" : "amount"}</dt>
              <dd>{money(totals.total)}</dd>
            </div>
            {receiving && (
              <>
                <div className="flex justify-between gap-5">
                  <dt>Total sell</dt>
                  <dd>{money(totals.selling)}</dd>
                </div>
                <div className="flex justify-between gap-5">
                  <dt>Expected gross margin before VAT</dt>
                  <dd>{money(totals.profit)}</dd>
                </div>
              </>
            )}
          </dl>
        </div>
      </fieldset>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <span className="text-xs text-slate-500">
          Total items: {lines.reduce((n, l) => n + l.quantity, 0)}
          {receiving ? " · Stock is added once when saved." : " · Stock changes on receiving."}
        </span>
        <div className="flex gap-2">
          <button type="button" className={ghostBtn} disabled={busy} onClick={onCancel}>
            {receiving ? "Clear" : "Cancel"}
          </button>
          <button className={primaryBtn} disabled={busy || locked || !lines.length}>
            {busy ? "Saving…" : receiving ? "Save receipt" : "Save draft"}
          </button>
        </div>
      </footer>
    </form>
  );
}
