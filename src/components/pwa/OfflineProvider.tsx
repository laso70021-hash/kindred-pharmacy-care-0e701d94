import { persistableQuery } from "@/lib/offline-prepare";
import { useLocation } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { dehydrate, hydrate, useQueryClient, type DehydratedState } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useOnline } from "@/hooks/useOnline";
import {
  addOfflineOperation,
  purgeBlindFinancialCache,
  offlineOperations,
  replaceRejectedOperation,
  readOfflineCache,
  writeOfflineCache,
  type OfflineOperation,
} from "@/lib/offline-store";
import { syncOfflineOperations } from "@/lib/offline-sync";
import { BRAND } from "@/lib/brand";

type Capture = Pick<OfflineOperation, "pharmacyId" | "branchId" | "kind" | "payload" | "summary" | 'shiftId'>;
interface OfflineContextValue {
  operations: OfflineOperation[];
  capture: (input: Capture) => Promise<OfflineOperation>;
  sync: (retryIds?: readonly string[]) => Promise<void>;
  retry: (id: string) => Promise<void>;
  correct: (id: string, payload: Record<string, unknown>, reason: string) => Promise<void>;
  error: string;
}
const OfflineContext = createContext<OfflineContextValue>({
  operations: [],
  capture: async () => {
    throw new Error("Sign in and prepare this device before recording transactions.");
  },
  sync: async () => {},
  retry: async () => {},
  correct: async () => {},
  error: "",
});
export const useOffline = () => useContext(OfflineContext);
export function AppSplash() {
  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-white"
      role="status"
    >
      <img src={BRAND.logoUrl} alt="Afyadawa" className="w-64 max-w-[75vw] h-auto" />
      <p className="text-sm text-slate-500">Opening your workspace…</p>
    </div>
  );
}
export function OfflineProvider({ children }: { children: ReactNode }) {
  const { user, isLoading, isSuperAdmin, authError, retryAuth } = useAuth(),
    qc = useQueryClient(),
    online = useOnline();
  const { pathname } = useLocation();
  const [restored, setRestored] = useState<string | null>(null),
    [operations, setOperations] = useState<OfflineOperation[]>([]),
    [error, setError] = useState("");
  const uid = user?.id ?? "";
  const reload = useCallback(async () => {
    if (uid) setOperations(await offlineOperations(uid));
  }, [uid]);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe = () => {};
    if (isLoading) return;
    if (!uid) {
      setOperations([]);
      setRestored(null);
      return;
    }
    setRestored(null);
    void (async () => {
      try {
        // Online pages authorize and load through their own queries. Device storage
        // must never hold those pages behind an IndexedDB open/upgrade or network read.
        const saved = navigator.onLine ? undefined : await readOfflineCache<{ savedAt: number; state: DehydratedState }>(`queries:blind-v1:${uid}`);
        if (!active) return;
        if (saved && Date.now() - saved.savedAt < 30 * 86400000) hydrate(qc, saved.state);
        if (navigator.onLine) setRestored(uid);
        await purgeBlindFinancialCache();
        const pending = await offlineOperations(uid);
        if (!active) return;
        setOperations(pending);
        unsubscribe = qc.getQueryCache().subscribe((event) => {
          if (
            event.type !== "updated" ||
            event.query.state.status !== "success" ||
            !persistableQuery(event.query.queryKey)
          )
            return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            void writeOfflineCache(`queries:blind-v1:${uid}`, {
              savedAt: Date.now(),
              state: dehydrate(qc, {
                shouldDehydrateQuery: (q) =>
                  q.state.status === "success" && persistableQuery(q.queryKey),
              }),
            }).catch(() => {
              if (active)
                setError(
                  "Device storage is full or unavailable. Offline preparation could not be updated.",
                );
            });
          }, 500);
        });
      } catch {
        if (active)
          setError(
            "Device storage is unavailable. Keep an internet connection until storage is enabled.",
          );
      } finally {
        if (active) setRestored(uid);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, qc, isSuperAdmin, isLoading]);
  useEffect(() => {
    const refresh = () => {
      void reload().catch(() => {});
    };
    window.addEventListener("afyadawa-outbox", refresh);
    return () => window.removeEventListener("afyadawa-outbox", refresh);
  }, [reload]);
  const sync = useCallback(async (retryIds?: readonly string[]) => {
    if (!uid || !navigator.onLine) return;
    try {
      if (retryIds) await syncOfflineOperations(uid, retryIds);
      else await syncOfflineOperations(uid);
      setError("");
      await reload();
      void qc.invalidateQueries({ predicate: (q) => persistableQuery(q.queryKey) });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Reconnect and sign into the original account to sync.",
      );
    }
  }, [uid, qc, reload]);
  useEffect(() => {
    if (!uid || restored !== uid || !online) return;
    const run = () => {
      void offlineOperations(uid).then((list) => {
        if (list.some((o) => o.status === "pending" || o.status === "syncing")) void sync();
      }).catch(() => {});
    };
    run();
    const timer = setInterval(run, 15000);
    window.addEventListener("online", run);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", run);
    };
  }, [uid, restored, online, sync]);
  const capture = useCallback(
    async (input: Capture) => {
      if (!uid || restored !== uid)
        throw new Error("Prepare this device online before recording offline transactions.");
      const operation: OfflineOperation = {
        ...input,
        id: crypto.randomUUID(),
        userId: uid,
        capturedAt: new Date().toISOString(),
        status: "pending",
        attempts: 0,
      };
      await addOfflineOperation(operation);
      await reload();
      if (navigator.onLine) await sync([operation.id]);
      return (await offlineOperations(uid)).find((o) => o.id === operation.id) ?? operation;
    },
    [uid, restored, reload, sync],
  );
  const retry = useCallback(
    async (id: string) => {
      await sync([id]);
    },
    [sync],
  );
  const correct = useCallback(
    async (id: string, payload: Record<string, unknown>, reason: string) => {
      await replaceRejectedOperation(id, uid, payload, reason);
      await reload();
      await sync();
    },
    [uid, reload, sync],
  );
  const blocked = !!authError || isLoading || (!!uid && restored !== uid);
  const publicPage = ["/", "/guide", "/auth", "/reset-password"].includes(pathname);
  const [slowStartup, setSlowStartup] = useState(false);
  useEffect(() => {
    setSlowStartup(false);
    if (!blocked || publicPage) return;
    const timer = setTimeout(() => setSlowStartup(true), 12000);
    return () => clearTimeout(timer);
  }, [blocked, publicPage, uid]);
  return (
    <OfflineContext.Provider value={{ operations, capture, sync, retry, correct, error }}>
      {blocked && !publicPage ? (
        authError || slowStartup ? (
          <div
            role={isLoading && !authError ? 'status' : 'alert'}
            className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center"
          >
            <img src={BRAND.logoUrl} alt="Afyadawa" className="w-64 max-w-[75vw]" />
            <h1 className="font-bold text-lg">{authError ? 'We couldn’t verify your sign-in' : isLoading ? 'Verifying your sign-in…' : 'We couldn’t finish opening this workspace'}</h1>
            <p>
              {authError || error || (isLoading ? 'Account verification is taking longer than usual. Your saved transactions remain on this device.' : 'Device preparation could not finish. Saved transactions stay on this device.')}
            </p>
            <div className="flex gap-4">
              <button
                className="rounded-lg bg-blue-600 px-4 py-2 text-white"
                onClick={() => authError ? void retryAuth() : window.location.reload()}
              >
                Try again
              </button>
              <a className="px-4 py-2 text-blue-700 underline" href="/auth">
                Sign in
              </a>
              <a className="px-4 py-2 text-blue-700 underline" href="/">
                Homepage
              </a>
            </div>
          </div>
        ) : (
          <AppSplash />
        )
      ) : (
        children
      )}
    </OfflineContext.Provider>
  );
}
