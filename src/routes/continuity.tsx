import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { PosWorkstation } from "@/components/workspace/PosWorkstation";
import { ReceiptModal, type ReceiptData } from "@/components/workspace/ReceiptModal";
import {
  continuityOperationId,
  continuityRequest,
  type ContinuityCatalogue,
  type ContinuitySaleInput,
} from "@/lib/continuity";
import { offlineOperations, patchOfflineOperation } from "@/lib/offline-store";
import { BRAND } from "@/lib/brand";

export const Route = createFileRoute("/continuity")({ ssr: false, component: ContinuityPos });
type Line = { id: string; name: string; price: number; qty: number };
type Receipt = {
  id: string;
  backend?: string;
  status?: string;
  message?: string;
  code?: string;
  total?: string;
  invoice?: string;
};

export function ContinuityPos() {
  const [data, setData] = useState<ContinuityCatalogue | null>(null),
    [branch, setBranch] = useState("");
  const [cart, setCart] = useState<Line[]>([]),
    [search, setSearch] = useState(""),
    [method, setMethod] = useState("cash"),
    [discount, setDiscount] = useState(""),
    [cash, setCash] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    [pending, setPending] = useState<ContinuitySaleInput[]>([]);
  const [printed, setPrinted] = useState<ReceiptData | null>(null),
    [reference, setReference] = useState("");
  const initialized = useRef<string | null>(null),
    loading = useRef(false),
    replaying = useRef(false);
  const pendingKey = (user: string) => `afyadawa:continuity:pending:${user}`;
  const persist = (user: string, values: ContinuitySaleInput[]) => {
    localStorage.setItem(pendingKey(user), JSON.stringify(values));
    setPending(values);
  };
  async function refresh() {
    if (loading.current) return;
    loading.current = true;
    try {
      const result = await continuityRequest<ContinuityCatalogue>("catalogue", {
        ...(branch ? { branchId: branch } : {}),
        ...(initialized.current ? { expectedUserId: initialized.current } : {}),
      });
      setData(result);
      if (!branch && result.branches[0]) setBranch(result.branches[0].id);
      if (initialized.current !== result.user.id) {
        if (initialized.current) {
          setCart([]);
          setDiscount("");
          setCash("");
          setBranch(result.branches[0]?.id ?? "");
        }
        initialized.current = result.user.id;
        const stored = JSON.parse(
          localStorage.getItem(pendingKey(result.user.id)) || "[]",
        ) as ContinuitySaleInput[];
        const device = await offlineOperations(result.user.id).catch(() => []);
        const list = [...stored];
        for (const op of device.filter(
          (o) =>
            o.kind === "sale" &&
            ["pending", "syncing"].includes(o.status) &&
            o.pharmacyId &&
            o.branchId,
        ))
          if (!list.some((v) => v.id === op.id))
            list.push({
              id: op.id,
              actorId: result.user.id,
              pharmacyId: op.pharmacyId!,
              branchId: op.branchId!,
              payload: op.payload as ContinuitySaleInput["payload"],
              capturedAt: op.capturedAt,
            });
        persist(result.user.id, list);
        const raw = localStorage.getItem(`afyadawa:continuity:draft:${result.user.id}`);
        if (raw) {
          const draft = JSON.parse(raw);
          setCart(draft.cart ?? []);
          setBranch(draft.branch ?? "");
          setMethod(draft.method ?? "cash");
          setDiscount(draft.discount ?? "");
          setReference(draft.reference ?? "");
          localStorage.removeItem(`afyadawa:continuity:draft:${result.user.id}`);
        }
      }
      setError("");
      if (result.backend === "supabase" && result.pendingRecovery > 0)
        await continuityRequest("recover");
    } catch (e) {
      const err = e as Error & { status?: number };
      setError(err.message);
      if (err.status === 401 || err.status === 403) {
        setData(null);
        setCart([]);
        window.location.assign("/auth");
      }
    } finally {
      loading.current = false;
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(timer);
  }, [branch]);
  useEffect(() => {
    if (!data || replaying.current || !pending.length) return;
    replaying.current = true;
    void (async () => {
      try {
        for (const sale of pending) {
          const result = await continuityRequest<Receipt>("sale", {
            sale,
            expectedUserId: data.user.id,
          });
          if (result.status === "rejected") {
            await patchOfflineOperation(sale.id, data.user.id, {
              status: "review",
              error: result.message ?? "Sale rejected",
              rejectionCode: result.code ?? "P0001",
              confirmedRejected: true,
            }).catch(() => {});
            setError(result.message || "A pending sale needs review. It was not confirmed.");
          } else {
            await patchOfflineOperation(sale.id, data.user.id, {
              status: "synced",
              serverId: result.id,
              syncedAt: new Date().toISOString(),
              confirmedAt: Date.now(),
            }).catch(() => {});
          }
          const latest = JSON.parse(
            localStorage.getItem(pendingKey(data.user.id)) || "[]",
          ) as ContinuitySaleInput[];
          persist(
            data.user.id,
            latest.filter((v) => v.id !== sale.id),
          );
        }
      } catch {
        /* Keep the same UUID and request for the next automatic retry. */
      } finally {
        replaying.current = false;
      }
    })();
  }, [data]);
  const selected = data?.branches.find((b) => b.id === branch);
  const shiftWorkspace = selected?.pharmacyId ?? data?.branches[0]?.pharmacyId;
  const shiftUrl = `${shiftWorkspace ? `/pharmacy?id=${encodeURIComponent(shiftWorkspace)}` : "/pharmacy"}#shifts`;
  const subtotal = cart.reduce((n, l) => n + l.price * l.qty, 0);
  const disc = selected?.canDiscount ? Math.max(0, Math.min(Number(discount) || 0, subtotal)) : 0;
  const total = subtotal - disc;
  const add = (product: NonNullable<typeof data>["products"][number]) => {
    const current = cart.find((l) => l.id === product.id);
    if ((current?.qty ?? 0) >= product.quantity) return;
    setCart((lines) =>
      current
        ? lines.map((l) => (l.id === product.id ? { ...l, qty: l.qty + 1 } : l))
        : [...lines, { id: product.id, name: product.name, price: product.price, qty: 1 }],
    );
  };
  async function charge() {
    if (!data || !selected || busy || !cart.length) return;
    if (method === "cash" && cash && Number(cash) < total) {
      setError("Cash given is less than the total.");
      return;
    }
    const sale: ContinuitySaleInput = {
      id: continuityOperationId(),
      actorId: data.user.id,
      pharmacyId: selected.pharmacyId,
      branchId: branch,
      capturedAt: new Date().toISOString(),
      payload: {
        items: cart.map((l) => ({
          product_id: l.id,
          name: l.name,
          quantity: l.qty,
          unit_price: l.price,
        })),
        method: method as ContinuitySaleInput["payload"]["method"],
        discount: disc,
        reference,
      },
    };
    setBusy(true);
    setError("");
    setReceipt(null);
    // Storage must succeed before any network charge is attempted.
    let recorded = false;
    try {
      const previous = JSON.parse(
        localStorage.getItem(pendingKey(data.user.id)) || "[]",
      ) as ContinuitySaleInput[];
      persist(data.user.id, [...previous, sale]);
      recorded = true;
      const result = await continuityRequest<Receipt>("sale", {
        sale,
        expectedUserId: data.user.id,
      });
      persist(
        data.user.id,
        (
          JSON.parse(
            localStorage.getItem(pendingKey(data.user.id)) || "[]",
          ) as ContinuitySaleInput[]
        ).filter((s) => s.id !== sale.id),
      );
      if (result.status === "rejected") {
        setError(result.message || "Sale rejected. No payment or stock was saved.");
        return;
      }
      setReceipt(result);
      setPrinted({
        invoice:
          result.invoice ?? `${result.backend === "cloudhike" ? "CONT" : "INV"}-${result.id}`,
        business: selected.business,
        branch: selected.name,
        cashier: data.user.email,
        date: new Date(sale.capturedAt),
        items: cart.map((l) => ({ name: l.name, qty: l.qty, price: l.price })),
        subtotal,
        discount: disc,
        total: Number(result.total ?? total),
        method,
        reference,
        tendered: cash ? Number(cash) : undefined,
        change: method === "cash" && cash ? Math.max(0, Number(cash) - total) : null,
      });
      setCart([]);
      setDiscount("");
      setCash("");
      setReference("");
      void refresh();
    } catch (e) {
      if (!recorded) {
        setError(
          "Device storage could not save this request. Nothing was charged. Keep the cart and retry after freeing storage.",
        );
        return;
      }
      setError(
        `${(e as Error).message} This request is retained and will retry automatically. Do not charge these items again.`,
      );
      setCart([]);
    } finally {
      setBusy(false);
    }
  }
  async function signOut() {
    await continuityRequest("logout").catch(() => {});
    window.location.assign("/auth");
  }
  return (
    <main className="p-3 bg-slate-50 min-h-screen text-slate-900">
      {printed && <ReceiptModal data={printed} onClose={() => setPrinted(null)} />}
      <header className="flex flex-wrap items-center gap-3 mb-3">
        <img src={BRAND.logoUrl} alt="Afyadawa" className="h-9 w-auto" />
        <h1 className="font-bold">Cashier POS</h1>
        {data?.isAdministrator === true && (
          <span
            className={`text-sm rounded-full px-3 py-1 ${data?.backend === "cloudhike" ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}`}
          >
            {data?.backend === "cloudhike"
              ? "Outage mode · reserved stock only"
              : "Connected · Supabase"}
          </span>
        )}
        {data?.backend === "supabase" && (
          <a href={shiftUrl} className="rounded-lg border px-3 py-2 text-sm">
            My shift
          </a>
        )}
        <span className="ml-auto text-sm">{data?.user.email}</span>
        <button className="rounded-lg border px-3 py-2" onClick={() => void signOut()}>
          Sign out
        </button>
      </header>
      {error && (
        <p role="alert" className="p-3 mb-2 rounded-lg bg-amber-50 text-amber-900">
          {error}{" "}
          <a href="/pharmacy" className="font-semibold underline">
            Open dashboard
          </a>
        </p>
      )}
      {pending.length > 0 && (
        <p role="status" className="p-3 mb-2 bg-blue-50 text-blue-800">
          {pending.length} sale confirmation(s) pending. Retrying the original requests
          automatically; you can start a different sale.
        </p>
      )}
      {receipt && (
        <div role="status" className="p-3 mb-2 bg-emerald-50 text-emerald-900 print:block">
          Sale confirmed · {receipt.backend === "cloudhike" ? "CONT" : "INV"}-{receipt.id} ·{" "}
          {data?.isAdministrator === true
            ? receipt.backend === "cloudhike"
              ? "Saved on CloudHike; reconciliation is automatic."
              : "Saved on Supabase."
            : "Payment and stock recorded successfully."}
        </div>
      )}
      <PosWorkstation>
        <div className="pos-workstation-toolbar flex gap-2">
          <input
            className="border rounded-xl p-3 flex-1 min-w-0"
            placeholder="Search products"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Branch"
            className="border rounded-xl p-2 max-w-[50%]"
            value={branch}
            onChange={(e) => {
              if (cart.length && !window.confirm("Clear this cart and change branch?")) return;
              setCart([]);
              setBranch(e.target.value);
            }}
          >
            {data?.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.business} · {b.name}
              </option>
            ))}
          </select>
        </div>
        <div className="pos-workstation-body">
          <section className="pos-product-browser" aria-label="Browse products">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 p-1">
              {data?.products
                .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
                .map((p) => (
                  <button
                    key={p.id}
                    disabled={busy || p.quantity < 1}
                    onClick={() => add(p)}
                    className="rounded-2xl border bg-white overflow-hidden text-center disabled:opacity-50"
                  >
                    <div className="bg-slate-100 p-3">
                      <img
                        src="/images/pos-medicine-fallback.png"
                        alt=""
                        className="h-24 mx-auto object-contain opacity-35"
                      />
                    </div>
                    <div className="p-3">
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-blue-600 font-bold">TZS {p.price.toLocaleString()}</div>
                      <div className="text-xs">
                        {p.quantity > 0 ? `${p.quantity} available` : "Out of stock"}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
            {data && !data.branches.length && (
              <p className="p-5">
                {data.backend === "supabase"
                  ? "No checkout branch is available for your account. Open your workspace to check your branch access and start your shift."
                  : "Checkout is temporarily unavailable for this account. Reconnect to prepare your assigned shift, or ask your manager for help."}
                {data.backend === "supabase" && (
                  <a href={shiftUrl} className="ml-2 underline font-semibold">
                    Open workspace
                  </a>
                )}
              </p>
            )}
          </section>
          <aside className="pos-checkout bg-white border rounded-2xl flex flex-col min-h-0">
            <h2 className="p-4 font-bold border-b">Current sale</h2>
            <div className="pos-checkout-scroll p-4 space-y-3">
              {cart.map((l) => (
                <div key={l.id} className="flex items-center gap-2">
                  <span className="flex-1 text-sm">{l.name}</span>
                  <input
                    aria-label={`Quantity for ${l.name}`}
                    type="number"
                    min="1"
                    value={l.qty}
                    onChange={(e) =>
                      setCart((c) =>
                        c.map((x) =>
                          x.id === l.id
                            ? { ...x, qty: Math.max(1, Math.floor(Number(e.target.value) || 1)) }
                            : x,
                        ),
                      )
                    }
                    className="w-16 border rounded-lg p-2"
                  />
                  <button
                    aria-label={`Remove ${l.name}`}
                    onClick={() => setCart((c) => c.filter((x) => x.id !== l.id))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <label className="block text-sm">
                Payment method
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full border rounded-xl p-3"
                >
                  {["cash", "mpesa", "tigopesa", "airtel", "card", "bank"].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              {method !== "cash" && (
                <label className="block text-sm">
                  Payment reference
                  <input
                    className="w-full border rounded-xl p-3"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
              )}
              {selected?.canDiscount && (
                <label className="block text-sm">
                  Discount (TZS)
                  <input
                    type="number"
                    min="0"
                    className="w-full border rounded-xl p-3"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </label>
              )}
              {method === "cash" && (
                <label className="block text-sm">
                  Cash given
                  <input
                    type="number"
                    min="0"
                    className="w-full border rounded-xl p-3"
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                  />
                </label>
              )}
            </div>
            <footer className="p-4 border-t mt-auto">
              <div className="flex justify-between mb-3 font-bold text-xl">
                <span>Total</span>
                <span>TZS {total.toLocaleString()}</span>
              </div>
              <button
                disabled={busy || !cart.length || !selected}
                className="rounded-xl bg-blue-600 text-white p-3 w-full font-bold disabled:opacity-50"
                onClick={() => void charge()}
              >
                {busy ? "Confirming…" : `Charge TZS ${total.toLocaleString()}`}
              </button>
            </footer>
          </aside>
        </div>
      </PosWorkstation>
    </main>
  );
}
