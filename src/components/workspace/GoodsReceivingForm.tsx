import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { PurchaseDraftItem } from "@/lib/supplier-purchasing";
import { localPurchaseDay, purchaseBatchExpiry, purchaseTotals } from "@/lib/supplier-purchasing";
import { formatDateDeterministic, formatNumber } from "@/lib/utils";
import type { PurchaseEntryProps } from "./PurchaseEntryForm";
import { Field, Modal, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

const money = (value: number) => `TZS ${formatNumber(value)}`;

/** Presentation for receiving; the existing transactional receipt payload is unchanged. */
export function GoodsReceivingForm({
  data,
  order,
  batches = [],
  onSave,
  onCancel,
  onDirty,
  busy,
  locked = false,
}: PurchaseEntryProps) {
  const [supplier, setSupplier] = useState(order?.supplier_id ?? "");
  const [category, setCategory] = useState<"retail" | "wholesale">(order?.category ?? "wholesale");
  const [invoice, setInvoice] = useState("");
  const [batch, setBatch] = useState("");
  const [received, setReceived] = useState(localPurchaseDay());
  const [tax, setTax] = useState(order?.tax_rate ?? 0);
  const [note, setNote] = useState(order?.note ?? "");
  const [search, setSearch] = useState("");
  const [showProducts, setShowProducts] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<PurchaseDraftItem>();
  const [lines, setLines] = useState<PurchaseDraftItem[]>(
    () =>
      order?.items
        .filter((i) => i.quantity > i.received)
        .map((i) => ({
          key: i.id,
          product_id: i.product_id,
          line_id: i.id,
          quantity: i.quantity - i.received,
          unit_cost: i.unit_cost,
          selling_price: data.products.find((p) => p.id === i.product_id)?.[order.category] ?? 0,
          batch_number: "",
          expiry_date: "",
        })) ?? [],
  );
  const batchId = useId();
  const optionsId = useId();
  const batchReferences = [
    ...batches,
    ...data.receipts.filter((r) => r.status === "posted").flatMap((r) => r.items),
  ];
  const expiry = (product: string, number: string) =>
    number ? purchaseBatchExpiry(batchReferences, product, number) : "";
  const productName = (id: string) =>
    data.products.find((p) => p.id === id)?.name ??
    order?.items.find((i) => i.product_id === id)?.name ??
    "Product";
  const remaining = (line: PurchaseDraftItem) => {
    const original = order?.items.find((i) => i.id === line.line_id);
    return original ? original.quantity - original.received : 999999;
  };
  const totals = purchaseTotals(lines, tax);
  const change = (work: () => void) => {
    onDirty();
    work();
  };
  const add = (id: string) => {
    const product = data.products.find((p) => p.id === id);
    if (!product) return;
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
                unit_cost: product.cost,
                selling_price: product[category],
                batch_number: batch,
                expiry_date: expiry(id, batch),
              },
            ],
      ),
    );
    setSearch("");
    setShowProducts(false);
  };
  const matches = data.products
    .filter((p) => `${p.name} ${p.sku ?? ""}`.toLowerCase().includes(search.toLowerCase()))
    .slice(0, 60);
  return (
    <>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || locked) return;
          const resolved = lines.map((l) => ({
            ...l,
            expiry_date: l.expiry_date || expiry(l.product_id, l.batch_number),
          }));
          const unresolved = resolved.find(
            (l) =>
              !l.batch_number.trim() ||
              !l.expiry_date ||
              l.expiry_date < localPurchaseDay() ||
              l.selling_price <= 0 ||
              l.quantity < 1 ||
              l.quantity > remaining(l),
          );
          if (unresolved) {
            setEditing({ ...unresolved });
            setError("Check the batch, expiry, quantity and selling price before saving.");
            return;
          }
          onSave({
            ...(order ? { order_id: order.id } : {}),
            supplier_id: supplier,
            category,
            tax_rate: tax,
            invoice,
            received_date: received,
            note,
            items: resolved.map(({ key, ...line }) => line),
          });
        }}
      >
        <fieldset disabled={busy || locked} className="min-w-0 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)] items-end">
            <Field label="Supplier name">
              <select
                className={inputCls}
                required
                value={supplier}
                disabled={!!order}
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
            <div className="relative min-w-0">
              <Field label="Products">
                <div className="relative">
                  <input
                    className={`${inputCls} pr-9`}
                    placeholder="Select product…"
                    value={search}
                    disabled={!!order}
                    onFocus={() => setShowProducts(true)}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setShowProducts(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setShowProducts(false);
                      }
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (showProducts && search && matches.length === 1) add(matches[0]!.id);
                        else setShowProducts(true);
                      }
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Browse products"
                    className="absolute right-0 inset-y-0 px-3 text-slate-500"
                    disabled={!!order}
                    onClick={() => setShowProducts((open) => !open)}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </Field>
              {showProducts && !order && (
                <div
                  className="absolute z-20 inset-x-0 max-h-64 overflow-y-auto rounded-xl border bg-white shadow-lg"
                  aria-label="Purchase product results"
                >
                  {matches.length ? (
                    matches.map((p) => (
                      <button
                        type="button"
                        key={p.id}
                        className="w-full p-3 border-b text-left hover:bg-blue-50 focus:bg-blue-50"
                        onClick={() => add(p.id)}
                      >
                        {p.name}
                        <span className="block text-xs text-slate-500">
                          {p.sku} · {money(p.cost)}
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="p-3 text-sm text-slate-500">No matching products.</p>
                  )}
                  <button
                    type="button"
                    className="p-3 text-xs text-blue-700"
                    onClick={() => setShowProducts(false)}
                  >
                    Close product search
                  </button>
                </div>
              )}
            </div>
            <Field label="Supplier invoice #">
              <input
                className={inputCls}
                required
                maxLength={100}
                placeholder="Enter invoice…"
                value={invoice}
                onChange={(e) => change(() => setInvoice(e.target.value))}
              />
            </Field>
            <Field label="Batch #">
              <input
                className={inputCls}
                list={batchId}
                maxLength={100}
                placeholder="Enter batch…"
                value={batch}
                onChange={(e) => {
                  const number = e.target.value;
                  change(() => {
                    setBatch(number);
                    setLines((old) =>
                      old.map((l) =>
                        l.batch_number === batch || !l.batch_number
                          ? {
                              ...l,
                              batch_number: number,
                              expiry_date: expiry(l.product_id, number),
                            }
                          : l,
                      ),
                    );
                  });
                }}
              />
              <datalist id={batchId}>
                {[...new Set(batchReferences.map((b) => b.batch_number))].map((number) => (
                  <option key={number} value={number} />
                ))}
              </datalist>
            </Field>
          </div>
          <section
            aria-label="Receiving product canvas"
            className="overflow-auto max-h-[45dvh] border-t border-b"
          >
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-slate-500 border-b">
                <tr>
                  {["Product name", "Quantity", "Buy price", "Sell price", "Expiry", "Action"].map(
                    (label) => (
                      <th key={label} className="p-3 font-semibold whitespace-nowrap">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const date = line.expiry_date || expiry(line.product_id, line.batch_number);
                  return (
                    <tr key={line.key} className="border-b last:border-0 odd:bg-blue-50/50">
                      <td className="p-3 min-w-48">
                        <span className="font-semibold">{productName(line.product_id)}</span>
                        {line.batch_number && (
                          <span className="block text-xs text-slate-500 mt-1">
                            Batch: {line.batch_number}
                          </span>
                        )}
                        {order && (
                          <span className="block text-xs text-slate-500">
                            {remaining(line)} remaining to receive
                          </span>
                        )}
                      </td>
                      <td className="p-3 tabular-nums">{formatNumber(line.quantity)}</td>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {formatNumber(line.unit_cost)}
                      </td>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        {formatNumber(line.selling_price)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {date ? (
                          formatDateDeterministic(date)
                        ) : (
                          <span className="text-amber-700 text-xs">Set expiry</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="px-3 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                            aria-label={`Edit ${productName(line.product_id)}`}
                            onClick={() => {
                              setError("");
                              setEditing({ ...line, expiry_date: date });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                            aria-label={`Delete ${productName(line.product_id)}`}
                            onClick={() =>
                              change(() => setLines((old) => old.filter((l) => l.key !== line.key)))
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!lines.length && (
              <p className="py-12 text-center text-sm text-slate-500">
                Select products above to add them here.
              </p>
            )}
          </section>
          <div className="grid gap-6 sm:grid-cols-2 py-3">
            <div className="space-y-4">
              <div className="max-w-56">
                <Field label="Price category">
                  <select
                    className={inputCls}
                    value={category}
                    disabled={!!order}
                    onChange={(e) => {
                      const value = e.target.value as typeof category;
                      change(() => {
                        setCategory(value);
                        setLines((old) =>
                          old.map((l) => ({
                            ...l,
                            selling_price:
                              data.products.find((p) => p.id === l.product_id)?.[value] ??
                              l.selling_price,
                          })),
                        );
                      });
                    }}
                  >
                    <option value="wholesale">Wholesale</option>
                    <option value="retail">Retail</option>
                  </select>
                </Field>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-blue-700"
                aria-expanded={more}
                aria-controls={optionsId}
                onClick={() => setMore((open) => !open)}
              >
                More options
              </button>
              {more && (
                <div id={optionsId} className="space-y-3">
                  <Field label="Receive date">
                    <input
                      type="date"
                      className={inputCls}
                      required
                      max={localPurchaseDay()}
                      value={received}
                      onChange={(e) => change(() => setReceived(e.target.value))}
                    />
                  </Field>
                  <Field label="VAT (%)">
                    <input
                      type="number"
                      className={inputCls}
                      min="0"
                      max="100"
                      step="0.01"
                      required
                      disabled={!!order}
                      value={tax}
                      onChange={(e) => change(() => setTax(Number(e.target.value)))}
                    />
                  </Field>
                  <Field label="Notes">
                    <textarea
                      className={inputCls}
                      maxLength={2000}
                      value={note}
                      onChange={(e) => change(() => setNote(e.target.value))}
                    />
                  </Field>
                </div>
              )}
            </div>
            <dl className="space-y-4 sm:ml-auto w-full sm:max-w-80 text-sm">
              <div className="flex justify-between gap-5">
                <dt className="text-slate-500">Total buy</dt>
                <dd className="font-semibold">{money(totals.total)}</dd>
              </div>
              {tax > 0 && (
                <div className="flex justify-between gap-5 text-xs text-slate-500">
                  <dt>Includes VAT</dt>
                  <dd>{money(totals.tax)}</dd>
                </div>
              )}
              <div className="flex justify-between gap-5">
                <dt className="text-slate-500">Total sell</dt>
                <dd className="font-semibold">{money(totals.selling)}</dd>
              </div>
              <div className="flex justify-between gap-5">
                <dt className="text-slate-500">Total profit{tax > 0 ? " (before VAT)" : ""}</dt>
                <dd className="font-semibold">{money(totals.profit)}</dd>
              </div>
            </dl>
          </div>
        </fieldset>
        <footer className="border-t pt-4 flex flex-wrap justify-between items-center gap-4">
          <span className="text-sm text-slate-500">
            Total items: {lines.reduce((n, l) => n + l.quantity, 0)}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold"
              disabled={busy}
              onClick={onCancel}
            >
              Clear
            </button>
            <button type="submit" className={primaryBtn} disabled={busy || locked || !lines.length}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </footer>
      </form>
      {editing && (
        <Modal
          title={`Edit ${productName(editing.product_id)}`}
          contained
          compact
          onClose={() => setEditing(undefined)}
        >
          <form
            className="flex flex-col min-h-0"
            onSubmit={(e) => {
              e.preventDefault();
              change(() =>
                setLines((old) => old.map((l) => (l.key === editing.key ? editing : l))),
              );
              setEditing(undefined);
              setError("");
            }}
          >
            <fieldset disabled={busy || locked} className="p-5 min-h-0 overflow-y-auto space-y-4">
              <Field label={`Quantity ${editing.product_id}`}>
                <input
                  className={inputCls}
                  type="number"
                  min="1"
                  max={remaining(editing)}
                  step="1"
                  required
                  value={editing.quantity || ""}
                  onChange={(e) => setEditing({ ...editing, quantity: Number(e.target.value) })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Buy price ${editing.product_id}`}>
                  <input
                    className={inputCls}
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    disabled={!!order}
                    value={editing.unit_cost}
                    onChange={(e) => setEditing({ ...editing, unit_cost: Number(e.target.value) })}
                  />
                </Field>
                <Field label={`Sell price ${editing.product_id}`}>
                  <input
                    className={inputCls}
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={editing.selling_price || ""}
                    onChange={(e) =>
                      setEditing({ ...editing, selling_price: Number(e.target.value) })
                    }
                  />
                </Field>
              </div>
              <Field label={`Batch ${editing.product_id}`}>
                <input
                  className={inputCls}
                  maxLength={100}
                  required
                  list={batchId}
                  value={editing.batch_number}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      batch_number: e.target.value,
                      expiry_date: expiry(editing.product_id, e.target.value),
                    })
                  }
                />
              </Field>
              <Field label={`Expiry ${editing.product_id}`}>
                <input
                  className={inputCls}
                  type="date"
                  min={localPurchaseDay()}
                  required
                  value={editing.expiry_date}
                  onChange={(e) => setEditing({ ...editing, expiry_date: e.target.value })}
                />
              </Field>
              {error && (
                <p role="alert" className="text-sm text-amber-800">
                  {error}
                </p>
              )}
            </fieldset>
            <div className="p-4 border-t flex justify-end gap-2 shrink-0">
              <button type="button" className={ghostBtn} onClick={() => setEditing(undefined)}>
                Cancel
              </button>
              <button type="submit" className={primaryBtn} disabled={busy || locked}>
                Apply
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
