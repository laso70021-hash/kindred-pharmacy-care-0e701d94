import { continuityOperationId, isContinuityOperation } from "./continuity";
export type OfflineKind = "sale" | "receive" | "expense";
export interface OfflineOperation {
  id: string;
  userId: string;
  pharmacyId: string | null;
  branchId: string | null;
  /** Device-only attendance attribution; not a client authority for server sale writes. */
  shiftId?: string | null;
  kind: OfflineKind;
  payload: Record<string, unknown>;
  capturedAt: string;
  summary: string;
  status: "pending" | "syncing" | "review" | "synced" | "cancelled";
  attempts: number;
  error?: string;
  serverId?: string;
  backend?: "supabase" | "cloudhike";
  syncedAt?: string;
  confirmedAt?: number;
  rejectionCode?: string;
  /** Server persisted a rejection receipt after rolling back all operation writes. */
  confirmedRejected?: boolean;
}
const databaseName = `afyadawa-offline-${import.meta.env["VITE_SUPABASE_PROJECT_ID"] || "default"}-v1`;
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("cache", { keyPath: "key" });
        request.result
          .createObjectStore("outbox", { keyPath: "id" })
          .createIndex("userId", "userId");
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        database = undefined;
        reject(request.error);
      };
    });
  return database;
}
export async function readOfflineCache<T>(key: string): Promise<T | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("cache").objectStore("cache").get(key);
    request.onsuccess = () => resolve(request.result?.value as T | undefined);
    request.onerror = () => reject(request.error);
  });
}
export async function writeOfflineCache(key: string, value: unknown) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("cache", "readwrite");
    transaction.objectStore("cache").put({ key, value });
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("Device storage write was interrupted"));
  });
}
export async function removeOfflineCache(key: string) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("cache", "readwrite");
    transaction.objectStore("cache").delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

/** Remove retired financial snapshots and acknowledged sale payloads; never discard pending work. */
export async function purgeBlindFinancialCache() {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["cache", "outbox"], "readwrite");
    const caches = tx.objectStore("cache").openCursor();
    caches.onsuccess = () => {
      const c = caches.result;
      if (c) {
        if (String(c.key).startsWith("queries:") && !String(c.key).startsWith("queries:blind-v1:"))
          c.delete();
        c.continue();
      }
    };
    const outbox = tx.objectStore("outbox").openCursor();
    outbox.onsuccess = () => {
      const c = outbox.result;
      if (c) {
        const row = c.value as OfflineOperation;
        if (row.kind === "sale" && row.status === "synced")
          c.update({ ...row, payload: {}, summary: "Sale synchronized" });
        c.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function offlineOperations(userId: string): Promise<OfflineOperation[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("outbox").objectStore("outbox").index("userId").getAll(userId);
    request.onsuccess = () =>
      resolve(
        (request.result as OfflineOperation[]).sort((a, b) =>
          a.capturedAt.localeCompare(b.capturedAt),
        ),
      );
    request.onerror = () => reject(request.error);
  });
}
const announce = () => {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("afyadawa-outbox"));
};
export async function addOfflineOperation(operation: OfflineOperation) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite");
    tx.objectStore("outbox").add(operation);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(tx.error ?? new Error("Device storage could not save this transaction"));
  });
  announce();
}
export async function patchOfflineOperation(
  id: string,
  userId: string,
  changes: Partial<
    Pick<
      OfflineOperation,
      | "status"
      | "error"
      | "serverId"
      | "syncedAt"
      | "confirmedAt"
      | "attempts"
      | "rejectionCode"
      | "confirmedRejected"
      | "backend"
    >
  >,
) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite"),
      store = tx.objectStore("outbox"),
      request = store.get(id);
    request.onsuccess = () => {
      const current = request.result as OfflineOperation | undefined;
      if (!current || current.userId !== userId) {
        tx.abort();
        return;
      }
      if (current.status === "synced" && changes.status !== "synced") return;
      store.put({
        ...current,
        ...changes,
        ...(current.kind === "sale" && changes.status === "synced"
          ? { payload: {}, summary: "Sale synchronized" }
          : {}),
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(new Error("Offline transaction is not available to this account"));
  });
  announce();
}
export async function replaceRejectedOperation(
  id: string,
  userId: string,
  payload: Record<string, unknown>,
  reason: string,
) {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite"),
      store = tx.objectStore("outbox"),
      request = store.get(id);
    request.onsuccess = () => {
      const old = request.result as OfflineOperation | undefined;
      if (
        !old ||
        old.userId !== userId ||
        old.status !== "review" ||
        !old.rejectionCode ||
        !reason.trim()
      ) {
        tx.abort();
        return;
      }
      const replacement: OfflineOperation = {
        id: isContinuityOperation(old.id) ? continuityOperationId() : crypto.randomUUID(),
        userId,
        pharmacyId: old.pharmacyId,
        branchId: old.branchId,
        ...(old.shiftId ? { shiftId: old.shiftId } : {}),
        kind: old.kind,
        payload,
        capturedAt: old.capturedAt,
        summary: `Corrected ${old.kind} · ${reason.trim().slice(0, 200)}`,
        status: "pending",
        attempts: 0,
      };
      store.add(replacement);
      store.put({
        ...old,
        status: "cancelled",
        error: `Replaced by ${replacement.id}: ${reason.trim().slice(0, 500)}`,
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () =>
      reject(
        new Error(
          "Only a rejected transaction can be corrected. Retry uncertain transactions with their original identity.",
        ),
      );
  });
  announce();
}
