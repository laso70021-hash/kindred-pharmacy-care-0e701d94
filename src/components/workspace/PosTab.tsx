import { VirtualProductGrid } from "./VirtualProductGrid";
import { ProductNewBadge } from "./ProductNewBadge";
import { PosWorkstation } from "./PosWorkstation";
import { PosCategories } from "./PosCategories";
import { productCategoryLabel } from "@/lib/product-categories";
import { useOffline } from "@/components/pwa/OfflineProvider";
import { saleSyncMessage } from "@/lib/offline-review";
import { useOnline } from "@/hooks/useOnline";
import { usePosSound } from "@/hooks/usePosSound";
import { hasPermission } from "@/lib/access";
import {
  lazy,
  Suspense,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Search,
  ScanBarcode,
  Percent,
  SlidersHorizontal,
  Banknote,
  Smartphone,
  CreditCard,
  CirclePause,
  ArrowLeft,
  X,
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
import { WorkspaceModuleBoundary } from "./WorkspaceModuleBoundary";
import { PosPrescriptionOption } from "./PosPrescriptionOption";
import "./business-dashboard.css";
import { PosProductCard } from "./PosProductCard";
import { PosEmptyCatalogue } from "./PosEmptyCatalogue";
import { PosProductPhoto } from "./PosProductPhoto";
import { CartQuantityInput } from "./CartQuantityInput";
import "./till.css";

const CovloDocumentReview = lazy(() =>
  import("./CovloDocumentReview").then((m) => ({ default: m.CovloDocumentReview })),
);
const ShiftsTab = lazy(() => import("./ShiftsTab").then((m) => ({ default: m.ShiftsTab })));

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
  modeControls,
}: {
  ws: Workspace;
  onNavigate?: ((tab: string) => void) | undefined;
  onPrescription?: ((items: RxItem[]) => void) | undefined;
  checkoutOverride?: ReactNode;
  modeControls?: ReactNode;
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
  const {
    products,
    branches,
    branch,
    registerBranchGuard,
    isLoading,
    error: inventoryError,
  } = useInventoryScope(ws, true);
  const open = branches.filter((b) => b.is_active);
  const [q, setQ] = useState("");
  const filteredQuery = useDeferredValue(q);
  const productBrowser = useRef<HTMLElement>(null);
  const [cartPane, setCartPane] = useState(false);
  const [inStock, setInStock] = useState(false);
  const discountInput = useRef<HTMLInputElement>(null);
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
  const shiftState = useShiftState(pid, auth.user?.id ?? "", branch || null, "status");
  const closing = Boolean(shiftState.reconcile || shiftState.changing);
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
  const activeProducts = useMemo(() => products.filter((p) => p.is_active), [products]);
  const term = filteredQuery.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!term && !category && !inStock) return activeProducts;
    return activeProducts.filter(
      (p) =>
        (!inStock || (p.stock_by_branch[branch] ?? 0) > 0) &&
        (!category || productCategoryLabel(p.category) === category) &&
        (!term ||
          [p.name, p.generic_name, p.barcode, p.sku, p.strength]
            .join(" ")
            .toLowerCase()
            .includes(term)),
    );
  }, [activeProducts, branch, inStock, category, term]);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const subtotal = cart.reduce((a, l) => a + (byId.get(l.id)?.selling_price || 0) * l.qty, 0);
  const canDiscount = !ws.access || hasPermission(ws, "sales.discount", branch, true);
  const disc = canDiscount ? Math.max(0, Math.min(Number(discount) || 0, subtotal)) : 0;
  const total = subtotal - disc;
  const change = method === "cash" && tendered ? changeDue(total, Number(tendered)) : null;
  const hasRxItems =
    ws.business_type === "pharmacy" && cart.some((l) => byId.get(l.id)?.is_prescription_required);
  const rxRequired = hasRxItems && usePrescriptionQueue;
  const matchingShift =
    shiftState.mine?.branch_id === branch && shiftState.mine.status === "active" &&
    !shiftState.window?.expired && !shiftState.changing;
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
      if (
        search.current?.closest("[hidden]") ||
        receipt ||
        heldOpen ||
        drawer ||
        closing ||
        shiftPanel ||
        returns ||
        rxReview
      )
        return;
      if (event.key === "F2") {
        event.preventDefault();
        setCartPane(false);
        requestAnimationFrame(() => search.current?.focus());
      }
      if (event.key === "F9" && !checkoutOverride && !charge.current?.closest("[hidden]")) {
        event.preventDefault();
        if (!cartPane && window.matchMedia("(max-width: 900px)").matches) {
          setCartPane(true);
          return;
        }
        charge.current?.click();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [
    receipt,
    heldOpen,
    drawer,
    closing,
    shiftPanel,
    returns,
    rxReview,
    checkoutOverride,
    cartPane,
  ]);

  const add = (id: string, d: number) => {
    if (checkoutOverride) {
      toast.info(
        "This order has fixed quantities. Return to the current sale to add retail products.",
      );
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
    if (!cart.length) {
      setUsePrescriptionQueue(false);
      setCartPane(false);
    }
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
      if (queued) {
        toast.warning(`Receipt ${saved.id.slice(0, 8)} saved on this device. Do not charge again.`, {
          description: saleSyncMessage(saved) || "Waiting for the server to confirm this sale.",
        });
      } else {
        toast.success(change ? `Sale saved. Change: TZS ${formatNumber(change)}` : "Sale saved");
      }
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
    <PosWorkstation
      className={`af-till ${checkoutOverride ? "pos-order-checkout-active" : cartPane ? "till-cart-open" : ""}`}
    >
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
      {shiftState.reconcile && (
        <BlindShiftCloseModal
          ws={ws}
          userId={auth.user?.id ?? ""}
          shift={shiftState.reconcile}
          mode="end"
          onClose={() => shiftState.setReconcileId(null)}
        />
      )}
      {rxReview && (
        <WorkspaceModuleBoundary>
          <Suspense
            fallback={
              <Modal title="Loading prescription review…" onClose={() => setRxReview(false)}>
                <p role="status">Loading…</p>
              </Modal>
            }
          >
            <CovloDocumentReview
              ws={{ ...ws, active_branch_id: branch || null }}
              initialKind="prescription"
              onClose={() => setRxReview(false)}
            />
          </Suspense>
        </WorkspaceModuleBoundary>
      )}
      {shiftPanel && (
        <Modal title="Your shift for POS" contained onClose={() => setShiftPanel(false)}>
          <div className="p-4">
            <p className="mb-3 text-xs text-slate-500">
              Your cart stays here while you open or resume your own shift for{" "}
              {open.find((b) => b.id === branch)?.name ?? "this branch"}.
            </p>
            <WorkspaceModuleBoundary>
              <Suspense fallback={<p role="status">Loading shift controls…</p>}>
                <ShiftsTab
                  ws={{ ...ws, active_branch_id: branch || null }}
                  userId={auth.user?.id ?? ""}
                />
              </Suspense>
            </WorkspaceModuleBoundary>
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
      <div
        className="pos-workstation-toolbar till-toolbar-row"
        role="group"
        aria-label="POS toolbar"
      >
        {modeControls}
        <div className="till-tools">
          <div className="till-search">
            <Search size={18} />
            <input
              ref={search}
              aria-label="Search products"
              autoFocus
              placeholder="Search by product, SKU or barcode…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            {q ? (
              <button
                aria-label="Clear search"
                onClick={() => {
                  setQ("");
                  search.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            ) : (
              <kbd>F2</kbd>
            )}
          </div>
          <div className="till-actions">
            {!checkoutOverride && (
              <button
                className="bd-button"
                disabled={!cart.length || busy || !held.ready}
                onClick={hold}
              >
                <CirclePause size={16} />
                Hold sale
              </button>
            )}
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
              <Pause size={16} />
              Held sales {held.rows.length}
            </button>
            <button
              className="bd-button"
              disabled={
                busy || readOnly || !online || !hasPermission(ws, "shifts.view", branch, true)
              }
              onClick={() => {
                if (shiftUnknown) void shiftState.refetch();
                else if (matchingShift) void shiftState.changeShift("end");
                else setShiftPanel(true);
              }}
            >
              <Square size={12} />
              {matchingShift ? "Close shift" : "Open shift"}
            </button>
          </div>
        </div>
      </div>
      {!online && (
        <p role="status" className="text-xs text-amber-800">
          Offline · Sales will queue for sync
        </p>
      )}
      {held.error && (
        <p role="alert" className="text-xs text-amber-700">
          {held.error}
        </p>
      )}
      {!checkoutOverride && (
        <div className="till-panes">
          <button aria-pressed={!cartPane} onClick={() => setCartPane(false)}>
            <ArrowLeft size={14} />
            Products
          </button>
          <button aria-pressed={cartPane} onClick={() => setCartPane(true)}>
            <ShoppingBag size={14} />
            Current sale ({cart.length}) · TZS {formatNumber(total)}
          </button>
        </div>
      )}
      <div className="pos-workstation-body">
        <div className="till-catalogue">
          <div className="till-filters">
            <PosCategories products={activeProducts} selected={category} onSelect={setCategory} />
            <button
              className="till-filter"
              aria-label="In stock only"
              title="In stock only"
              aria-pressed={inStock}
              onClick={() => setInStock(!inStock)}
            >
              <SlidersHorizontal size={16} />
            </button>
          </div>
          <section
            ref={productBrowser}
            className="pos-product-browser"
            aria-label="Browse POS products"
            tabIndex={0}
          >
            {inventoryError ? (
              <p role="alert" className="rounded-lg border bg-white p-4 text-sm text-rose-700">
                {errorText(inventoryError)}
              </p>
            ) : isLoading && !products.length ? (
              <p role="status" className="p-4 text-sm text-slate-500">
                Loading products…
              </p>
            ) : open.length === 0 ? (
              <Empty>Add a branch first — sales come out of a branch's stock.</Empty>
            ) : !shown.length && !q && !category && !inStock ? (
              <PosEmptyCatalogue
                onOpen={
                  onNavigate && hasPermission(ws, "inventory.view", branch)
                    ? () => onNavigate("inventory")
                    : undefined
                }
              />
            ) : shown.length === 0 ? (
              <Empty>
                No products match your filters.
                <button
                  className="block mx-auto mt-2 text-violet-700"
                  onClick={() => {
                    setQ("");
                    setCategory("");
                    setInStock(false);
                  }}
                >
                  Clear filters
                </button>
              </Empty>
            ) : (
              <VirtualProductGrid
                key={`${branch}:${category}:${filteredQuery}:${inStock}`}
                items={shown}
                scrollElement={productBrowser}
                compact
                renderItem={(p) => {
                  const stock = stockHere(p);
                  const expiring =
                    p.nearest_expiry &&
                    shiftState.now !== null &&
                    Date.parse(p.nearest_expiry) - shiftState.now <= 90 * 86400000;
                  return (
                    <PosProductCard
                      key={p.id}
                      product={p}
                      price={p.selling_price}
                      stock={stock}
                      lowStock={stock <= p.min_stock_level}
                      disabled={readOnly}
                      onAdd={() => add(p.id, 1)}
                      expiry={expiring ? `Sell first · exp ${p.nearest_expiry}` : ""}
                      badges={
                        <>
                          <ProductNewBadge product={p} />
                          {p.is_prescription_required && (
                            <span className="bd-pill bd-pill-blue">Rx</span>
                          )}
                        </>
                      }
                    />
                  );
                }}
              />
            )}
          </section>
          <div className="till-shortcuts">
            <button
              title="Focus product search for a barcode scanner (F2)"
              onClick={() => {
                search.current?.focus();
                search.current?.select();
              }}
            >
              <ScanBarcode size={18} />
              Scan barcode
            </button>
            {canDiscount && !checkoutOverride && (
              <button
                onClick={() => {
                  setCartPane(true);
                  requestAnimationFrame(() => discountInput.current?.focus());
                }}
              >
                <Percent size={16} />
                Discount
              </button>
            )}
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
          </div>
        </div>
        {checkoutOverride ?? (
          <section aria-label="Current sale and checkout" className={`${cardCls} pos-checkout`}>
            <div className="pos-checkout-heading font-black text-sm flex items-center gap-2">
              Current sale ({cart.length})
              <span className="ml-auto flex gap-2">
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
                <div className="till-empty">
                  <ShoppingBag size={23} />
                  <p>Tap products to add them.</p>
                </div>
              ) : (
                <ul className="till-lines">
                  {cart.map((l) => {
                    const p = byId.get(l.id);
                    if (!p) return null;
                    return (
                      <li key={l.id}>
                        <PosProductPhoto product={p} />
                        <div className="min-w-0">
                          <strong>
                            {p.name} {p.strength}
                          </strong>
                          <small>{p.dosage_form || p.sku}</small>
                          <div className="till-stepper">
                            <button aria-label="Less" onClick={() => add(l.id, -1)}>
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <CartQuantityInput
                              label={`Quantity ${p.name}`}
                              value={l.qty}
                              available={stockHere(p)}
                              disabled={readOnly || busy}
                              onChange={(qty) => add(l.id, qty - l.qty)}
                            />
                            <button aria-label="More" onClick={() => add(l.id, 1)}>
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <span className="till-line-price">
                          {formatNumber(p.selling_price * l.qty)}
                        </span>
                        <button
                          className="till-remove"
                          aria-label="Remove"
                          onClick={() => add(l.id, -l.qty)}
                        >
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
                              {
                                id: crypto.randomUUID(),
                                at: new Date().toISOString(),
                                lines: cart,
                              },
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
                    ref={discountInput}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </Field>
              )}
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
              {disc > 0 && (
                <div className="till-summary">
                  <span>Subtotal</span>
                  <span>TZS {formatNumber(subtotal)}</span>
                  <span>Discount</span>
                  <span>−{formatNumber(disc)}</span>
                </div>
              )}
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
              <div className="till-payments">
                {METHODS.map((m) => {
                  const Icon = m.v === "cash" ? Banknote : m.v === "card" ? CreditCard : Smartphone;
                  return (
                    <button key={m.v} aria-pressed={method === m.v} onClick={() => setMethod(m.v)}>
                      <Icon size={16} />
                      {m.l}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </PosWorkstation>
  );
}
