import { cloudhike } from "@/lib/cloudhike-browser-client";
import { offlineOperations, patchOfflineOperation, type OfflineOperation } from "./offline-store";
const running = new Map<string, Promise<void>>();
async function waitForConfirmation<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve(request),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('Connection timed out. Transaction confirmation is pending.')),25000);
    })]);
  } finally { clearTimeout(timer); }
}
export const isNetworkFailure = (error: unknown) =>
  error instanceof TypeError ||
  /failed to fetch|network|load failed|fetch failed|connection/i.test(
    error instanceof Error ? error.message : String((error as { message?: string })?.message ?? ""),
  );
export interface SyncTransport {
  currentUser: () => Promise<string | null>;
  send: (operation: OfflineOperation) => Promise<{ id: string; synced_at: string }>;
}
export async function replayOfflineOperations(userId: string, transport: SyncTransport) {
  if ((await transport.currentUser()) !== userId)
    throw new Error("Sign back into the original account to sync this device.");
  const operations = await offlineOperations(userId);
  for (const operation of operations) {
    if (!["pending", "syncing"].includes(operation.status)) continue;
    if ((await transport.currentUser()) !== userId) break;
    await patchOfflineOperation(operation.id, userId, {
      status: "syncing",
      attempts: operation.attempts + 1,
    });
    try {
      const result = await transport.send(operation);
      await patchOfflineOperation(operation.id, userId, {
        status: "synced",
        serverId: result.id,
        syncedAt: result.synced_at,
        confirmedAt: Date.now(),
        error: "",
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : String((error as { message?: string })?.message ?? "Sync failed");
      const code = String((error as { code?: string })?.code ?? "");
      const network = isNetworkFailure(error) || !code;
      await patchOfflineOperation(operation.id, userId, {
        status: network ? "pending" : "review",
        rejectionCode: network ? "" : code,
        error: network
          ? "Connection lost. Confirmation is pending; the same transaction will be retried safely."
          : message,
      });
      if (network) break;
    }
  }
}
export function syncOfflineOperations(userId: string) {
  if (running.has(userId)) return running.get(userId)!;
  const job = replayOfflineOperations(userId, {
    currentUser: async () => {
      const { data, error } = await cloudhike.auth.getSession();
      if (error) throw error;
      return data.session?.user.id ?? null;
    },
    send: async (operation) => {
      const { data, error } = await waitForConfirmation<{data:unknown;error:unknown}>((cloudhike.rpc as any)("sync_offline_operation", {
        _id: operation.id,
        _pharmacy: operation.pharmacyId,
        _branch: operation.branchId,
        _kind: operation.kind,
        _payload: operation.payload,
        _captured_at: operation.capturedAt,
      }));
      if (error) throw error;
      return data as { id: string; synced_at: string };
    },
  }).finally(() => running.delete(userId));
  running.set(userId, job);
  return job;
}
