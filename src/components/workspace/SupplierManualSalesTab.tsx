import { supplierInvoiceBalance } from "@/lib/supplier-sales";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, ShoppingCart, Trash2 } from "lucide-react";
import { ProductImage } from "@/components/common/ProductImage";
import { useAuth } from "@/hooks/useAuth";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { hasPermission } from "@/lib/access";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { isNetworkFailure } from "@/lib/offline-sync";
import {
  supplierPaymentMethods,
  supplierSaleTotals,
  type SupplierSalePayload,
  type SupplierSaleDraft,
  type SupplierSaleProduct,
} from "@/lib/supplier-sales";
import { formatNumber } from "@/lib/utils";
import { toDayKey } from "@/lib/date-range";
import { PosWorkstation } from "./PosWorkstation";
import { SupplierCustomerForm } from "./SupplierCustomersTab";
import { SupplierSalesTracking } from "./SupplierSalesTracking";
import { DocView } from "./DocumentsTab";
import type { BizDoc } from "@/lib/document-service";
import { Field, SectionHeader, cardCls, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";
import "./supplier-sales.css";
import { SupplierSaleProductSettings } from "./SupplierSaleProductSettings";
import { SupplierQuantityControl } from "./SupplierQuantityControl";
import { SupplierShiftExtensionNotice } from "./SupplierShiftExtensionNotice";

const emptySale = (kind: "cash" | "credit"): SupplierSalePayload => ({
  customer_id: "",
  kind,
  category: "wholesale",
  items: [],
  discount: 0,
  paid: 0,
  tendered: 0,
  method: "cash",
  reference: "",
  grace_days: 21,
  counter: false,
  rx_checked: false,
  note: "",
});

export function SupplierManualSalesTab({
  ws,
  kind,
  hideHeading = false,
  onReturn,
}: {
  ws: Workspace;
  kind: "cash" | "credit";
  hideHeading?: boolean;
  onReturn?:((source:import("@/lib/sales-returns").ReturnSourceLink)=>void)|undefined;
}) {
  const [tab, setTab] = useState<"New Sale" | "Tracking" | "Payments">("New Sale");
  const navigation = (
    <div className="flex gap-2 flex-wrap">
      {(["New Sale", "Tracking", "Payments"] as const).map((t) => (
        <button key={t} className={tab === t ? primaryBtn : ghostBtn} onClick={() => setTab(t)}>
          {t}
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-3">
      {!hideHeading && (
        <SectionHeader
          title={kind === "cash" ? "Cash Sales" : "Credit Sales"}
          subtitle="Supplier / Sales · Customer invoices use the shared order and fulfillment workflow"
        />
      )}
      {tab === "New Sale" ? (
        <SupplierSaleWorkstation
          key={`${ws.id}:${kind}:${ws.role}:${ws.access?.revision}:${ws.active_branch_id ?? ""}`}
          ws={ws}
          kind={kind}
          navigation={navigation}
          onTracking={() => setTab("Tracking")}
        />
      ) : (
        <>
          {navigation}
          <SupplierSalesTracking
            ws={ws}
            creditOnly={kind === "credit"}
            payments={tab === "Payments"}
            onReturn={onReturn}
          />
        </>
      )}
    </div>
  );
}

function SupplierSaleWorkstation({
  ws,
  kind,
  onTracking,
  navigation,
}: {
  ws: Workspace;
  kind: "cash" | "credit";
  onTracking: () => void;
  navigation: ReactNode;
}) {
  const { user } = useAuth();
  const scope = useInventoryScope(ws, true, false);
  const branch = scope.branch;
  const qc = useQueryClient();
  const [sale, setSale] = useState(() => emptySale(kind));
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchHost = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [pane, setPane] = useState<"products" | "cart">("products");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [holds, setHolds] = useState(false);
  const [draft, setDraft] = useState<SupplierSaleDraft>();
  const [doc, setDoc] = useState<BizDoc>();
  const [settings, setSettings] = useState<SupplierSaleProduct>();
  const [attempt, setAttempt] = useState<{
    key: string;
    payload: SupplierSalePayload;
    uncertain: boolean;
  }>();
  const storageKey = `afyadawa-supplier-sale:${user?.id ?? ""}:${ws.id}:${branch}:${kind}`;
  useEffect(() => {
    if (!branch || !user?.id) return;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.key && parsed?.payload?.kind === kind && Array.isArray(parsed.payload.items)) {
          setSale(parsed.payload);
          setAttempt({ ...parsed, uncertain: true });
          setError(
            "A previous submission needs confirmation. Retry it to recover the same order safely.",
          );
        }
      }
    } catch {
      setError(
        "Unable to restore the last submission. Review existing invoices before submitting again.",
      );
    }
  }, [storageKey, branch, user?.id, kind]);
  const customers = useQuery({
    queryKey: ["supplier-customers", ws.id, ws.access?.revision],
    queryFn: () => SupplierSalesService.customers(ws.id),
    refetchInterval: 15000,
  });
  const catalog = useQuery({
    queryKey: ["supplier-sale-catalog", ws.id, branch, ws.role, ws.access?.revision],
    queryFn: () => SupplierSalesService.catalog(ws.id, branch),
    enabled: scope.ready && !!branch,
    refetchInterval: 15000,
  });
  const drafts = useQuery({
    queryKey: ["supplier-sale-drafts", ws.id, branch, user?.id],
    queryFn: () => SupplierSalesService.drafts(ws.id, branch),
    enabled: scope.ready && !!branch && holds,
  });
  const products = catalog.data ?? [];
  const customer = customers.data?.find((c) => c.id === sale.customer_id);
  const totals = supplierSaleTotals(sale.items, products, sale.category, sale.discount);
  const paid =
    kind === "cash" ? (sale.method === "cash" ? totals.total : sale.tendered) : sale.paid;
  const payload = {
    ...sale,
    paid,
    tendered: sale.method === "cash" ? sale.tendered : paid,
    ...(draft ? { draft_id: draft.id, draft_revision: draft.revision } : {}),
  };
  const visible = products.filter((p) =>
    `${p.name} ${p.generic_name ?? ""} ${p.barcode ?? ""} ${p.sku ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const selectedProducts = sale.items.map((l) => ({
    line: l,
    product: products.find((p) => p.id === l.product_id),
  }));
  const locked = busy || !!attempt?.uncertain;
  useEffect(
    () =>
      scope.registerBranchGuard?.(() => {
        if (locked) {
          toast.info("Finish confirming the current sale before changing warehouse.");
          return false;
        }
        return (
          !sale.items.length ||
          window.confirm(
            "Change warehouse and clear this unsaved sale? Hold the sale first to keep it.",
          )
        );
      }),
    [scope.registerBranchGuard, locked, sale.items.length],
  );
  const canDiscount = hasPermission(ws, "sales.discount", branch, true);
  const availableCredit = customer ? Math.max(0, customer.credit_limit - customer.committed) : 0;
  const missing = selectedProducts.some(
    ({ line, product }) =>
      !product ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > product.available,
  );
  const setQuantity = (productId: string, quantity: number) =>
    setSale((s) => ({
      ...s,
      items: s.items.map((line) => (line.product_id === productId ? { ...line, quantity } : line)),
    }));
  const add = (p: SupplierSaleProduct) => {
    setSale((s) => {
      const found = s.items.find((l) => l.product_id === p.id);
      if ((found?.quantity ?? 0) >= p.available) return s;
      return {
        ...s,
        items: found
          ? s.items.map((l) => (l.product_id === p.id ? { ...l, quantity: l.quantity + 1 } : l))
          : [...s.items, { product_id: p.id, quantity: 1 }],
      };
    });
  };
  const scan = (code: string) => {
    const matches = products.filter((p) => p.barcode === code.trim());
    if (matches.length === 1 && matches[0]) {
      if (matches[0].available < 1) toast.error("This product is out of stock");
      else {
        add(matches[0]);
        setSearch("");
      }
    } else {
      setSearch(code);
      toast.error(
        matches.length
          ? "This barcode matches multiple products. Review their identities before selling."
          : "No active warehouse product matches this barcode.",
      );
    }
  };
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["supplier-sale-catalog", ws.id] }),
      qc.invalidateQueries({ queryKey: ["supplier-sales", ws.id] }),
      qc.invalidateQueries({ queryKey: ["supplier-sale-drafts", ws.id] }),
      qc.invalidateQueries({ queryKey: ["supplier-customers", ws.id] }),
      qc.invalidateQueries({ queryKey: ["wholesale"] }),
      qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
      qc.invalidateQueries({ queryKey: ["docs", ws.id] }),
    ]);
  };
  const clear = () => {
    setSale(emptySale(kind));
    setDraft(undefined);
    setAttempt(undefined);
    setError("");
    sessionStorage.removeItem(storageKey);
  };
  const submit = async () => {
    const actual = attempt?.uncertain ? attempt.payload : payload;
    const key = attempt?.uncertain ? attempt.key : crypto.randomUUID();
    const pending = { key, payload: actual, uncertain: true };
    setAttempt(pending);
    setBusy(true);
    setError("");
    let committed = false;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(pending));
      const id = await SupplierSalesService.create(ws.id, branch, actual, key);
      committed = true;
      sessionStorage.removeItem(storageKey);
      setAttempt(undefined);
      setSale(emptySale(kind));
      setDraft(undefined);
      await refresh();
      const summary = await SupplierSalesService.summary(id);
      if (summary)
        setDoc({
          ...summary.invoice,
          payment_info: `${summary.invoice.payment_info ?? ""} · Paid TZS ${formatNumber(summary.paid)} · Balance TZS ${formatNumber(supplierInvoiceBalance(summary))}`,
        });
      toast.success(
        customer?.connected_pharmacy_id
          ? "Order sent for pharmacy approval"
          : "Sale saved. Complete fulfillment in Tracking or Customer orders.",
      );
    } catch (e) {
      if (committed) {
        setAttempt(undefined);
        setError(
          "Sale saved. Open Tracking to view the confirmed order; the invoice preview could not refresh.",
        );
      } else {
        const uncertain =
          isNetworkFailure(e) ||
          /timed out|timeout|abort|confirmation.*pending/i.test(errorText(e));
        setAttempt(uncertain ? pending : undefined);
        if (!uncertain) sessionStorage.removeItem(storageKey);
        setError(errorText(e) + (uncertain ? " Retry to confirm the same transaction." : ""));
      }
    } finally {
      setBusy(false);
    }
  };
  const hold = async () => {
    setBusy(true);
    try {
      await SupplierSalesService.hold(ws.id, branch, payload, draft);
      clear();
      await qc.invalidateQueries({ queryKey: ["supplier-sale-drafts", ws.id] });
      toast.success("Draft order saved. Stock and prices will be checked again when submitted.");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const due = new Date();
  due.setDate(due.getDate() + sale.grace_days);
  const productChoices = visible.map((p) => (
    <article
      key={p.id}
      className={`p-3 flex gap-3 items-start hover:bg-blue-50/40 ${searchOpen ? "" : cardCls}`}
    >
      <ProductImage
        product={{ name: p.name, strength: p.strength ?? undefined }}
        src={p.image_src}
        discover={false}
        className="w-16 h-16 rounded-full overflow-hidden bg-slate-50 shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-bold text-sm">{p.name}</h3>
        <p className="text-blue-700 font-bold text-sm">
          TZS {formatNumber(sale.category === "retail" ? p.retail_price : p.wholesale_price)}
        </p>
        <p className="text-xs text-slate-500">
          FEFO: {p.batches.find((b) => b.available > 0)?.expiry ?? "No usable batch"} · Available:{" "}
          {formatNumber(p.available)}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            data-add-product
            className={`${ghostBtn} mt-auto justify-center`}
            disabled={
              locked ||
              p.available < 1 ||
              (sale.items.find((l) => l.product_id === p.id)?.quantity ?? 0) >= p.available
            }
            onClick={() => {
              add(p);
              setSearch("");
              searchInput.current?.focus();
              setSearchOpen(false);
            }}
          >
            {p.available < 1 ? "Out of stock" : "+ Add product"}
          </button>
        </div>
      </div>
    </article>
  ));
  const customerFields = (
    <fieldset disabled={locked} className="space-y-2">
      {" "}
      <Field label="Find customer">
        <input
          className={inputCls}
          placeholder="Search customer name or phone"
          value={customerSearch}
          onChange={(e) => setCustomerSearch(e.target.value)}
        />
      </Field>
      <Field label="Customer">
        <select
          className={inputCls}
          required
          value={sale.customer_id}
          onChange={(e) => {
            const c = customers.data?.find((c) => c.id === e.target.value);
            setSale((s) => ({
              ...s,
              customer_id: e.target.value,
              category: c?.price_category ?? s.category,
              grace_days: c?.grace_days ?? 21,
              counter: c?.connected_pharmacy_id ? false : s.counter,
            }));
          }}
        >
          <option value="">Select customer</option>
          {customers.data
            ?.filter(
              (c) =>
                c.is_active &&
                (c.id === sale.customer_id ||
                  `${c.full_name} ${c.phone ?? ""}`
                    .toLowerCase()
                    .includes(customerSearch.toLowerCase())),
            )
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
                {c.connected_pharmacy_id ? " · Connected" : ""}
              </option>
            ))}
        </select>
      </Field>
      {customers.isError && <p role="alert">{errorText(customers.error)}</p>}
      {customers.isPending && <p role="status">Loading customers…</p>}
      {hasPermission(ws, "crm.manage", null, true) && (
        <button className={ghostBtn} onClick={() => setAdding(true)}>
          + Add new customer
        </button>
      )}
    </fieldset>
  );
  const discountField = (
    <Field label="Discount (TZS)">
      <input
        className={inputCls}
        type="number"
        min="0"
        max={totals.subtotal}
        step="0.01"
        disabled={!canDiscount || locked}
        value={sale.discount}
        onChange={(e) => setSale((s) => ({ ...s, discount: Number(e.target.value) }))}
      />
    </Field>
  );
  const paidField = (
    <Field label={kind === "credit" ? "Paid today (TZS)" : "Amount received (TZS)"}>
      <div className="flex gap-2">
        <input
          className={inputCls}
          type="number"
          min="0"
          max={kind === "credit" ? totals.total : undefined}
          step="0.01"
          value={kind === "credit" ? sale.paid : sale.tendered}
          onChange={(e) =>
            setSale((s) => ({
              ...s,
              [kind === "credit" ? "paid" : "tendered"]: Number(e.target.value),
            }))
          }
        />
        <button
          className={ghostBtn}
          onClick={() =>
            setSale((s) => ({
              ...s,
              [kind === "credit" ? "paid" : "tendered"]: totals.total,
            }))
          }
        >
          Exact
        </button>
      </div>
    </Field>
  );
  const graceField = (
    <Field label="Grace period (days)">
      <select
        className={inputCls}
        value={sale.grace_days}
        onChange={(e) => setSale((s) => ({ ...s, grace_days: Number(e.target.value) }))}
      >
        {[...new Set([7, 14, 21, 30, 60, 90, sale.grace_days])]
          .sort((a, b) => a - b)
          .map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
      </select>
    </Field>
  );
  const priceCategoryField = (
    <div className="flex gap-1" aria-label="Price category">
      {(["retail", "wholesale"] as const).map((c) => (
        <button
          key={c}
          disabled={locked}
          aria-pressed={sale.category === c}
          className={sale.category === c ? primaryBtn : ghostBtn}
          onClick={() =>
            setSale((s) => ({
              ...s,
              category: c,
              items: s.items.map(({ product_id, quantity }) => ({ product_id, quantity })),
            }))
          }
        >
          {c === "retail" ? "Retail" : "Wholesale"}
        </button>
      ))}
    </div>
  );
  const heldSalesCanvas = (
    <section aria-label="Draft Orders" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Draft Orders</h2>
        <button className={ghostBtn} onClick={() => setHolds(false)}>
          Back to current sale
        </button>
      </div>
      <div className="overflow-auto p-5 space-y-3">
        {drafts.isPending ? (
          <p>Loading draft orders…</p>
        ) : drafts.isError ? (
          <p role="alert">
            {errorText(drafts.error)}{" "}
            <button className={ghostBtn} onClick={() => void drafts.refetch()}>
              Retry
            </button>
          </p>
        ) : (
          drafts.data
            ?.filter((d) => d.payload.kind === kind)
            .map((d) => (
              <div
                className="flex flex-wrap justify-between gap-2 border rounded-xl p-3"
                key={d.id}
              >
                <div className="text-sm">
                  <b>
                    {customers.data?.find((c) => c.id === d.payload.customer_id)?.full_name ??
                      "Customer not selected"}
                  </b>
                  <p>
                    {d.payload.items.length} products · {new Date(d.updated_at).toLocaleString()}
                  </p>
                  <ul className="text-xs text-slate-500 mt-1">
                    {d.payload.items.map((item) => (
                      <li key={item.product_id}>
                        {item.quantity} ×{" "}
                        {products.find((p) => p.id === item.product_id)?.name ??
                          "Product unavailable"}
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  className={ghostBtn}
                  disabled={locked}
                  onClick={() => {
                    if (
                      !sale.items.length ||
                      window.confirm("Replace the current unsaved cart with this draft order?")
                    ) {
                      setSale(structuredClone(d.payload));
                      setSearch("");
                      setSearchOpen(false);
                      setPane("products");
                      setError("");
                      setDraft(d);
                      setHolds(false);
                    }
                  }}
                >
                  Resume
                </button>
              </div>
            ))
        )}
        {drafts.data && !drafts.data.filter((d) => d.payload.kind === kind).length && (
          <p>No draft orders.</p>
        )}
      </div>
    </section>
  );
  return (
    <>
      <PosWorkstation className="supplier-sale-workstation">
        <div className="pos-workstation-toolbar flex flex-wrap justify-start gap-2 items-center">
          {navigation}
          {priceCategoryField}
          <button
            className={ghostBtn}
            disabled={locked}
            onClick={() => {
              setHolds(true);
              setPane("products");
              setSearchOpen(false);
            }}
          >
            Draft Orders
          </button>
          <button className={ghostBtn} disabled={locked} onClick={onTracking}>
            View invoices
          </button>
          <div className="supplier-sale-panes ml-auto">
            <button
              className={pane === "products" ? primaryBtn : ghostBtn}
              onClick={() => setPane("products")}
            >
              Products
            </button>
            <button
              className={pane === "cart" ? primaryBtn : ghostBtn}
              onClick={() => setPane("cart")}
            >
              Cart ({sale.items.length})
            </button>
          </div>
        </div>
        <div className={`pos-workstation-body supplier-sale-body supplier-pane-${pane}`}>
          <section
            className="pos-product-browser space-y-3"
            aria-label="Supplier products"
            tabIndex={0}
          >
            {holds ? (
              heldSalesCanvas
            ) : (
              <>
                <div
                  ref={searchHost}
                  className="sticky top-0 bg-slate-50 py-1 z-10"
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                      setSearchOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      searchInput.current?.focus();
                      setSearchOpen(false);
                    }
                  }}
                >
                  <label className="flex items-center gap-2">
                    <Search className="w-4 h-4" />
                    <input
                      ref={searchInput}
                      role="combobox"
                      aria-expanded={searchOpen}
                      aria-haspopup="dialog"
                      aria-controls="supplier-product-results"
                      autoComplete="off"
                      onFocus={() => setSearchOpen(true)}
                      className={inputCls}
                      aria-label="Search supplier products"
                      placeholder="Search medicine, generic name, SKU or barcode"
                      onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          if (!searchOpen) setSearchOpen(true);
                          else
                            searchHost.current
                              ?.querySelector<HTMLButtonElement>(
                                "[data-add-product]:not(:disabled)",
                              )
                              ?.focus();
                        }
                        if (e.key === "Enter" && search.trim()) {
                          e.preventDefault();
                          const exact = products.some((p) => p.barcode === search.trim());
                          if (exact) scan(search);
                          else if (visible.length === 1 && visible[0]) add(visible[0]);
                          else setSearchOpen(true);
                        }
                      }}
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setSearchOpen(true);
                      }}
                      disabled={locked}
                    />
                  </label>
                  {searchOpen && (
                    <div
                      id="supplier-product-results"
                      role="dialog"
                      aria-label="Product search results"
                      className="supplier-product-results rounded-xl border border-slate-200 bg-white shadow-xl mt-1 overflow-auto"
                    >
                      {catalog.isPending ? (
                        <p role="status">Loading warehouse products…</p>
                      ) : catalog.isError ? (
                        <p role="alert">
                          {errorText(catalog.error)}{" "}
                          <button className={ghostBtn} onClick={() => void catalog.refetch()}>
                            Reload stock
                          </button>
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          <p role="status" className="px-3 py-2 text-xs text-slate-500">
                            {visible.length} matching products
                          </p>
                          {productChoices}
                        </div>
                      )}
                      {!catalog.isPending && !catalog.isError && !visible.length && (
                        <p className="p-5">No matching products.</p>
                      )}
                    </div>
                  )}
                </div>
                {!searchOpen && (
                  <p className="text-xs text-slate-500">
                    Search or click above to select a product.
                  </p>
                )}
                {!sale.items.length && !searchOpen && (
                  <div
                    aria-label="Product canvas"
                    className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3"
                  >
                    {catalog.isPending ? (
                      <p role="status">Loading warehouse products…</p>
                    ) : catalog.isError ? (
                      <p role="alert">
                        {errorText(catalog.error)}{" "}
                        <button className={ghostBtn} onClick={() => void catalog.refetch()}>
                          Reload stock
                        </button>
                      </p>
                    ) : visible.length ? (
                      productChoices
                    ) : (
                      <p>No matching products.</p>
                    )}
                  </div>
                )}
                <div hidden={!sale.items.length} className={`${cardCls} overflow-auto`}>
                  <table className="w-full text-sm">
                    <thead className="text-left bg-slate-50">
                      <tr>
                        <th className="p-3">Product / batch</th>
                        <th className="p-3">Quantity</th>
                        <th className="p-3">Price</th>
                        <th className="p-3">Amount</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {selectedProducts.map(({ line, product: p }) => (
                        <tr className="border-t" key={line.product_id}>
                          <td className="p-3">
                            <b>{p?.name ?? "Unavailable product"}</b>
                            {p && hasPermission(ws, "products.edit", branch, true) && (
                              <button
                                disabled={locked}
                                className={`${ghostBtn} text-[10px] ml-2`}
                                onClick={() => setSettings(p)}
                              >
                                Prices &amp; tax
                              </button>
                            )}
                            <p className="text-xs text-slate-500">
                              {p?.batches
                                .filter((b) => b.available > 0)
                                .map((b) => `${b.number} (${b.expiry})`)
                                .join(" · ")}
                            </p>
                            {(!p || line.quantity > p.available) && (
                              <p className="text-red-700 text-xs">
                                Quantity exceeds available stock
                              </p>
                            )}
                          </td>
                          <td className="p-3">
                            <SupplierQuantityControl
                              name={p?.name ?? line.product_id}
                              label={`Quantity ${p?.name ?? line.product_id}`}
                              value={line.quantity}
                              available={p?.available ?? 0}
                              disabled={locked}
                              onChange={(quantity) => setQuantity(line.product_id, quantity)}
                            />
                          </td>
                          <td className="p-3">
                            {p && hasPermission(ws, "products.edit", branch, true) ? (
                              <input
                                className={`${inputCls} min-w-24 max-w-28`}
                                aria-label={`Unit price ${p.name}`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                disabled={locked}
                                value={
                                  line.unit_price ??
                                  (sale.category === "retail" ? p.retail_price : p.wholesale_price)
                                }
                                onChange={(e) =>
                                  setSale((s) => ({
                                    ...s,
                                    items: s.items.map((l) =>
                                      l.product_id === line.product_id
                                        ? { ...l, unit_price: Number(e.target.value) }
                                        : l,
                                    ),
                                  }))
                                }
                              />
                            ) : p ? (
                              formatNumber(
                                line.unit_price ??
                                  (sale.category === "retail" ? p.retail_price : p.wholesale_price),
                              )
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="p-3">
                            {p
                              ? formatNumber(
                                  (line.unit_price ??
                                    (sale.category === "retail"
                                      ? p.retail_price
                                      : p.wholesale_price)) * line.quantity,
                                )
                              : "—"}
                          </td>
                          <td className="p-3">
                            <button
                              className={ghostBtn}
                              aria-label={`Remove ${p?.name ?? line.product_id}`}
                              disabled={locked}
                              onClick={() =>
                                setSale((s) => ({
                                  ...s,
                                  items: s.items.filter((l) => l.product_id !== line.product_id),
                                }))
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!sale.items.length && (
                    <div className="text-center py-6 text-slate-500 text-sm">
                      <ShoppingCart className="mx-auto mb-2 w-5 h-5" />
                      Select products to start a sale.
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
          <aside className={`pos-checkout ${cardCls}`} aria-label="Supplier checkout">
            <div className="pos-checkout-heading">
              <h3 className="font-bold">{kind === "credit" ? "Credit terms" : "Order summary"}</h3>
            </div>
            <fieldset className="pos-checkout-scroll space-y-3" disabled={locked}>
              <div className="supplier-mobile-cart-lines space-y-2">
                {selectedProducts.map(({ line, product: p }) => (
                  <div className="border-b pb-2 text-sm" key={line.product_id}>
                    <b>{p?.name ?? "Unavailable product"}</b>
                    <div className="flex gap-2 items-center mt-1">
                      <SupplierQuantityControl
                        name={p?.name ?? line.product_id}
                        label={`Cart quantity ${p?.name ?? line.product_id}`}
                        value={line.quantity}
                        available={p?.available ?? 0}
                        disabled={locked}
                        onChange={(quantity) => setQuantity(line.product_id, quantity)}
                      />
                      <button
                        className={ghostBtn}
                        aria-label={`Remove cart item ${p?.name ?? line.product_id}`}
                        onClick={() =>
                          setSale((s) => ({
                            ...s,
                            items: s.items.filter((l) => l.product_id !== line.product_id),
                          }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {customerFields}
              {customer?.connected_pharmacy_id && (
                <p className="rounded-lg bg-blue-50 p-3 text-xs text-blue-800">
                  The pharmacy will receive this proposal and must approve it before fulfillment.
                  Its stock increases only after verified receiving.
                </p>
              )}
              {kind === "credit" && customer && (
                <>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      ["Credit limit", customer.credit_limit],
                      ["Already owes", customer.outstanding],
                      ["Overdue", customer.overdue],
                      ["Available credit", availableCredit],
                    ].map(([label, value]) => (
                      <p key={label} className="rounded-lg bg-slate-50 p-2">
                        {label}
                        <b className="block">TZS {formatNumber(Number(value))}</b>
                      </p>
                    ))}
                  </div>
                  <p className="text-xs">Due date: {toDayKey(due)}</p>
                </>
              )}
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <b>TZS {formatNumber(totals.subtotal)}</b>
                </div>
                {discountField}
                <div className="flex justify-between">
                  <span>Tax after discount</span>
                  <b>TZS {formatNumber(totals.tax)}</b>
                </div>
              </div>
              <Field label="Payment method">
                <select
                  className={inputCls}
                  value={sale.method}
                  onChange={(e) => setSale((s) => ({ ...s, method: e.target.value }))}
                >
                  {supplierPaymentMethods.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              {sale.method !== "cash" && (
                <Field label="Transaction reference">
                  <input
                    className={inputCls}
                    maxLength={200}
                    value={sale.reference}
                    onChange={(e) => setSale((s) => ({ ...s, reference: e.target.value }))}
                  />
                </Field>
              )}
              {paidField}
              {kind === "credit" && graceField}
              {kind === "credit" ? (
                <div className="space-y-1 text-sm">
                  <p>
                    Goes on credit{" "}
                    <b className="float-right">
                      TZS {formatNumber(Math.max(0, totals.total - paid))}
                    </b>
                  </p>
                  <p>
                    Customer will owe{" "}
                    <b className="float-right">
                      TZS {formatNumber((customer?.outstanding ?? 0) + totals.total - paid)}
                    </b>
                  </p>
                  <p>
                    Remaining credit{" "}
                    <b className="float-right">
                      TZS {formatNumber(availableCredit - totals.total + paid)}
                    </b>
                  </p>
                </div>
              ) : (
                <div className="text-sm space-y-1">
                  <p>
                    Balance due{" "}
                    <b className="float-right">
                      TZS {formatNumber(Math.max(0, totals.total - sale.tendered))}
                    </b>
                  </p>
                  <p>
                    Change{" "}
                    <b className="float-right">
                      TZS{" "}
                      {formatNumber(
                        sale.method === "cash" ? Math.max(0, sale.tendered - totals.total) : 0,
                      )}
                    </b>
                  </p>
                </div>
              )}
              {!customer?.connected_pharmacy_id && (
                <label className="flex gap-2 text-xs items-start">
                  <input
                    type="checkbox"
                    checked={sale.counter}
                    onChange={(e) => setSale((s) => ({ ...s, counter: e.target.checked }))}
                  />
                  Counter collection (confirm checked handover in Tracking)
                </label>
              )}
              <Field label="Notes">
                <textarea
                  className={inputCls}
                  maxLength={2000}
                  value={sale.note}
                  onChange={(e) => setSale((s) => ({ ...s, note: e.target.value }))}
                />
              </Field>
            </fieldset>
            <div className="pos-checkout-footer !block space-y-2">
              {error && (
                <div className="space-y-2">
                  <p role="alert" className="text-red-700 text-xs max-h-20 overflow-auto">{error}</p>
                  <SupplierShiftExtensionNotice key={error} ws={ws} branch={branch || null} error={error} />
                </div>
              )}
              <div className="flex justify-between font-bold text-lg">
                <span>Total</span>
                <span>TZS {formatNumber(totals.total)}</span>
              </div>
              <button
                className={`${primaryBtn} w-full justify-center pos-charge`}
                disabled={
                  busy ||
                  (!attempt?.uncertain &&
                    (!branch ||
                      !customer ||
                      !sale.items.length ||
                      catalog.isError ||
                      customers.isError ||
                      missing ||
                      totals.total <= 0 ||
                      (kind === "credit" && totals.total - paid > availableCredit)))
                }
                onClick={() => void submit()}
              >
                {busy
                  ? "Saving…"
                  : attempt?.uncertain
                    ? "Retry / confirm previous submission"
                    : kind === "credit"
                      ? "Create credit invoice"
                      : "Complete sale & open invoice"}
              </button>
              <div className="flex gap-2">
                <button
                  className={`${ghostBtn} flex-1 justify-center`}
                  disabled={locked || !sale.items.length}
                  onClick={() => void hold()}
                >
                  Save draft order
                </button>
                <button
                  className={`${ghostBtn} flex-1 justify-center text-red-700`}
                  disabled={locked}
                  onClick={() => {
                    if (!sale.items.length || window.confirm("Clear this unsaved sale?")) clear();
                  }}
                >
                  Clear sale
                </button>
              </div>
            </div>
          </aside>
        </div>
      </PosWorkstation>
      {settings && (
        <SupplierSaleProductSettings
          pharmacy={ws.id}
          branch={branch}
          product={settings}
          onClose={() => setSettings(undefined)}
          onSaved={() => {
            setSettings(undefined);
            void refresh();
            toast.success("Product prices and tax saved");
          }}
        />
      )}
      {adding && (
        <SupplierCustomerForm
          ws={ws}
          customer={null}
          onClose={() => setAdding(false)}
          onSaved={(id) => {
            setAdding(false);
            setSale((s) => ({ ...s, customer_id: id }));
            void qc.invalidateQueries({ queryKey: ["supplier-customers", ws.id] });
          }}
        />
      )}

      {doc && <DocView ws={ws} doc={doc} onClose={() => setDoc(undefined)} />}
    </>
  );
}
