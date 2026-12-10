import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { usePosSound } from "@/hooks/usePosSound";
import { useAuth } from "@/hooks/useAuth";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import {
  supplierSaleTotals,
  type SupplierCartLine,
  type SupplierSalePayload,
} from "@/lib/supplier-sales";
import type { Workspace } from "@/lib/pharmacy-types";
import { formatNumber } from "@/lib/utils";
import { PosWorkstation } from "./PosWorkstation";
import { Empty, Field, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";
export function NewWholesalePos({ ws, onOrder }: { ws: Workspace; onOrder: (id: string) => void }) {
  const scope = useInventoryScope(ws, true, false),
    { user } = useAuth(),
    sound = usePosSound(),
    qc = useQueryClient();
  const [cart, setCart] = useState<SupplierCartLine[]>([]),
    [customer, setCustomer] = useState(""),
    [search, setSearch] = useState(""),
    [method, setMethod] = useState("cash"),
    [reference, setReference] = useState(""),
    [counter, setCounter] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState<string>();
  const request = useRef<{ key: string; payload: SupplierSalePayload } | undefined>(undefined);
  const [pane, setPane] = useState<"products" | "cart">("products");
  const catalog = useQuery({
    queryKey: ["supplier-pos-catalog", ws.id, user?.id, scope.branch, ws.access?.revision],
    queryFn: () => SupplierSalesService.catalog(ws.id, scope.branch),
    enabled: scope.ready && !!scope.branch,
    retry: false,
  });
  const customers = useQuery({
    queryKey: ["supplier-pos-customers", ws.id, user?.id, scope.branch, ws.access?.revision],
    queryFn: () => SupplierSalesService.posCustomers(ws.id, scope.branch),
    enabled: scope.ready && !!scope.branch,
    retry: false,
  });
  useEffect(
    () => scope.registerBranchGuard(() => !cart.length && !busy && !request.current),
    [scope.registerBranchGuard, cart.length, busy],
  );
  const chosen = customers.data?.find((c) => c.id === customer),
    totals = supplierSaleTotals(cart, catalog.data ?? [], "wholesale", 0);
  const add = (id: string) => {
    if (request.current) return;
    const p = catalog.data?.find((p) => p.id === id);
    if (!p) return;
    sound.prepare();
    void sound.play("add");
    setCart((old) =>
      old.some((l) => l.product_id === id)
        ? old.map((l) =>
            l.product_id === id ? { ...l, quantity: Math.min(p.available, l.quantity + 1) } : l,
          )
        : [...old, { product_id: id, quantity: 1 }],
    );
  };
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    sound.prepare();
    request.current ??= {
      key: crypto.randomUUID(),
      payload: {
        customer_id: customer,
        kind: "cash",
        category: "wholesale",
        items: cart,
        discount: 0,
        paid: totals.total,
        tendered: totals.total,
        method,
        reference,
        grace_days: 21,
        counter: counter && !chosen?.connected,
        rx_checked: false,
        note: "Created through supplier POS wholesale checkout",
      },
    };
    try {
      const id = await SupplierSalesService.create(
        ws.id,
        scope.branch,
        request.current.payload,
        request.current.key,
      );
      setSaved(id);
      request.current = undefined;
      setCart([]);
      void sound.play("success");
      await Promise.all(
        [
          "ws",
          "wholesale",
          "supplier-sales",
          "business-dashboard-v2",
          "business-dashboard-demand",
        ].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
    } catch (e) {
      const rejected=/^(P0001|42501|22|23|PST)/.test(String((e as {code?:string})?.code??''));
      if(rejected)request.current=undefined;
      setError(`${errorText(e)}${rejected?'':' Retry the same checkout to confirm its result.'}`);
      void sound.play("error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <PosWorkstation className="supplier-sale-workstation">
      <div className="pos-workstation-toolbar supplier-sale-panes">
        <button
          className={pane === "products" ? primaryBtn : ghostBtn}
          onClick={() => setPane("products")}
        >
          Products
        </button>
        <button className={pane === "cart" ? primaryBtn : ghostBtn} onClick={() => setPane("cart")}>
          Checkout ({cart.length})
        </button>
      </div>
      <div className={`pos-workstation-body supplier-sale-body supplier-pane-${pane}`}>
        <section className="pos-product-browser space-y-3 p-2">
          <Field label="Search wholesale products">
            <input
              className={inputCls}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Field>
          {catalog.isError || customers.isError ? (
            <p role="alert">{errorText(catalog.error ?? customers.error)}</p>
          ) : catalog.isPending ? (
            <Empty>Loading wholesale stock…</Empty>
          ) : (
            (catalog.data ?? [])
              .filter(
                (p) =>
                  p.available > 0 &&
                  `${p.name} ${p.sku ?? ""} ${p.generic_name ?? ""}`
                    .toLowerCase()
                    .includes(search.toLowerCase()),
              )
              .map((p) => (
                <button
                  className="w-full p-3 bg-white rounded-xl border text-left flex justify-between gap-3"
                  key={p.id}
                  disabled={busy || !!request.current}
                  onClick={() => add(p.id)}
                >
                  <span>
                    <strong>{p.name}</strong>
                    <small className="block">
                      Available: {p.available} · FEFO: {p.batches[0]?.expiry ?? "—"}
                    </small>
                  </span>
                  <b>
                    TZS {formatNumber(p.wholesale_price)}
                    <small className="block">+ Add</small>
                  </b>
                </button>
              ))
          )}
        </section>
        <aside className="pos-checkout bg-white rounded-2xl border">
          <h2 className="pos-checkout-heading p-4 font-bold border-b">New wholesale order</h2>
          <div className="pos-checkout-scroll p-4 space-y-3">
            <fieldset disabled={busy || !!request.current} className="space-y-3">
              <Field label="Customer">
                <select
                  className={inputCls}
                  value={customer}
                  onChange={(e) => {
                    setCustomer(e.target.value);
                    setCounter(false);
                  }}
                >
                  <option value="">Select customer…</option>
                  {customers.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              {chosen && (
                <p>
                  {chosen.phone}
                  <br />
                  {chosen.address || "Add a delivery address in Customers."}
                  {chosen.connected && (
                    <small className="block">
                      Connected pharmacy: approval and receiving remain separate.
                    </small>
                  )}
                </p>
              )}
              <ul className="divide-y">
                {cart.map((l) => {
                  const p = catalog.data?.find((p) => p.id === l.product_id);
                  return (
                    <li key={l.product_id} className="py-2">
                      <b>{p?.name}</b>
                      <div className="flex gap-2 items-center">
                        <input
                          className={`${inputCls} max-w-24`}
                          aria-label={`Quantity ${p?.name}`}
                          type="number"
                          min={1}
                          max={p?.available ?? 0}
                          step={1}
                          value={l.quantity || ""}
                          onChange={(e) =>
                            setCart((old) =>
                              old.map((i) =>
                                i.product_id === l.product_id
                                  ? {
                                      ...i,
                                      quantity: Math.min(p?.available ?? 0, Number(e.target.value)),
                                    }
                                  : i,
                              ),
                            )
                          }
                        />
                        <span>TZS {formatNumber((p?.wholesale_price ?? 0) * l.quantity)}</span>
                        <button
                          className={ghostBtn}
                          onClick={() =>
                            setCart((old) => old.filter((i) => i.product_id !== l.product_id))
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Field label="Payment method">
                <select
                  className={inputCls}
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {["cash", "bank", "mpesa", "tigopesa", "airtel", "card"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Field>
              <Field label="Payment reference">
                <input
                  className={inputCls}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  maxLength={200}
                />
              </Field>
              {chosen && !chosen.connected && (
                <label className="flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={counter}
                    onChange={(e) => setCounter(e.target.checked)}
                  />
                  Customer collecting at counter
                </label>
              )}
              <p className="text-xs text-slate-500">
                Confirm only money actually received. This saves one shared wholesale order and
                invoice; fulfillment remains linked to it.
              </p>
            </fieldset>
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            {saved && (
              <div role="status">
                Wholesale order saved.
                <button className={ghostBtn} onClick={() => onOrder(saved)}>
                  Open saved order / fulfillment
                </button>
              </div>
            )}
          </div>
          <footer className="pos-checkout-footer !block p-4 border-t space-y-2">
            <p className="flex justify-between">
              <span>Subtotal / VAT</span>
              <span>
                TZS {formatNumber(totals.subtotal)} / {formatNumber(totals.tax)}
              </span>
            </p>
            <p className="flex justify-between font-bold">
              <span>Total</span>
              <span>TZS {formatNumber(totals.total)}</span>
            </p>
            <button
              className={`${primaryBtn} w-full justify-center`}
              disabled={
                busy ||
                (!request.current &&
                  (!cart.length ||
                    !chosen ||
                    cart.some((l) => l.quantity < 1) ||
                    catalog.isPending ||
                    customers.isPending))
              }
              onClick={() => void submit()}
            >
              {busy
                ? "Saving…"
                : request.current
                  ? "Retry same wholesale checkout"
                  : "Confirm payment & save wholesale order"}
            </button>
          </footer>
        </aside>
      </div>
    </PosWorkstation>
  );
}
