import { cloudhike } from "@/lib/cloudhike-browser-client";
import { offlineOperations, patchOfflineOperation, type OfflineOperation } from "./offline-store";
const running = new Map<string, Promise<void>>();
async function waitForConfirmation<T>(request: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(request),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Connection timed out. Transaction confirmation is pending.")),
          25000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export const isNetworkFailure = (error: unknown) =>
  error instanceof TypeError ||
  /failed to fetch|network|load failed|fetch failed|connection/i.test(
    error instanceof Error ? error.message : String((error as { message?: string })?.message ?? ""),
  );
export interface SyncTransport {
  currentUser: () => Promise<string | null>;
  send: (operation: OfflineOperation) => Promise<unknown>;
}
function confirmation(value: unknown, operation: OfflineOperation) {
  const receipt = value as Record<string, unknown> | null;
  if (receipt?.["status"] === "rejected") throw receipt;
  const id = receipt?.["id"],
    syncedAt = receipt?.["synced_at"],
    captured = receipt?.["captured_at"];
  if (
    receipt?.["status"] != null ||
    receipt?.["error"] != null ||
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ||
    typeof syncedAt !== "string" ||
    !Number.isFinite(Date.parse(syncedAt)) ||
    receipt?.["kind"] !== operation.kind ||
    typeof captured !== "string" ||
    Date.parse(captured) !== Date.parse(operation.capturedAt)
  )
    throw new Error("Missing or mismatched transaction confirmation");
  return { serverId: id, syncedAt };
}

export async function replayOfflineOperations(
  userId: string,
  transport: SyncTransport,
  retryIds?: readonly string[],
) {
  if ((await transport.currentUser()) !== userId)
    throw new Error("Sign back into the original account to sync this device.");
  const operations = await offlineOperations(userId);
  for (const operation of operations) {
    if (retryIds && !retryIds.includes(operation.id)) continue;
    if (!(
      operation.status === "pending" ||
      operation.status === "syncing" ||
      (retryIds && operation.status === "review")
    ))
      continue;
    if ((await transport.currentUser()) !== userId) break;
    const attempt = { status: "syncing" as const, attempts: operation.attempts + 1 };
    if (!(await patchOfflineOperation(operation.id, userId, attempt, operation))) continue;
    let confirmed;
    try {
      confirmed = confirmation(await transport.send(operation), operation);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : String((error as { message?: string })?.message ?? "Sync failed");
      const code = String((error as { code?: string })?.code ?? "");
      const auth =
        /SESSION|CSRF|NOT_AUTHENTICATED/.test(code) || /sign[- ]?in|session expired/i.test(message);
      const rejected =
        !auth && ["PST01", "P0001", "42501", "23505", "23503", "23514", "22P02"].includes(code);
      await patchOfflineOperation(
        operation.id,
        userId,
        {
          status: rejected ? "review" : "pending",
          rejectionCode: rejected ? code : "",
          error: rejected
            ? message
            : auth
              ? "Sign back into the original account on this device to sync."
              : "The server did not confirm this transaction. It is saved on this device for retry.",
        },
        attempt,
      );
      if (!rejected) break;
      continue;
    }
    await patchOfflineOperation(
      operation.id,
      userId,
      {
        status: "synced",
        ...confirmed,
        confirmedAt: Date.now(),
        error: "",
        rejectionCode: "",
      },
      attempt,
    );
  }
}
export function syncOfflineOperations(userId: string, retryIds?: readonly string[]) {
  const previous = running.get(userId);
  if (previous && !retryIds) return previous;
  // Manual retries read the queue again after any background pass finishes.
  const job = (previous ?? Promise.resolve())
    .catch(() => {})
    .then(() =>
      replayOfflineOperations(
        userId,
        {
          currentUser: async () => {
            const { data, error } = await cloudhike.auth.getSession();
            if (error) throw error;
            return data.session?.user.id ?? null;
          },
          send: async (operation) => {
            const { data, error } = await waitForConfirmation(
              cloudhike.rpc(
                "sync_offline_operation",
                {
                  _id: operation.id,
                  _pharmacy: operation.pharmacyId,
                  _branch: operation.branchId,
                  _kind: operation.kind,
                  _payload: operation.payload,
                  _captured_at: operation.capturedAt,
                },
                { userId, shiftId: operation.shiftId ?? null },
              ),
            );
            if (error) throw error;
            return data;
          },
        },
        retryIds,
      ),
    )
    .finally(() => {
      if (running.get(userId) === job) running.delete(userId);
    });
  running.set(userId, job);
  return job;
}
