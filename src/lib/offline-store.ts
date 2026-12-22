import { canCorrectOperation } from "./offline-review";
export type OfflineKind = "sale" | "receive" | "expense";
export interface OfflineOperation {
  id: string;
  userId: string;
  pharmacyId: string | null;
  branchId: string | null;
  /** Only a consistency check. The server still assigns the shift. */
  shiftId?: string | null;
  kind: OfflineKind;
  payload: Record<string, unknown>;
  capturedAt: string;
  summary: string;
  status: "pending" | "syncing" | "review" | "synced" | "cancelled";
  attempts: number;
  error?: string;
  serverId?: string;
  syncedAt?: string;
  confirmedAt?: number;
  rejectionCode?: string;
  corrections?: { payload: Record<string, unknown>; reason: string }[];
}
// Keep the deployed device database name: a provider cleanup must never orphan
// pending receipts, sales or expenses already saved on this device.
const databaseName = "afyadawa-offline-default-v1";
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        settled = true;
        database = undefined;
        reject(new Error('Device storage did not open. Close other tabs using this app and retry.'));
      }, 5000);
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("cache", { keyPath: "key" });
        request.result
          .createObjectStore("outbox", { keyPath: "id" })
          .createIndex("userId", "userId");
      };
      request.onsuccess = () => {
        if (settled) { request.result.close(); return; }
        settled = true;
        clearTimeout(timer);
        request.result.onversionchange = () => { request.result.close(); database = undefined; };
        resolve(request.result);
      };
      request.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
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
          c.update({ ...row, payload: {}, corrections: undefined, summary: "Sale synchronized" });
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
      "status" | "error" | "serverId" | "syncedAt" | "confirmedAt" | "attempts" | "rejectionCode"
    >
  >,
  expected?: Pick<OfflineOperation, "attempts" | "status">,
) {
  const db = await openDatabase();
  let updated = false;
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
      if (current.status === "synced" || current.status === "cancelled") return;
      if (expected && (expected.status !== current.status || expected.attempts !== current.attempts)) return;
      updated = true;
      store.put({
        ...current,
        ...changes,
        ...(current.kind === "sale" && changes.status === "synced"
          ? { payload: {}, corrections: undefined, summary: "Sale synchronized" }
          : {}),
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(new Error("Offline transaction is not available to this account"));
  });
  if (updated) announce();
  return updated;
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
        !canCorrectOperation(old) ||
        !reason.trim()
      ) {
        tx.abort();
        return;
      }
      if (old.kind === "sale") {
        // Reuse the server idempotency key even after an explicit correction.
        // A concurrent commit of the original must cause a mismatch, never a second charge.
        store.put({
          ...old, payload, status: "pending", error: "", rejectionCode: "",
          summary: "Corrected sale",
          corrections: [...(old.corrections ?? []), { payload: old.payload, reason: reason.trim().slice(0, 500) }],
        });
        return;
      }
      const replacement: OfflineOperation = {
        id: crypto.randomUUID(),
        userId,
        pharmacyId: old.pharmacyId,
        branchId: old.branchId,
        ...(old.shiftId ? {shiftId:old.shiftId} : {}),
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
