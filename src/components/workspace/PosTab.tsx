import { VirtualProductGrid } from "./VirtualProductGrid";
import { ProductNewBadge } from "./ProductNewBadge";
import { PosWorkstation } from "./PosWorkstation";
import { useOffline } from "@/components/pwa/OfflineProvider";
import { useOnline } from "@/hooks/useOnline";
import { usePosSound } from "@/hooks/usePosSound";
import { hasPermission } from "@/lib/access";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Wallet,
  ShoppingBag,
  Bike,
  Pause,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cloudhike } from "@/lib/cloudhike-browser-client";
import type { Workspace } from "@/lib/pharmacy-types";
import { BrandingService, PosService, type RxItem } from "@/lib/pharmacy-service";
import { changeDue, isReadOnly } from "@/lib/workspace";
import { useShiftState } from "@/hooks/useShiftState";
import { formatNumber } from "@/lib/utils";
import { ReceiptModal, type ReceiptData } from "./ReceiptModal";
import { useAuth } from "@/hooks/useAuth";
import { Empty, Field, Modal, inputCls, primaryBtn, ghostBtn, cardCls, errorText } from "./ws-ui";
import { useInventoryScope } from "@/hooks/useInventoryScope";
import { useHeldSales } from "@/hooks/useHeldSales";
import { resumeHeldLines } from "@/lib/pos-held-sales";
import { PosCashDrawer } from "./PosCashDrawer";
import { BlindShiftCloseModal } from "./BlindShiftCloseModal";
import { CovloDocumentReview } from "./CovloDocumentReview";
import { PosPrescriptionOption } from "./PosPrescriptionOption";
import { ShiftsTab } from "./ShiftsTab";
import "./business-dashboard.css";

const METHODS = [
  { v: "cash", l: "Cash" },
  { v: "mpesa", l: "M-Pesa" },
  { v: "tigopesa", l: "Tigo Pesa" },
  { v: "airtel", l: "Airtel" },
  { v: "card", l: "Card" },
];
type Line = { id: string; qty: number };

export function PosTab({
  ws,
  onNavigate,
  onPrescription,
  checkoutOverride,
}: {
  ws: Workspace;
  onNavigate?: ((tab: string) => void) | undefined;
  onPrescription?: ((items: RxItem[]) => void) | undefined;
  checkoutOverride?: ReactNode;
}) {
  const pid = ws.id;
  const sounds = usePosSound();
  const finance =
    (ws.role === "owner" || ws.role === "admin" || ws.role === "manager") &&
    hasPermission(ws, "reports.finance", ws.active_branch_id ?? null) &&
    hasPermission(ws, "shifts.manage", ws.active_branch_id ?? null);
  const offline = useOffline(),
    online = useOnline();
  const qc = useQueryClient();
  const { products, branches, branch, setBranch, key, registerBranchGuard } = useInventoryScope(
    ws,
    true,
  );
  const open = branches.filter((b) => b.is_active);
  const [q, setQ] = useState("");
  const filteredQuery = useDeferredValue(q);
  const productBrowser = useRef<HTMLElement>(null);
  const [category, setCategory] = useState("");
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
  const [heldOpen, setHeldOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [shiftPanel, setShiftPanel] = useState(false);
  const [returns, setReturns] = useState(false);
  const [rxReview, setRxReview] = useState(false);
  const [usePrescriptionQueue, setUsePrescriptionQueue] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const charge = useRef<HTMLButtonElement>(null);
  const inFlight = useRef(false);
  const auth = useAuth();
  const held = useHeldSales(
    JSON.stringify([auth.user?.id, ws.id, branch, ws.role, ws.access?.revision]),
  );
  const shiftState = useShiftState(pid, auth.user?.id ?? "", branch || null);
  const readOnly = isReadOnly(ws.status, ws.role);

  useEffect(
    () =>
      registerBranchGuard?.(
        () =>
          !busy &&
          (!cart.length ||
            window.confirm(
              "Change branch and clear this unsaved cart? Hold the sale first to keep it.",
            )),
      ),
    [registerBranchGuard, busy, cart.length],
  );
  const stockHere = (p: (typeof products)[number]) => p.stock_by_branch[branch] || 0;
  const shown = products.filter(
    (p) =>
      p.is_active &&
      (!category || (p.category || "Uncategorised") === category) &&
      `${p.name} ${p.generic_name} ${p.barcode} ${p.sku}`
        .toLowerCase()
        .includes(filteredQuery.toLowerCase()),
  );
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const subtotal = cart.reduce((a, l) => a + (byId.get(l.id)?.selling_price || 0) * l.qty, 0);
  const canDiscount = !ws.access || hasPermission(ws, "sales.discount", branch, true);
  const disc = canDiscount ? Math.max(0, Math.min(Number(discount) || 0, subtotal)) : 0;
  const total = subtotal - disc;
  const change = method === "cash" && tendered ? changeDue(total, Number(tendered)) : null;
  const categories = [
    ...new Set(products.filter((p) => p.is_active).map((p) => p.category || "Uncategorised")),
  ].sort();
  const hasRxItems =
    ws.business_type === "pharmacy" && cart.some((l) => byId.get(l.id)?.is_prescription_required);
  const rxRequired = hasRxItems && usePrescriptionQueue;
  const matchingShift =
    shiftState.mine?.branch_id === branch && shiftState.mine.status === "active";
  const shiftUnknown = online && (shiftState.stale || shiftState.isError);
  const shiftLabel = shiftState.isLoading
    ? "Checking your shift…"
    : shiftUnknown
      ? "Refresh shift status"
      : shiftState.mine?.status === "on_break" && shiftState.mine.branch_id === branch
        ? "Resume shift to charge"
        : shiftState.mine
          ? "Manage your current shift"
          : "Open shift to charge";
  const shiftAction =
    (!matchingShift || shiftUnknown) &&
    !readOnly &&
    !!branch &&
    online &&
    !shiftState.isLoading &&
    hasPermission(ws, "shifts.view", branch, true);
  const blocker = readOnly
    ? "Account is read-only"
    : !branch
      ? "Choose a branch"
      : shiftState.isLoading || !matchingShift || shiftUnknown
        ? shiftLabel
        : !cart.length
          ? "Add products to charge"
          : rxRequired
            ? "Review prescription in dispensing queue"
            : method === "cash" && (!tendered || Number(tendered) < total)
              ? "Enter enough cash given"
              : "";
  useEffect(() => {
    if (shiftPanel && matchingShift && !shiftUnknown) setShiftPanel(false);
  }, [shiftPanel, matchingShift, shiftUnknown]);
  const hold = () => {
    if (!cart.length) return;
    try {
      held.update((rows) => [
        ...rows,
        { id: crypto.randomUUID(), at: new Date().toISOString(), lines: cart },
      ]);
      void sounds.play("pending");
      setCart([]);
      setDiscount("");
      setTendered("");
      setReference("");
      toast.success("Sale held on this device. No stock or payment was recorded.");
    } catch (e) {
      void sounds.play("error");
      toast.error(errorText(e));
    }
  };
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (receipt || heldOpen || drawer || closing || shiftPanel || returns || rxReview) return;
      if (event.key === "F2") {
        event.preventDefault();
        search.current?.focus();
      }
      if (event.key === "F9") {
        event.preventDefault();
        charge.current?.click();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [receipt, heldOpen, drawer, closing, shiftPanel, returns, rxReview]);

  const add = (id: string, d: number) => {
    if (checkoutOverride) {
      toast.info('This order has fixed quantities. Return to the current sale to add retail products.');
      return;
    }
    const p = byId.get(id);
    if (!p) return;
    const current = cart.find((line) => line.id === id)?.qty ?? 0;
    if (d > 0 && current >= stockHere(p)) {
      void sounds.play("error");
      toast.error(`No more ${p.name} in this branch`);
      return;
    }
    if (d < 0 && !current) return;
    void sounds.play(d > 0 ? "add" : "remove");
    setCart((c) => {
      const cur = c.find((l) => l.id === id)?.qty || 0;
      const next = Math.min(stockHere(p), cur + d);
      if (next <= 0) return c.filter((l) => l.id !== id);
      return cur
        ? c.map((l) => (l.id === id ? { ...l, qty: next } : l))
        : [...c, { id, qty: next }];
    });
  };
  useEffect(() => setCart([]), [branch]);
  useEffect(() => {
    if (!cart.length) setUsePrescriptionQueue(false);
  }, [cart.length]);

  const checkout = async () => {
    if (inFlight.current || blocker) return;
    if (cart.some((l) => !byId.get(l.id)?.is_active || l.qty > stockHere(byId.get(l.id)!))) {
      void sounds.play("error");
      toast.error("Stock changed. Review this sale before charging.");
      return;
    }
    sounds.prepare();
    if (method === "cash" && tendered && change === null) {
      void sounds.play("error");
      toast.error("Cash given is less than the total");
      return;
    }
    if (deliver && !online) {
      void sounds.play("error");
      toast.error("Delivery dispatch needs internet. Record a collection sale or reconnect.");
      return;
    }
    if (deliver && !dl.address.trim()) {
      void sounds.play("error");
      toast.error("Enter the delivery address");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const saved = await offline.capture({
        pharmacyId: pid,
        branchId: branch,
        kind: "sale",
        ...(matchingShift && shiftState.mine ? { shiftId: shiftState.mine.id } : {}),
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
      const queued = saved.status !== "synced";
      void sounds.play(
        saved.status === "synced"
          ? "success"
          : saved.status === "pending" || saved.status === "syncing"
            ? "pending"
            : "error",
      );
      const saleId = saved.serverId ?? saved.id;
      if (deliver && queued)
        toast.info(
          "Sale is queued. Delivery was not dispatched; details are retained with the queued sale.",
        );
      if (deliver && !queued) {
        const { data: jobId, error: dErr } = await cloudhike.rpc("create_sale_delivery", {
          _sale: saleId,
          _dropoff: dl.address,
          _recipient: dl.name,
          _phone: dl.phone,
          _note: dl.note,
        });
        if (dErr) toast.error(`Sale saved, but delivery failed: ${dErr.message}`);
        else {
          const { data: job } = await cloudhike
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
            : "Sale saved",
      );
      setReceipt({
        pending: queued,
        invoice: queued
          ? `PENDING-${saleId.slice(0, 8).toUpperCase()}`
          : await PosService.saleNumber(pid, saleId).catch(
              () => `Sale reference ${saleId.slice(0, 8).toUpperCase()}`,
            ),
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
      void sounds.play("error");
      toast.error(errorText(err));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <PosWorkstation className={checkoutOverride ? 'pos-order-checkout-active' : ''}>
      {receipt && <ReceiptModal data={receipt} onClose={() => setReceipt(null)} />}
      {drawer && (
        <PosCashDrawer
          ws={ws}
          userId={auth.user?.id ?? ""}
          branch={branch}
          showExpected={finance}
          onClose={() => setDrawer(false)}
        />
      )}
      {closing && shiftState.mine && (
        <BlindShiftCloseModal
          ws={ws}
          userId={auth.user?.id ?? ""}
          shift={shiftState.mine}
          mode="end"
          onClose={() => setClosing(false)}
          onClosed={() => {
            setClosing(false);
            void shiftState.refetch();
          }}
        />
      )}
      {rxReview && (
        <CovloDocumentReview
          ws={{ ...ws, active_branch_id: branch || null }}
          initialKind="prescription"
          onClose={() => setRxReview(false)}
        />
      )}
      {shiftPanel && (
        <Modal title="Your shift for POS" contained onClose={() => setShiftPanel(false)}>
          <div className="p-4">
            <p className="mb-3 text-xs text-slate-500">
              Your cart stays here while you open or resume your own shift for{" "}
              {open.find((b) => b.id === branch)?.name ?? "this branch"}.
            </p>
            <ShiftsTab
              ws={{ ...ws, active_branch_id: branch || null }}
              userId={auth.user?.id ?? ""}
            />
          </div>
        </Modal>
      )}
      {returns && (
        <Modal title="Return & refund" onClose={() => setReturns(false)}>
          <div className="business-dashboard !bg-white">
            <p className="bd-warning">
              Sale-level item refunds and quarantine are not yet supported by the current
              transaction service. A drawer adjustment would not reverse the sale or restore the
              correct batch.
            </p>
            <p className="bd-note">
              Review the original receipt in Sales Reports. No refund, stock movement or credit note
              is created from this screen.
            </p>
            {onNavigate && (
              <button
                className="bd-button"
                onClick={() => {
                  setReturns(false);
                  onNavigate("sales-reports");
                }}
              >
                Review recorded transactions
              </button>
            )}
          </div>
        </Modal>
      )}
      {heldOpen && (
        <Modal title="Held sales" onClose={() => setHeldOpen(false)}>
          <div className="business-dashboard !bg-white">
            <p className="bd-note">
              Device-session drafts for this user and branch. Prices and stock are refreshed when
              resumed.
            </p>
            {held.rows.length === 0 ? (
              <p className="bd-empty">No held sales.</p>
            ) : (
              held.rows.map((h) => (
                <div
                  className="bd-card p-4 flex flex-wrap items-center justify-between gap-3"
                  key={h.id}
                >
                  <div>
                    <b>{h.lines.reduce((n, l) => n + l.qty, 0)} items</b>
                    <p className="bd-note">
                      {new Date(h.at).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      ·{" "}
                      {h.lines.map((l) => byId.get(l.id)?.name ?? "Unavailable product").join(", ")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      className="bd-button"
                      onClick={() => {
                        try {
                          held.update((rows) => rows.filter((r) => r.id !== h.id));
                        } catch (e) {
                          toast.error(errorText(e));
                        }
                      }}
                    >
                      Delete
                    </button>
                    <button
                      className="bd-button bd-primary"
                      disabled={busy}
                      onClick={() => {
                        try {
                          const restored = resumeHeldLines(
                            h.lines,
                            products.map((p) => ({ ...p, stock: stockHere(p) })),
                          );
                          held.update((rows) => [
                            ...rows.filter((r) => r.id !== h.id),
                            ...(cart.length
                              ? [
                                  {
                                    id: crypto.randomUUID(),
                                    at: new Date().toISOString(),
                                    lines: cart,
                                  },
                                ]
                              : []),
                          ]);
                          setCart(restored);
                          setUsePrescriptionQueue(false);
                          setTendered("");
                          setDiscount("");
                          setReference("");
                          setHeldOpen(false);
                          toast.info(
                            "Resumed at current prices and available quantities. Review before charging.",
                          );
                        } catch (e) {
                          toast.error(errorText(e));
                        }
                      }}
                    >
                      Resume
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Modal>
      )}
      <div className="pos-reference-header pos-workstation-toolbar">
        <div className="min-w-0">
          <strong>POS</strong>
          <span className="ml-3">
            {ws.name} · {open.find((b) => b.id === branch)?.name ?? "Choose branch"}
          </span>
          <p className="mt-1 text-[10px] text-slate-300">
            {matchingShift
              ? `${auth.profile?.full_name ?? "Your shift"} · active shift`
              : "Till locked · open an active shift"}
            {!online ? " · Offline: sales will queue for sync" : ""}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            className="bd-button"
            aria-label="POS sounds"
            title={sounds.enabled ? "Mute POS sounds" : "Enable POS sounds"}
            aria-pressed={sounds.enabled}
            onClick={sounds.toggle}
          >
            {sounds.enabled ? (
              <Volume2 aria-hidden="true" size={12} />
            ) : (
              <VolumeX aria-hidden="true" size={12} />
            )}
            Sound {sounds.enabled ? "on" : "off"}
          </button>
          <button
            type="button"
            className="bd-button"
            disabled={!sounds.enabled}
            onClick={async () => {
              if (!(await sounds.test()))
                toast.error("Sound could not start. Check that this browser allows audio.");
            }}
          >
            Test sound
          </button>
          <button className="bd-button" onClick={() => setHeldOpen(true)}>
            <Pause size={12} />
            Held sales {held.rows.length}
          </button>
          {finance && (
            <button className="bd-button" onClick={() => setReturns(true)}>
              <RotateCcw size={12} />
              Returns
            </button>
          )}
          {hasPermission(ws, "shifts.view", branch || null) && (
            <button className="bd-button" onClick={() => setDrawer(true)}>
              <Wallet size={12} />
              Cash drawer
            </button>
          )}
          <button
            className="bd-button"
            disabled={
              busy || readOnly || !online || !hasPermission(ws, "shifts.view", branch, true)
            }
            onClick={() => {
              if (shiftUnknown) void shiftState.refetch();
              else if (matchingShift) setClosing(true);
              else setShiftPanel(true);
            }}
          >
            <Square size={12} />
            {matchingShift ? "Close shift" : "Open shift"}
          </button>
        </div>
      </div>
      <div className="pos-workstation-toolbar flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            ref={search}
            aria-label="Search products"
            autoFocus
            className={`${inputCls} pl-9`}
            placeholder="Search name or scan barcode"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <div className="pos-workstation-toolbar pos-categories">
        <button aria-pressed={!category} onClick={() => setCategory("")}>
          All
        </button>
        {categories.map((c) => (
          <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
        <span className="ml-auto text-[10px] text-slate-500">
          {shown.length} products · prices per selling unit
        </span>
      </div>
      {held.error && (
        <p role="alert" className="pos-workstation-toolbar text-xs text-amber-700">
          {held.error}
        </p>
      )}

      <div className="pos-workstation-body">
        <section
          ref={productBrowser}
          className="pos-product-browser"
          aria-label="Browse POS products"
          tabIndex={0}
        >
          {open.length === 0 ? (
            <Empty>Add a branch first — sales come out of a branch's stock.</Empty>
          ) : shown.length === 0 ? (
            <Empty>No in-stock products in this branch.</Empty>
          ) : (
            <VirtualProductGrid
              key={`${branch}:${category}:${filteredQuery}`}
              items={shown}
              scrollElement={productBrowser}
              renderItem={(p) => {
                const s = stockHere(p);
                return (
                  <div key={p.id} className="min-w-0">
                    <button
                      disabled={s <= 0 || readOnly}
                      onClick={() => add(p.id, 1)}
                      aria-label={`Add ${p.name}`}
                      className="pos-reference-product w-full text-left disabled:opacity-45 hover:border-blue-400 transition-colors"
                    >
                      <div className="p-3 space-y-1.5">
                        <div className="font-bold text-xs leading-tight break-words flex justify-between gap-2">
                          {p.name} {p.strength} <ProductNewBadge product={p} />
                          {p.is_prescription_required && (
                            <span className="bd-pill bd-pill-blue">Rx</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-4 min-h-8">
                          {p.generic_name || p.dosage_form || p.category || "Per selling unit"}
                        </p>
                        <div className="flex items-end justify-between gap-2 pt-2">
                          <div className="text-sm font-black text-blue-600">
                            TZS {formatNumber(p.selling_price)}
                          </div>
                          <div
                            className={`text-[11px] font-bold ${s > 0 ? "text-emerald-600" : "text-rose-600"}`}
                          >
                            <span
                              className={`bd-pill ${s <= 0 ? "bd-pill-red" : s <= p.min_stock_level ? "bd-pill-amber" : ""}`}
                            >
                              {s > 0 ? `${s} left` : "Out of stock"}
                            </span>
                          </div>
                        </div>
                        {p.nearest_expiry &&
                          shiftState.now !== null &&
                          Date.parse(p.nearest_expiry) - shiftState.now <= 90 * 86400000 && (
                            <p className="text-[10px] text-amber-700">
                              Sell first · exp {p.nearest_expiry}
                            </p>
                          )}
                      </div>
                    </button>
                  </div>
                );
              }}
            />
          )}
        </section>
        {checkoutOverride ?? <section aria-label="Current sale and checkout" className={`${cardCls} pos-checkout`}>
          <div className="pos-checkout-heading font-black text-sm flex items-center gap-2">
            <ShoppingBag className="w-4 h-4" /> Current sale
            <span className="ml-auto flex gap-2">
              <button
                className="bd-button !min-h-7 !px-2 !py-1"
                disabled={!cart.length || busy || !held.ready}
                onClick={hold}
              >
                Hold
              </button>
              <button
                className="bd-button !min-h-7 !px-2 !py-1 !text-red-700"
                disabled={busy || !cart.length}
                onClick={() => {
                  void sounds.play("remove");
                  setCart([]);
                  setDiscount("");
                  setTendered("");
                  setReference("");
                }}
              >
                Clear
              </button>
            </span>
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
            {hasRxItems && (
              <PosPrescriptionOption
                selected={usePrescriptionQueue}
                disabled={busy || readOnly}
                canAttach={hasPermission(ws, "prescriptions.create", branch, true)}
                onChange={setUsePrescriptionQueue}
                onAttach={() => setRxReview(true)}
                onQueue={
                  onPrescription
                    ? () => {
                        const items = cart.map((l) => ({
                          product_id: l.id,
                          name: byId.get(l.id)?.name ?? "",
                          quantity: l.qty,
                          instructions: "",
                        }));
                        try {
                          held.update((rows) => [
                            ...rows,
                            { id: crypto.randomUUID(), at: new Date().toISOString(), lines: cart },
                          ]);
                          onPrescription(items);
                        } catch (e) {
                          toast.error(errorText(e));
                        }
                      }
                    : undefined
                }
              />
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
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: "Exact", value: total },
                    { label: "5K", value: 5000 },
                    { label: "10K", value: 10000 },
                    { label: "20K", value: 20000 },
                  ].map((v) => (
                    <button
                      className="bd-button !px-1"
                      key={v.label}
                      onClick={() => setTendered(String(v.value))}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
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
              </div>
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
              ref={charge}
              disabled={busy || (!shiftAction && !!blocker)}
              onClick={() => {
                if (shiftAction) {
                  if (shiftUnknown) void shiftState.refetch();
                  else setShiftPanel(true);
                } else void checkout();
              }}
            >
              {busy ? "Saving…" : blocker || `Charge TZS ${formatNumber(total)} · F9`}
            </button>
          </div>
        </section>}
      </div>
    </PosWorkstation>
  );
}
