import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Plus, Minus, Trash2, ArrowLeft, ShoppingCart, Download } from "lucide-react";
import type { Workspace } from "@/lib/pharmacy-types";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { useOnline } from "@/hooks/useOnline";
import {
  restockNeeds,
  exactRestockMatch,
  addOrderCart,
  orderCartTotal,
  type OrderCartLine,
} from "@/lib/restock-order";
import { downloadExcel, orderSheet } from "@/lib/inventory-download";
import { stockRequestNeed, type StockRequestFilter } from '@/lib/stock-request';
import { localStockEnabled } from '@/lib/local-stock-client';
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { PosWorkstation } from "./PosWorkstation";
import { Modal, inputCls, primaryBtn, ghostBtn, errorText } from "./ws-ui";
const money = (n: number) =>
  `TZS ${new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(n)}`;
export function OrderWorkspace({
  ws,
  initialOrder,
  onClose,
  onSubmitted,
}: {
  ws: Workspace;
  initialOrder: WholesaleOrder | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const scope = useInventoryScope(ws, true),
    online = useOnline(),
    qc = useQueryClient();
  const initializedBranch = useRef(false);
  useEffect(() => {
    if (!initializedBranch.current && scope.ready) {
      initializedBranch.current = true;
      if (
        initialOrder?.branch_id &&
        scope.branches.some((branch) => branch.id === initialOrder.branch_id)
      )
        scope.setBranch(initialOrder.branch_id);
    }
  }, [scope.ready, initialOrder, scope]);
  const catalogue = useQuery({
    queryKey: scope.key("order-catalogue", scope.branch),
    queryFn: () => WholesaleService.requestCatalogue(ws.id, scope.branch),
    enabled: scope.ready && !!scope.branch,
  });
  const orders = useQuery({
    queryKey: scope.key("order-merge", scope.branch),
    queryFn: () => WholesaleService.orders(ws.id, "buyer", scope.branch),
    enabled: scope.ready,
  });
  const [supplier, setSupplier] = useState(initialOrder?.supplier_id ?? "");
  const [stockFilter,setStockFilter] = useState<StockRequestFilter>('all');
  const [target, setTarget] = useState(initialOrder?.id ?? "");
  const [cart, setCart] = useState<OrderCartLine[]>([]),
    [search, setSearch] = useState("");
  const [note, setNote] = useState(""),
    [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [review, setReview] = useState(false);
  const submitting = useRef(false);
  const data = catalogue.data ?? [];
  const supplierItems = data.filter((item) => item.supplier_id === supplier);
  const suppliers = [
    ...new Map(data.map((item) => [item.supplier_id, item.supplier_name])).entries(),
  ];
  const requestRows = supplierItems.map(item => {
    const own=item.buyer_stock;
    const product=own ? {stock:Number(own.available),min_stock_level:own.minimum??0} : undefined;
    const incoming=Number(own?.incoming??0);
    return {item,product,incoming,recommended:product?stockRequestNeed(product.stock,product.min_stock_level,incoming):null};
  });
  const matches = requestRows.filter(({item,product,recommended}) =>
    `${item.name} ${item.generic_name} ${item.strength}`
      .toLowerCase()
      .includes(search.toLowerCase()) && (stockFilter==='all' || (product && (stockFilter==='out'?product.stock===0:stockFilter==='low'?product.stock>0&&product.stock<product.min_stock_level:(recommended??0)>0))),
  );
  const needs = useMemo(() => restockNeeds(scope.products), [scope.products]);
  const mergeOrders = (orders.data ?? []).filter(
    (order) =>
      order.supplier_id === supplier &&
      order.branch_id === scope.branch &&
      order.status === "quote_requested",
  );
  const selected = mergeOrders.find((order) => order.id === target);
  const allowed =
    online &&
    hasPermission(ws, "procurement.manage", scope.branch, true) &&
    hasPermission(ws, "prices.buying", scope.branch) &&
    hasPermission(ws, "procurement.view", scope.branch);
  const total = orderCartTotal(cart);
  useEffect(() => {
    setRequestKey(crypto.randomUUID());
    setError("");
  }, [cart, supplier, scope.branch, target, note]);
  const download = async () => {
    try {
      await downloadExcel(
        orderSheet(cart, {
          buyer: ws.name,
          supplier: suppliers.find(([id]) => id === supplier)?.[1] ?? "Select supplier",
          branch: scope.branches.find((b) => b.id === scope.branch)?.name ?? "",
          reference: selected ? `Additions to ${selected.order_number}` : "Draft · not submitted",
          status: "Draft estimate · supplier confirmation required",
          note,
        }),
        `purchase-order-draft.xlsx`,
      );
    } catch (error) {
      toast.error(errorText(error));
    }
  };
  const add = (item: (typeof data)[number], quantity: number) => {
    try {
      setCart(addOrderCart(cart, item, quantity));
    } catch (error) {
      setError(errorText(error));
    }
  };
  const quantity = (id: string, value: number) => {
    if (!Number.isInteger(value) || value < 0 || value > 999999) return;
    setCart((current) =>
      value === 0
        ? current.filter((row) => row.product_id !== id)
        : current.map((row) => (row.product_id === id ? { ...row, quantity: value } : row)),
    );
  };
  const submit = async () => {
    if (submitting.current || !allowed || !cart.length || !scope.branch) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (target && !selected)
        throw new Error("The selected order changed. Reload before adding quantities.");
      await WholesaleService.submitCart({
        buyer: ws.id,
        supplier,
        branch: scope.branch,
        items: cart.map(({ product_id, quantity, unit_price }) => ({
          product_id,
          quantity,
          unit_price,
        })),
        note,
        target: target || null,
        revision: selected?.revision ?? null,
        key: requestKey,
      });
      await qc.invalidateQueries({ queryKey: ["wholesale"] });
      await qc.invalidateQueries({ queryKey: ["ws", ws.id] });
      toast.success(
        target
          ? "Quantities added. The shared order was updated."
          : "Order submitted to the supplier for a quote.",
      );
      setCart([]);
      setReview(false);
      onSubmitted();
    } catch (error) {
      setError(errorText(error));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return (
    <section aria-label="Create supplier order" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className={ghostBtn} disabled={busy} onClick={onClose}>
          <ArrowLeft size={16} /> Supplier orders
        </button>
        <h1 className="font-black text-xl">Create supplier order</h1>
      </div>
      {localStockEnabled && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">Local stock sandbox · submitted requests stay in the local database copy.</p>}
      <PosWorkstation>
        <div className="pos-workstation-toolbar flex flex-wrap gap-2 items-center">
          <InventoryBranchSelect
            branches={scope.branches}
            value={scope.branch}
            allowAll={false}
            onChange={(id) => {
              scope.setBranch(id);
              setTarget("");
            }}
            disabled={busy}
          />
          <label className="text-xs">
            Supplier
            <select
              aria-label="Order supplier"
              className={inputCls}
              value={supplier}
              disabled={busy || !!cart.length}
              onChange={(e) => {
                setSupplier(e.target.value);
                setTarget("");
              }}
            >
              <option value="">Choose supplier</option>
              {suppliers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Order destination
            <select
              aria-label="Order destination"
              className={inputCls}
              value={target}
              disabled={busy || orders.isFetching}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Create new order</option>
              {mergeOrders.map((order) => (
                <option key={order.id} value={order.id}>
                  Add to {order.order_number}
                </option>
              ))}
            </select>
          </label>
          <label className="relative flex-1 min-w-40">
            <Search size={16} className="absolute left-2 top-3" />
            <input
              className={`${inputCls} pl-8`}
              aria-label="Search order products"
              placeholder="Search supplier catalogue"
              value={search}
              disabled={busy}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div className="pos-workstation-body">
          <div
            className="pos-product-browser space-y-3"
            tabIndex={0}
            role="region"
            aria-label="Supplier products and restock suggestions"
          >
            {(scope.error || catalogue.error || orders.error) && (
              <p role="alert" className="text-rose-700">
                {errorText(scope.error ?? catalogue.error ?? orders.error)}
              </p>
            )}
            <details className="rounded-xl border bg-white p-3">
              <summary className="font-bold text-sm">
                Suggested restock · {needs.length} products
              </summary>
              <p className="text-xs text-slate-500 my-2">
                Quantities refill to your configured minimum, after current availability.
                Zero-minimum items need a quantity. Verify strength, form and packaging before
                ordering a match.
              </p>
              {scope.isLoading ? (
                <p role="status">Loading current branch stock…</p>
              ) : !needs.length ? (
                <p className="text-xs">No out-of-stock or below-minimum products in this branch.</p>
              ) : (
                needs.map((need) => {
                  const match = exactRestockMatch(need.product, supplierItems);
                  return (
                    <div
                      key={need.product.id}
                      className="flex items-center gap-2 border-t py-2 text-xs"
                    >
                      <div className="flex-1">
                        <b>{need.product.name}</b>
                        <p>
                          {need.reason} · available {need.product.stock} ·{" "}
                          {need.quantity === null ? "Enter quantity" : `Suggested ${need.quantity}`}
                        </p>
                        {!match && (
                          <span className="text-amber-700">
                            Choose supplier and verify a catalogue product below.
                          </span>
                        )}
                      </div>
                      {match && (
                        <button
                          className={ghostBtn}
                          disabled={!allowed || busy}
                          onClick={() =>
                            need.quantity ? add(match, need.quantity) : setSearch(need.product.name)
                          }
                        >
                          {need.quantity ? `Add ${need.quantity}` : "Choose quantity"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </details>
            {catalogue.isPending ? (
              <p role="status">Loading supplier catalogue…</p>
            ) : !suppliers.length ? (
              <p className="rounded-xl bg-white p-4 text-sm">
                No approved supplier catalogue is available yet. Orders require a registered
                supplier and published products.
              </p>
            ) : !supplier ? (
              <p className="p-4">Choose a supplier to browse products.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">{(['all','low','out','recommended'] as const).map(value=><button key={value} className={stockFilter===value?primaryBtn:ghostBtn} onClick={()=>setStockFilter(value)} aria-pressed={stockFilter===value}>{({all:'All products',low:'Low stock',out:'Out of stock',recommended:'Recommended'})[value]}</button>)}</div>
                <p className="text-xs text-slate-500">Quantities use the source product’s selling unit. Verify strength, dosage form and packaging before submitting. Unmatched products require your own quantity.</p>
                <div className="overflow-auto rounded-xl border bg-white"><table className="w-full min-w-[900px] text-xs"><thead className="bg-slate-50 text-left"><tr>{['Select','Product','Current stock','Minimum','Incoming','Source available','Recommended','Unit price','Requested'].map(h=><th className="p-2" key={h}>{h}</th>)}</tr></thead><tbody>{matches.map(({item,product,incoming,recommended})=>{
                  const selected=cart.find(line=>line.product_id===item.product_id); return <tr key={item.product_id} className="border-t">
                    <td className="p-2"><input aria-label={`Select ${item.name}`} type="checkbox" checked={!!selected} disabled={!allowed||busy} onChange={e=>e.target.checked?add(item,recommended||1):quantity(item.product_id,0)}/></td>
                    <td className="p-2"><b>{item.name} {item.strength}</b><div>{item.generic_name} · {item.dosage_form}</div><div>{item.unit_of_measurement||'Verify selling unit'}{item.packaging?` · ${item.packaging}`:''}</div></td>
                    <td className={`p-2 ${product?.stock===0?'text-rose-600 font-bold':''}`}>{product ? product.stock===0?'Out of stock':product.stock : 'Match required'}</td><td className="p-2">{product?.min_stock_level||'Not set'}</td><td className="p-2">{incoming}</td><td className="p-2">{item.stock}</td><td className="p-2 font-bold text-blue-700">{recommended??'Enter quantity'}</td><td className="p-2">{money(item.unit_price)}</td>
                    <td className="p-2"><input aria-label={`Requested quantity for ${item.name}`} type="number" min={0} max={999999} step={1} className={`${inputCls} !w-24`} disabled={!allowed||busy} value={selected?.quantity??''} onChange={e=>{const n=Number(e.target.value); if(selected)quantity(item.product_id,n);else if(n>0)add(item,n);}}/></td>
                  </tr>;
                })}</tbody></table>{!matches.length&&<p className="p-4 text-sm">No products match these filters.</p>}</div>
              </div>
            )}
          </div>
          <aside
            className="pos-checkout rounded-xl border bg-white"
            aria-label="Purchase order cart"
          >
            <div className="pos-checkout-heading font-bold flex items-center gap-2">
              <ShoppingCart size={18} /> Order cart
            </div>
            <div className="pos-checkout-scroll space-y-3">
              <p className="text-xs text-slate-500">
                {selected
                  ? `Adding to ${selected.order_number}. Existing total ${money(selected.total_amount)}.`
                  : "New order · supplier quote requested before payment."}
              </p>
              {!cart.length ? (
                <p className="text-sm text-slate-500">
                  Tap products or restock suggestions to add quantities.
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.product_id} className="border-b pb-3 text-sm">
                    <b>{line.name}</b>
                    <p className="text-xs">{money(line.unit_price)} per unit</p>
                    <div className="flex gap-2 items-center mt-2">
                      <button
                        aria-label={`Decrease ${line.name}`}
                        disabled={busy}
                        onClick={() => quantity(line.product_id, line.quantity - 1)}
                      >
                        <Minus size={15} />
                      </button>
                      <input
                        aria-label={`Quantity for ${line.name}`}
                        type="number"
                        min={0}
                        max={999999}
                        value={line.quantity}
                        disabled={busy}
                        onChange={(e) => quantity(line.product_id, Number(e.target.value))}
                        className="border rounded p-1 w-20"
                      />
                      <button
                        aria-label={`Increase ${line.name}`}
                        disabled={busy}
                        onClick={() => quantity(line.product_id, line.quantity + 1)}
                      >
                        <Plus size={15} />
                      </button>
                      <span className="ml-auto text-xs">
                        {money(line.quantity * line.unit_price)}
                      </span>
                      <button
                        aria-label={`Remove ${line.name}`}
                        disabled={busy}
                        onClick={() => quantity(line.product_id, 0)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
              <label className="block text-xs">
                Order note
                <textarea
                  className={inputCls}
                  maxLength={500}
                  value={note}
                  disabled={busy}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="text-sm text-rose-700">
                  {error}
                </p>
              )}
              <button
                className={ghostBtn}
                disabled={!cart.length || busy}
                onClick={() => void download()}
              >
                <Download size={15} /> Download order · Excel
              </button>
              <button
                className={ghostBtn}
                disabled={busy || !cart.length}
                onClick={() => {
                  setCart([]);
                  setTarget("");
                }}
              >
                Clear cart
              </button>
            </div>
            <div className="pos-checkout-footer">
              <div className="pos-sale-total font-bold">
                <span>{selected ? "Additions estimate" : "Order estimate"}</span>
                <span>{money(total)}</span>
              </div>
              <button
                className={`${primaryBtn} pos-charge justify-center w-full`}
                disabled={!allowed || !cart.length || busy || !supplier || !scope.branch}
                onClick={() => setReview(true)}
              >
                Review & submit
              </button>
            </div>
          </aside>
        </div>
      </PosWorkstation>
      {review && (
        <Modal
          title={selected ? `Add products to ${selected.order_number}` : "Submit supplier order"}
          contained
          onClose={() => !busy && setReview(false)}
        >
          <div className="p-4 space-y-3 overflow-auto">
            <p>
              {suppliers.find(([id]) => id === supplier)?.[1]} ·{" "}
              {scope.branches.find((branch) => branch.id === scope.branch)?.name}
            </p>
            {cart.map((line) => (
              <p key={line.product_id}>
                {line.quantity} × {line.name} — {money(line.unit_price * line.quantity)}
              </p>
            ))}
            <b>
              {selected ? "Additions" : "Estimated total"}: {money(total)}
            </b>
            <p className="text-sm">
              This sends a shared quote request. Authorized buyer and supplier team members receive
              in-app notifications. No payment or stock receipt is recorded.
            </p>
            {error && (
              <p role="alert" className="text-rose-700">
                {error}
              </p>
            )}
          </div>
          <div className="p-4 border-t flex justify-end gap-2">
            <button className={ghostBtn} disabled={busy} onClick={() => setReview(false)}>
              Back
            </button>
            <button
              className={primaryBtn}
              disabled={busy || !allowed}
              onClick={() => void submit()}
            >
              {busy ? "Submitting…" : selected ? "Add to shared order" : "Submit order"}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
