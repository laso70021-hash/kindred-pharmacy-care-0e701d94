import { PosWorkstation } from "./PosWorkstation";
import { PosExitButton } from "./PosExitButton";
import { useOffline } from "@/components/pwa/OfflineProvider";
import { useOnline } from "@/hooks/useOnline";
import { ProductImage, ProductImageCredit } from "@/components/common/ProductImage";
import { hasPermission } from "@/lib/access";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Plus, Minus, Trash2, Wallet, ShoppingBag, Bike } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Workspace } from "@/lib/pharmacy-types";
import { BrandingService, PosService, WorkspaceService } from "@/lib/pharmacy-service";
import { changeDue, drawerSummary, isReadOnly } from "@/lib/workspace";
import { businessDayKey } from "@/lib/shift-management";
import { useShiftState } from "@/hooks/useShiftState";
import { formatNumber } from "@/lib/utils";
import { ReceiptModal, type ReceiptData } from "./ReceiptModal";
import { useAuth } from "@/hooks/useAuth";
import { Empty, Field, inputCls, primaryBtn, ghostBtn, cardCls, errorText } from "./ws-ui";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { InventoryBranchSelect } from "./InventoryBranchSelect";
import { posAvailableStock } from "@/lib/pos-stock";
import { continuityRequest } from "@/lib/continuity";
import { supabase as continuityAuth } from "@/integrations/supabase/client";
import { usePosSounds } from "@/hooks/usePosSounds";

const METHODS = [
  { v: "cash", l: "Cash" },
  { v: "mpesa", l: "M-Pesa" },
  { v: "tigopesa", l: "Tigo Pesa" },
  { v: "airtel", l: "Airtel" },
  { v: "card", l: "Card" },
];
type Line = { id: string; qty: number };

export function PosTab({ ws, onExit }: { ws: Workspace; onExit?: () => void }) {
  const pid = ws.id;
  const finance =
    (ws.role === "owner" || ws.role === "admin" || ws.role === "manager") &&
    hasPermission(ws, "reports.finance", ws.active_branch_id ?? null) &&
    hasPermission(ws, "shifts.manage", ws.active_branch_id ?? null);
  const offline = useOffline(),
    online = useOnline();
  const qc = useQueryClient();
  const playSound = usePosSounds();
  const { products, batches, branches, branch, setBranch, key } = useInventoryScope(
    ws,
    true,
    true,
    15_000,
  );
  const { data: sales = [] } = useQuery({
    queryKey: key("sales", branch),
    queryFn: () => WorkspaceService.getSales(pid, branch ? [branch] : []),
    enabled: !!branch && finance,
  });
  const open = branches.filter((b) => b.is_active);
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [method, setMethod] = useState("cash");
  const [discount, setDiscount] = useState("");
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [deliver, setDeliver] = useState(false);
  const [dl, setDl] = useState({ address: "", name: "", phone: "", note: "" });
  const [drawer, setDrawer] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const auth = useAuth();
  const shiftState = useShiftState(pid, auth.user?.id ?? "", ws.active_branch_id ?? null);
  const readOnly = isReadOnly(ws.status, ws.role);

  const { data: continuityReserved = {} } = useQuery({
    queryKey: key("continuity-reserved", branch),
    enabled: !!branch,
    queryFn: async () => {
      const client = continuityAuth as unknown as {
        rpc: (
          name: string,
          args: Record<string, unknown>,
        ) => Promise<{ data: Record<string, number> | null; error: { code?: string } | null }>;
      };
      const result = await client.rpc("continuity_reserved_by_batch", {
        _pharmacy: pid,
        _branch: branch,
      });
      if (result.error) {
        if (result.error.code === "PGRST202") return {};
        throw result.error;
      }
      return result.data ?? {};
    },
    refetchInterval: 15_000,
  });

  const available = useMemo(
    () =>
      posAvailableStock(
        products,
        batches.map((b) => ({
          ...b,
          quantity: Math.max(0, b.quantity - (continuityReserved[b.id] ?? 0)),
        })),
        branch,
      ),
    [products, batches, branch, continuityReserved],
  );
  const stockHere = (p: (typeof products)[number]) => available.get(p.id) ?? 0;
  const shown = products.filter(
    (p) =>
      p.is_active &&
      `${p.name} ${p.generic_name} ${p.barcode} ${p.sku}`.toLowerCase().includes(q.toLowerCase()),
  );
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const subtotal = cart.reduce((a, l) => a + (byId.get(l.id)?.selling_price || 0) * l.qty, 0);
  const canDiscount = !ws.access || hasPermission(ws, "sales.discount", branch, true);
  const disc = canDiscount ? Math.min(Number(discount) || 0, subtotal) : 0;
  const total = subtotal - disc;
  const change = method === "cash" && tendered ? changeDue(total, Number(tendered)) : null;

  useEffect(() => {
    if (!auth.user || !branch) return;
    let active = true;
    const prepare = async (activate = false) => {
      try {
        const { data } = await continuityAuth.auth.getSession();
        const result = await continuityRequest<{ enabled: boolean }>(
          "bootstrap",
          { branchId: branch, expectedUserId: auth.user!.id, activate },
          data.session?.access_token,
        );
        if (active)
          localStorage.setItem(
            `afyadawa:continuity:prepared:${auth.user!.id}`,
            result.enabled ? "1" : "0",
          );
      } catch {
        if (active)
          localStorage.setItem(
            `afyadawa:continuity:prepared:${auth.user!.id}`,
            "0",
          ); /* New requests can use Supabase; existing gateway UUIDs retain their route. */
      }
    };
    void prepare(true);
    const timer = setInterval(() => void prepare(), 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [auth.user?.id, branch, shiftState.mine?.id, shiftState.mine?.status]);
  useEffect(() => {
    if (!auth.user || busy) return;
    let active = true;
    const check = async () => {
      if (localStorage.getItem(`afyadawa:continuity:prepared:${auth.user!.id}`) !== "1") return;
      try {
        const result = await continuityRequest<{ backend: string; requiresContinuityUI?: boolean }>(
          "status",
          {
            expectedUserId: auth.user!.id,
          },
        );
        if (active && (result.backend === "cloudhike" || result.requiresContinuityUI)) {
          localStorage.setItem(
            `afyadawa:continuity:draft:${auth.user!.id}`,
            JSON.stringify({
              branch,
              cart: cart.map((l) => ({
                id: l.id,
                qty: l.qty,
                name: byId.get(l.id)?.name ?? "",
                price: byId.get(l.id)?.selling_price ?? 0,
              })),
              method,
              discount,
              reference,
            }),
          );
          window.location.assign("/continuity");
        }
      } catch {
        /* Preserve the workstation and its durable pending operations. */
      }
    };
    const timer = setInterval(() => void check(), 15_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [auth.user?.id, busy, branch, cart, byId, method, discount, reference]);

  const add = (id: string, d: number) => {
    const p = byId.get(id);
    if (!p) return;
    const current = cart.find((line) => line.id === id)?.qty ?? 0;
    if (d > 0 && current >= stockHere(p)) {
      toast.error(`No more ${p.name} in this branch`);
      return;
    }
    setCart((c) => {
      const cur = c.find((l) => l.id === id)?.qty || 0;
      const next = Math.min(stockHere(p), cur + d);
      if (next <= 0) return c.filter((l) => l.id !== id);
      return cur
        ? c.map((l) => (l.id === id ? { ...l, qty: next } : l))
        : [...c, { id, qty: next }];
    });
    if (d > 0) playSound("add");
  };
  useEffect(() => setCart([]), [branch]);

  const checkout = async () => {
    if (cart.some((line) => line.qty > (available.get(line.id) ?? 0))) {
      toast.error(
        "Stock changed. Remove unavailable products or reduce their quantities before charging.",
      );
      return;
    }
    if (method === "cash" && tendered && change === null) {
      toast.error("Cash given is less than the total");
      return;
    }
    if (deliver && !online) {
      toast.error("Delivery dispatch needs internet. Record a collection sale or reconnect.");
      return;
    }
    if (deliver && !dl.address.trim()) {
      toast.error("Enter the delivery address");
      return;
    }
    setBusy(true);
    try {
      const saved = await offline.capture({
        pharmacyId: pid,
        branchId: branch,
        kind: "sale",
        ...(shiftState.mine &&
        (shiftState.mine.branch_id === branch || shiftState.mine.branch_id === null)
          ? { shiftId: shiftState.mine.id }
          : {}),
        payload: {
          items: cart.map((l) => ({
            product_id: l.id,
            name: byId.get(l.id)?.name ?? "",
            quantity: l.qty,
            unit_price: byId.get(l.id)?.selling_price ?? 0,
          })),
          method,
          discount: disc,
          reference,
          ...(deliver ? { delivery: dl } : {}),
        },
        summary: `Sale · ${cart.reduce((n, l) => n + l.qty, 0)} items · TZS ${formatNumber(total)} (${open.find((b) => b.id === branch)?.name ?? ""})`,
      });
      if (saved.status === "review")
        throw new Error(
          saved.error || "Sale rejected. Review this device transaction before trying again.",
        );
      const queued = saved.status !== "synced";
      playSound("charge");
      const saleId = saved.serverId ?? saved.id;
      if (deliver && queued)
        toast.info(
          "Sale is queued. Delivery was not dispatched; details are retained with the queued sale.",
        );
      if (deliver && !queued) {
        const { data: jobId, error: dErr } = await supabase.rpc("create_sale_delivery", {
          _sale: saleId,
          _dropoff: dl.address,
          _recipient: dl.name,
          _phone: dl.phone,
          _note: dl.note,
        });
        if (dErr) toast.error(`Sale saved, but delivery failed: ${dErr.message}`);
        else {
          const { data: job } = await supabase
            .from("delivery_jobs")
            .select("tracking_number")
            .eq("id", jobId as string)
            .maybeSingle();
          toast.success(`Sent to Deliveries & Tracking · ${job?.tracking_number ?? ""}`);
        }
        setDeliver(false);
        setDl({ address: "", name: "", phone: "", note: "" });
      }
      toast.success(
        queued
          ? "Sale saved on this device — pending database sync/review"
          : change
            ? `Sale saved. Change: TZS ${formatNumber(change)}`
            : saved.backend === "cloudhike"
              ? "Sale saved on CloudHike. Reconciliation is automatic."
              : "Sale saved",
      );
      setReceipt({
        pending: queued,
        invoice: `${queued ? "PENDING" : saved.backend === "cloudhike" ? "CONT" : "INV"}-${saleId.slice(0, 8).toUpperCase()}`,
        business: ws.name,
        branch: open.find((b) => b.id === branch)?.name || "",
        logoUrl: online
          ? await BrandingService.getLogoUrls(ws.id)
              .then((l) => l.branches[branch] || l.main)
              .catch(() => null)
          : null,
        cashier: auth.user?.email || "Cashier",
        date: new Date(),
        items: cart.map((l) => {
          const p = byId.get(l.id);
          return {
            name: p?.name || "",
            strength: p?.strength,
            qty: l.qty,
            price: p?.selling_price || 0,
          };
        }),
        subtotal,
        discount: disc,
        total,
        method,
        tendered: Number(tendered) || undefined,
        change,
        reference,
      });
      setCart([]);
      setDiscount("");
      setTendered("");
      setReference("");
      void qc.invalidateQueries({ queryKey: ["ws", pid] });
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PosWorkstation>
      {receipt && <ReceiptModal data={receipt} onClose={() => setReceipt(null)} />}
      <div className="pos-workstation-toolbar flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            autoFocus
            className={`${inputCls} pl-9`}
            placeholder="Search name or scan barcode"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <InventoryBranchSelect
          branches={open}
          className={`${inputCls} sm:w-52`}
          value={branch}
          onChange={setBranch}
          allowAll={false}
        />
        {finance && (
          <button className={ghostBtn} onClick={() => setDrawer((v) => !v)}>
            <Wallet className="w-3.5 h-3.5" /> Cash drawer
          </button>
        )}
        {onExit && <PosExitButton hasCart={cart.length > 0} busy={busy} onExit={onExit} />}
      </div>
      {finance && drawer && shiftState.now !== null && (
        <div className="pos-cash-drawer">
          <CashDrawer
            sales={sales.filter(
              (s) =>
                s.branch_id === branch &&
                businessDayKey(s.created_at, shiftState.snapshot?.rules.timezone) ===
                  businessDayKey(
                    shiftState.now ?? s.created_at,
                    shiftState.snapshot?.rules.timezone,
                  ),
            )}
          />
        </div>
      )}

      <div className="pos-workstation-body">
        <section className="pos-product-browser" aria-label="Browse POS products" tabIndex={0}>
          {open.length === 0 ? (
            <Empty>Add a branch first — sales come out of a branch's stock.</Empty>
          ) : shown.length === 0 ? (
            <Empty>No matching products in this branch.</Empty>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2">
              {shown.map((p) => {
                const s = stockHere(p);
                return (
                  <div key={p.id} className="min-w-0">
                    <button
                      disabled={s <= 0 || readOnly}
                      onClick={() => add(p.id, 1)}
                      className={`${cardCls} w-full overflow-hidden text-left flex flex-col disabled:opacity-50 hover:border-blue-400 transition-colors`}
                    >
                      <div className="h-20 sm:h-24 bg-slate-100 flex items-center justify-center w-full">
                        <ProductImage
                          product={p}
                          src={p.image_src}
                          showCredit={false}
                          fallback={
                            <img
                              src="/images/pos-medicine-fallback.png"
                              alt=""
                              aria-hidden="true"
                              loading="lazy"
                              className="w-full h-full object-contain opacity-35"
                            />
                          }
                        />
                      </div>
                      <div className="w-full p-2 space-y-0.5 text-center">
                        <div className="font-bold text-xs leading-tight break-words">
                          {p.name} {p.strength}
                        </div>
                        <div className="text-sm font-black text-blue-600">
                          TZS {formatNumber(p.selling_price)}
                        </div>
                        <div
                          className={`text-[11px] font-bold ${s > 0 ? "text-emerald-600" : "text-rose-600"}`}
                        >
                          {s > 0 ? `${s} left` : "Out of stock"}
                          {p.is_prescription_required ? " · Rx" : ""}
                        </div>
                      </div>
                    </button>
                    <ProductImageCredit product={p} src={p.image_src} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
        <section aria-label="Current sale and checkout" className={`${cardCls} pos-checkout`}>
          <div className="pos-checkout-heading font-black text-sm flex items-center gap-2">
            <ShoppingBag className="w-4 h-4" /> Current sale
          </div>
          <div className="pos-checkout-scroll space-y-3">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-400">Tap products to add them.</p>
            ) : (
              <ul className="space-y-2">
                {cart.map((l) => {
                  const p = byId.get(l.id);
                  if (!p) return null;
                  return (
                    <li key={l.id} className="flex items-center gap-2 text-xs">
                      <span className="flex-1 font-semibold">{p.name}</span>
                      <button aria-label="Less" onClick={() => add(l.id, -1)}>
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-black">{l.qty}</span>
                      <button aria-label="More" onClick={() => add(l.id, 1)}>
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-16 text-right font-bold">
                        {formatNumber(p.selling_price * l.qty)}
                      </span>
                      <button aria-label="Remove" onClick={() => add(l.id, -l.qty)}>
                        <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {canDiscount && (
              <Field label="Discount (TZS)">
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </Field>
            )}
            <div className="grid grid-cols-3 gap-1.5">
              {METHODS.map((m) => (
                <button
                  key={m.v}
                  onClick={() => setMethod(m.v)}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold ${method === m.v ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200"}`}
                >
                  {m.l}
                </button>
              ))}
            </div>
            {method === "cash" ? (
              <Field
                label="Cash given"
                hint={change !== null ? `Change: TZS ${formatNumber(change)}` : undefined}
              >
                <input
                  type="number"
                  min={0}
                  className={inputCls}
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                />
              </Field>
            ) : (
              <Field label="Transaction reference">
                <input
                  className={inputCls}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </Field>
            )}
            <button
              type="button"
              onClick={() => setDeliver((v) => !v)}
              className={`w-full flex items-center justify-center gap-2 px-2 py-2 rounded-lg border text-xs font-bold ${deliver ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200"}`}
            >
              <Bike className="w-4 h-4" />{" "}
              {deliver ? "Will send to delivery rider" : "Submit to delivery rider"}
            </button>
            {deliver && (
              <div className="space-y-2">
                <Field label="Delivery address *">
                  <input
                    className={inputCls}
                    value={dl.address}
                    onChange={(e) => setDl({ ...dl, address: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Recipient">
                    <input
                      className={inputCls}
                      value={dl.name}
                      onChange={(e) => setDl({ ...dl, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Phone">
                    <input
                      className={inputCls}
                      value={dl.phone}
                      onChange={(e) => setDl({ ...dl, phone: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Note for rider">
                  <input
                    className={inputCls}
                    value={dl.note}
                    onChange={(e) => setDl({ ...dl, note: e.target.value })}
                  />
                </Field>
                <p className="text-[11px] text-slate-500">
                  A tracking number (e.g. PAP16112026) is created automatically in Deliveries &
                  Tracking.
                </p>
              </div>
            )}
          </div>
          <div className="pos-checkout-footer">
            <div className="pos-sale-total font-black">
              <span>Total</span>
              <span>TZS {formatNumber(total)}</span>
            </div>
            <button
              className={`${primaryBtn} pos-charge w-full justify-center py-3 text-sm`}
              disabled={busy || cart.length === 0 || readOnly || !branch}
              onClick={checkout}
            >
              {busy ? "Saving…" : `Charge TZS ${formatNumber(total)}`}
            </button>
          </div>
        </section>
      </div>
    </PosWorkstation>
  );
}

function CashDrawer({ sales }: { sales: { total: number; payment_method: string }[] }) {
  const [float, setFloat] = useState("");
  const [counted, setCounted] = useState("");
  const d = drawerSummary(sales, Number(float) || 0, counted === "" ? null : Number(counted));
  return (
    <div className={`${cardCls} p-4 grid sm:grid-cols-4 gap-3 text-xs`}>
      <div>
        <div className="text-slate-500">Today's sales ({sales.length})</div>
        <div className="font-black text-base">TZS {formatNumber(d.total)}</div>
        <div className="text-slate-500 mt-1">
          {Object.entries(d.byMethod)
            .map(([m, v]) => `${m}: ${formatNumber(v)}`)
            .join(" · ") || "—"}
        </div>
      </div>
      <Field label="Opening float">
        <input
          type="number"
          min={0}
          className={inputCls}
          value={float}
          onChange={(e) => setFloat(e.target.value)}
        />
      </Field>
      <Field label="Counted cash">
        <input
          type="number"
          min={0}
          className={inputCls}
          value={counted}
          onChange={(e) => setCounted(e.target.value)}
        />
      </Field>
      <div>
        <div className="text-slate-500">Expected cash</div>
        <div className="font-black text-base">TZS {formatNumber(d.expectedCash)}</div>
        {d.overShort !== null && (
          <div className={`font-bold ${d.overShort < 0 ? "text-rose-600" : "text-emerald-600"}`}>
            {d.overShort === 0
              ? "Balanced"
              : d.overShort < 0
                ? `Short ${formatNumber(-d.overShort)}`
                : `Over ${formatNumber(d.overShort)}`}
          </div>
        )}
      </div>
    </div>
  );
}
