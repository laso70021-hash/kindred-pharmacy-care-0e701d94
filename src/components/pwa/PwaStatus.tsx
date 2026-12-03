import { ensureAutoShiftPush, syncShiftPushAccount } from "@/lib/shift-push-browser";
import { ShiftPushService } from "@/lib/pharmacy-service";
import { AppInstallPrompt } from "./AppInstallPrompt";
import { OfflineCorrectionDialog } from "./OfflineCorrectionDialog";
import type { OfflineOperation } from "@/lib/offline-store";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useOnline } from "@/hooks/useOnline";
import { useOffline } from "./OfflineProvider";
import { loadOfflineRegistrar } from "@/lib/offline-registration";

/** Connection monitoring and data replay run in OfflineProvider without a global status banner. */
export function PwaStatus() {
  const { user } = useAuth();
  useEffect(() => {
    const userId = user?.id ?? null;
    void syncShiftPushAccount(userId);
    if (userId) void ensureAutoShiftPush(userId, ShiftPushService);
  }, [user?.id]);
  const { pathname } = useLocation();
  const publicPage = ["/", "/auth", "/reset-password"].includes(pathname);
  const [correcting, setCorrecting] = useState<OfflineOperation | null>(null);
  const [visibleCount, setVisibleCount] = useState(100);
  const online = useOnline();
  const { operations, retry, correct, error } = useOffline();
  const [open, setOpen] = useState(false);
  const [update, setUpdate] = useState<(() => void) | null>(null);
  useEffect(() => {
    setOpen(false);
    setCorrecting(null);
  }, [pathname]);
  useEffect(() => {
    let stopped = false,
      registered = false,
      inFlight = false;
    const showTransactions = () => setOpen(true);
    const register = async () => {
      if (import.meta.env.DEV) return;
      if (stopped || registered || inFlight || !navigator.onLine || !("serviceWorker" in navigator))
        return;
      inFlight = true;
      try {
        const { registerSW } = await loadOfflineRegistrar();
        if (stopped) return;
        const apply = registerSW({
          immediate: true,
          onRegisteredSW: (_url, registration) => {
            registered = Boolean(registration);
          },
          onRegisterError: () => {
            registered = false;
          },
          onNeedRefresh: () => {
            if (!stopped)
              setUpdate(() => () => {
                void apply(true);
              });
          },
        });
      } catch {
        /* App preparation retries quietly on the next connection event. */
      } finally {
        inFlight = false;
      }
    };
    window.addEventListener("afyadawa:app-update", showTransactions);
    window.addEventListener("online", register);
    void register();
    return () => {
      stopped = true;
      window.removeEventListener("afyadawa:app-update", showTransactions);
      window.removeEventListener("online", register);
    };
  }, []);
  const pending = operations.filter((o) => !["synced", "cancelled"].includes(o.status));
  return (
    <>
      <AppInstallPrompt enabled={Boolean(user) && !publicPage} />
      {user && !publicPage && (
        <>
          {correcting && (
            <OfflineCorrectionDialog
              operation={correcting}
              onClose={() => setCorrecting(null)}
              onSave={(payload, reason) => correct(correcting.id, payload, reason)}
            />
          )}
          {open && (
            <section
              className="relative z-40 border-b border-slate-200 bg-white p-4 text-sm space-y-3"
              aria-label="Device transactions"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-bold">Device transactions</h2>
                <button className="underline" onClick={() => setOpen(false)}>
                  Close
                </button>
              </div>
              <p>Transactions synchronize automatically when a connection is available.</p>
              {error && (
                <p role="alert" className="text-rose-700">
                  {error}
                </p>
              )}
              {update && (
                <button className="underline" disabled={pending.length > 0} onClick={update}>
                  Update app{pending.length ? " after sync" : ""}
                </button>
              )}
              <ul className="max-h-80 overflow-auto divide-y divide-slate-100">
                {[
                  ...pending.slice().reverse(),
                  ...operations
                    .filter((o) => o.status === "synced")
                    .slice(-20)
                    .reverse(),
                ]
                  .slice(0, visibleCount)
                  .map((o) => (
                    <li key={o.id} className="py-3 space-y-1">
                      <div className="font-semibold">
                        {o.summary} · {o.status === "review" ? "Needs review" : o.status}
                      </div>
                      <div className="text-xs text-slate-500">
                        Recorded {new Date(o.capturedAt).toLocaleString()} ·{" "}
                        {o.serverId
                          ? `Confirmed ${o.serverId}`
                          : `Device receipt ${o.id.slice(0, 8)}`}
                      </div>
                      {o.error && <p className="text-rose-700">{o.error}</p>}
                      {o.status === "review" && (
                        <details>
                          <summary className="cursor-pointer">Review transaction</summary>
                          <p>
                            Compare this captured transaction with current stock, prices and account
                            permissions. Correct the underlying issue online, then retry this same
                            transaction to prevent duplicates.
                          </p>
                          <p className="text-xs break-words">
                            {o.kind === "sale"
                              ? "Sale lines: " +
                                (Array.isArray(o.payload["items"])
                                  ? o.payload["items"]
                                      .map((item: unknown) => {
                                        const i =
                                          item && typeof item === "object"
                                            ? (item as Record<string, unknown>)
                                            : {};
                                        return `${i["name"] || i["product_id"] || "Product"}: ${i["quantity"] ?? ""} × TZS ${i["unit_price"] ?? ""}`;
                                      })
                                      .join("; ")
                                  : "")
                              : o.kind === "receive"
                                ? `SKU ${o.payload["product_sku"]} · batch ${o.payload["batch_number"]} · quantity ${o.payload["quantity"]} · branch ${o.payload["branch_code"]}`
                                : `${o.payload["category"]} · TZS ${o.payload["amount"]} · ${o.payload["description"] || ""}`}
                          </p>
                        </details>
                      )}
                      {o.status === "review" && o.rejectionCode && (
                        <button
                          className="font-semibold text-blue-700 mr-3"
                          onClick={() => setCorrecting(o)}
                        >
                          Correct rejected transaction
                        </button>
                      )}
                      {o.status === "review" && (
                        <button
                          disabled={!online}
                          className="font-semibold text-blue-700 disabled:opacity-50"
                          onClick={() => void retry(o.id)}
                        >
                          Retry after review
                        </button>
                      )}
                    </li>
                  ))}
              </ul>
              {pending.length + 20 > visibleCount && (
                <button className="underline" onClick={() => setVisibleCount((n) => n + 100)}>
                  Show more transactions
                </button>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}
