import { supabase } from "@/integrations/supabase/client";
import { offlineOperations, patchOfflineOperation, type OfflineOperation } from "./offline-store";
import { continuityRequest, isContinuityOperation } from "./continuity";
import { authRequest } from "./auth-request";
import { readOfflineIdentity } from "./offline-auth";
import { withTimeoutSignal } from "./fetch-with-timeout";
const running = new Map<string, Promise<void>>();
export const isNetworkFailure = (error: unknown) =>
  error instanceof TypeError ||
  // API cache/pool failures and PostgreSQL disconnects are outages, not rejected sales.
  /^(?:PGRST00[0-3]|08[0-9A-Z]{3}|53300|57P0[123])$/.test(
    String((error as { code?: string } | null)?.code ?? ""),
  ) ||
  /failed to fetch|network|load failed|fetch failed|connection/i.test(
    error instanceof Error ? error.message : String((error as { message?: string })?.message ?? ""),
  );
export interface SyncTransport {
  currentUser: () => Promise<string | null>;
  send: (
    operation: OfflineOperation,
  ) => Promise<{ id: string; synced_at: string; backend?: "supabase" | "cloudhike" }>;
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
        confirmedRejected: false,
        ...(result.backend ? { backend: result.backend } : {}),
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
        confirmedRejected:
          !network && (error as { confirmedRejected?: boolean })?.confirmedRejected === true,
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
      try {
        const { data, error } = await authRequest(supabase.auth.getSession(), 5000);
        if (error) throw error;
        return data.session?.user.id ?? null;
      } catch {
        // Device identity only selects its outbox. The server independently
        // verifies its HTTP-only session and requires this same actor ID.
        return (await readOfflineIdentity().catch(() => null))?.user.id ?? null;
      }
    },
    send: async (operation) => {
      if (operation.kind === "sale" && isContinuityOperation(operation.id)) {
        const session = await authRequest(supabase.auth.getSession(), 4000).catch(() => null);
        const result = await continuityRequest<{
          id: string;
          synced_at: string;
          backend?: "supabase" | "cloudhike";
          status?: string;
          message?: string;
          code?: string;
        }>(
          "sale",
          {
            expectedUserId: operation.userId,
            sale: {
              id: operation.id,
              actorId: operation.userId,
              pharmacyId: operation.pharmacyId,
              branchId: operation.branchId,
              payload: operation.payload,
              capturedAt: operation.capturedAt,
            },
          },
          session?.data.session?.access_token,
        );
        if (result.status === "rejected")
          throw Object.assign(new Error(result.message ?? "Sale rejected"), {
            code: result.code ?? "P0001",
            confirmedRejected: true,
          });
        return result;
      }
      return withTimeoutSignal(25000, async (signal) => {
        const { data, error } = await (supabase.rpc as any)("sync_offline_operation_v2", {
          _id: operation.id,
          _pharmacy: operation.pharmacyId,
          _branch: operation.branchId,
          _kind: operation.kind,
          _payload: operation.payload,
          _captured_at: operation.capturedAt,
        }).abortSignal(signal);
        if (error) throw error;
        if (data?.status === "rejected")
          throw Object.assign(new Error(String(data.message ?? "Sale rejected")), {
            code: String(data.code ?? "P0001"),
            confirmedRejected: true,
          });
        return data as { id: string; synced_at: string };
      });
    },
  }).finally(() => running.delete(userId));
  running.set(userId, job);
  return job;
}
