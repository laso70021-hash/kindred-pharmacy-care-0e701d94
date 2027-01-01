import { OfflineCorrectionDialog } from "./OfflineCorrectionDialog";
import { canCorrectOperation, saleSyncMessage } from "@/lib/offline-review";
import type { OfflineOperation } from "@/lib/offline-store";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useOnline } from "@/hooks/useOnline";
import { useOffline } from "./OfflineProvider";
import { loadOfflineRegistrar } from "@/lib/offline-registration";
import { cacheWorkspaceShell } from "@/lib/offline-shell";
import { claimAutomaticUpdate, watchForUpdates } from "@/lib/app-update";

/** Connection monitoring and data replay run in OfflineProvider without a global status banner. */
export function PwaStatus() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const publicPage = ["/", "/auth", "/reset-password"].includes(pathname);
  const [correcting, setCorrecting] = useState<OfflineOperation | null>(null);
  const [visibleCount, setVisibleCount] = useState(100);
  const online = useOnline();
  const { operations, retry, correct, error } = useOffline();
  const [open, setOpen] = useState(false);
  const [update, setUpdate] = useState<(() => void) | null>(null);
  // Any input means a sale or form may be in progress; never reload on its own after that.
  const touched = useRef(false);
  useEffect(() => {
    const touch = () => {
      touched.current = true;
    };
    window.addEventListener("pointerdown", touch, true);
    window.addEventListener("keydown", touch, true);
    return () => {
      window.removeEventListener("pointerdown", touch, true);
      window.removeEventListener("keydown", touch, true);
    };
  }, []);
  useEffect(() => {
    setOpen(false);
    setCorrecting(null);
  }, [pathname]);
  useEffect(() => {
    let stopped = false,
      registered = false,
      inFlight = false,
      stopWatching: (() => void) | undefined;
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
            if (registration && !stopped) {
              stopWatching?.();
              stopWatching = watchForUpdates(registration);
            }
            if (registered) void cacheWorkspaceShell(window.location.href).catch(() => {});
          },
          onRegisterError: () => {
            registered = false;
          },
          onNeedRefresh: () => {
            if (!stopped) {
              setUpdate(() => () => {
                void apply(true);
              });
            }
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
      stopWatching?.();
      window.removeEventListener("afyadawa:app-update", showTransactions);
      window.removeEventListener("online", register);
    };
  }, []);
  useEffect(() => {
    if (user?.id && navigator.onLine && typeof caches !== "undefined")
      void cacheWorkspaceShell(window.location.href).catch(() => {});
  }, [pathname, user?.id]);
  const pending = operations.filter((o) => !["synced", "cancelled"].includes(o.status));
  const blocked = pending.length > 0;
  useEffect(() => {
    if (!update || blocked || !online) return;
    // Let saved device transactions load first; a later change re-runs this check.
    const timer = window.setTimeout(() => {
      if (!touched.current && claimAutomaticUpdate()) update();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [update, blocked, online]);
  if (!user || publicPage) return null;
  return (
    <>
      {update && !open && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span>
            {blocked
              ? "A new version is ready. It can be installed after saved transactions sync."
              : "A new version is ready. Finish your current work, then update."}
          </span>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 font-semibold disabled:opacity-50"
            disabled={blocked}
            onClick={update}
          >
            Update now
          </button>
        </div>
      )}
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
                    {o.serverId ? `Confirmed ${o.serverId}` : `Device receipt ${o.id.slice(0, 8)}`}
                  </div>
                  {o.error && <p className="text-rose-700">{o.kind === "sale" ? saleSyncMessage(o) : o.error}</p>}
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
                  {canCorrectOperation(o) && (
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
  );
}
