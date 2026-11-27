import { OfflineCorrectionDialog } from "./OfflineCorrectionDialog";
import type { OfflineOperation } from "@/lib/offline-store";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { Workspace } from "@/lib/pharmacy-types";
import { useEffect, useState } from "react";
import { useOnline } from "@/hooks/useOnline";
import { useOffline } from "./OfflineProvider";
type InstallEvent = Event & { prompt: () => Promise<void> };
export function PwaStatus() {
  const qc = useQueryClient(),
    { user } = useAuth();
  const [correcting, setCorrecting] = useState<OfflineOperation | null>(null),
    [visibleCount, setVisibleCount] = useState(100);
  const [preparing, setPreparing] = useState(false),
    [prepared, setPrepared] = useState("");
  const online = useOnline(),
    { operations, sync, retry, correct, error } = useOffline();
  const [open, setOpen] = useState(false),
    [install, setInstall] = useState<InstallEvent | null>(null),
    [ready, setReady] = useState(false),
    [update, setUpdate] = useState<(() => void) | null>(null);
  const [registrationError, setRegistrationError] = useState('');
  useEffect(() => {
    const showUpdates = () => setOpen(true);
    window.addEventListener('afyadawa:app-update', showUpdates);
    const handler = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    if (!('serviceWorker' in navigator)) setRegistrationError('Offline app is not supported in this browser. Open Afyadawa in Chrome, Edge or Safari to prepare it.');
    else void import("virtual:pwa-register")
      .then(({ registerSW }) => {
        const apply = registerSW({
          immediate: true,
          onOfflineReady: () => setReady(true),
          onRegisteredSW: (_url, registration) => { if (registration?.active) setReady(true); },
          onRegisterError: () => setRegistrationError('Offline app preparation failed. Reconnect and reload to retry.'),
          onNeedRefresh: () =>
            setUpdate(() => () => {
              void apply(true);
            }),
        });
      })
      .catch(() => setRegistrationError('Offline app preparation failed. Reconnect and reload to retry.'));
    return () => {
      window.removeEventListener('afyadawa:app-update', showUpdates);
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, []);
  const pending = operations.filter((o) => !["synced", "cancelled"].includes(o.status));
  return (
    <>
      {correcting && (
        <OfflineCorrectionDialog
          operation={correcting}
          onClose={() => setCorrecting(null)}
          onSave={(payload, reason) => correct(correcting.id, payload, reason)}
        />
      )}
      <div
        className={`sticky top-0 z-40 flex flex-wrap justify-center items-center gap-3 px-3 py-2 text-xs ${online ? "bg-slate-100 text-slate-700" : "bg-amber-100 text-amber-950"}`}
      >
        <span>
          {online
            ? ready
              ? "Offline app ready"
              : registrationError ? 'Online · offline app unavailable' : "Online · preparing offline app…"
            : "Offline · using saved device data"}
        </span>
        <button className="font-bold underline" onClick={() => setOpen((v) => !v)}>
          Sync & offline ({pending.length} pending)
        </button>
        {install && (
          <button
            className="font-bold underline"
            onClick={() => {
              void install.prompt();
              setInstall(null);
            }}
          >
            Install AfyaDawa
          </button>
        )}
        {update && (
          <button className="font-bold underline" disabled={pending.length > 0} onClick={update}>
            Update app{pending.length ? " after sync" : ""}
          </button>
        )}
      </div>
      {open && (
        <section className="relative z-40 border-b border-slate-200 bg-white p-4 text-sm space-y-3">
          {registrationError && <p role="alert" className="text-amber-800">{registrationError}</p>}
          <p>
            Open your workspace, each required branch, inventory and receiving form online before
            travelling offline. Sales, stock receipts and expenses are saved on this device until
            confirmed by the database. Keep this browser’s data and return to the same account to
            sync.
          </p>
          <p>
            Offline receipts are provisional. Stock, prices, access and subscription are checked
            again during sync; conflicts require review. Online-only actions include AI, transfers,
            dispensing approvals and account administration.
          </p>
          <p className="text-xs text-slate-500">
            On iPhone/iPad, use Share → Add to Home Screen. First-time sign-in and device
            preparation need internet.
          </p>
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
          {user && (
            <button
              disabled={!online || preparing}
              className="rounded-lg border px-3 py-2 disabled:opacity-50"
              onClick={async () => {
                setPreparing(true);
                try {
                  const list = qc
                    .getQueriesData<Workspace[]>({ queryKey: ["workspaces", user.id] })
                    .flatMap(([, rows]) => rows ?? []);
                  const id = new URLSearchParams(window.location.search).get("id");
                  const ws = id
                    ? list.find((w) => w.id === id)
                    : (list.find((w) => w.role !== "admin") ?? list[0]);
                  if (!ws)
                    throw new Error("Open the pharmacy workspace you want to prepare first.");
                  const { prepareOfflineWorkspace } = await import("@/lib/offline-prepare");
                  setPrepared(await prepareOfflineWorkspace(qc, user.id, ws));
                } catch (error) {
                  setPrepared(error instanceof Error ? error.message : "Device preparation failed");
                } finally {
                  setPreparing(false);
                }
              }}
            >
              {preparing ? "Saving workspace…" : "Prepare this workspace for offline"}
            </button>
          )}
          {prepared && <p role="status">{prepared}</p>}
          <button
            disabled={!online}
            className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
            onClick={() => void sync()}
          >
            Sync now
          </button>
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
                                  .map(
                                    (i: any) =>
                                      `${i.name || i.product_id}: ${i.quantity} × TZS ${i.unit_price}`,
                                  )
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
  );
}
