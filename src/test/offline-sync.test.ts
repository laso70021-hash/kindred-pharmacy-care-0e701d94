import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineOperation } from "@/lib/offline-store";
vi.mock("@/lib/cloudhike-browser-client", () => ({
  cloudhike: { auth: { getSession: vi.fn() }, rpc: vi.fn() },
}));
let store: typeof import("@/lib/offline-store");
let sync: typeof import("@/lib/offline-sync");
const operation = (overrides: Partial<OfflineOperation> = {}): OfflineOperation => ({
  id: crypto.randomUUID(),
  userId: "user-a",
  pharmacyId: "business-a",
  branchId: "hq",
  kind: "sale",
  payload: { items: [{ product_id: "product", quantity: 2, unit_price: 100 }], method: "cash" },
  summary: "Sale",
  capturedAt: new Date().toISOString(),
  status: "pending",
  attempts: 0,
  ...overrides,
});
const receipt = (item: OfflineOperation, id = crypto.randomUUID()) => ({
  id,
  kind: item.kind,
  captured_at: item.capturedAt,
  synced_at: new Date().toISOString(),
});
beforeEach(async () => {
  vi.clearAllMocks();
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
  store = await import("@/lib/offline-store");
  sync = await import("@/lib/offline-sync");
});
afterEach(() => {
  vi.unstubAllGlobals();
});
describe("durable offline outbox", () => {
  it("isolates accounts and preserves queued transactions across cache/sign-out clearing", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    await store.writeOfflineCache("queries:user-a", { products: ["private"] });
    expect(await store.offlineOperations("user-b")).toEqual([]);
    await store.removeOfflineCache("queries:user-a");
    expect(await store.offlineOperations("user-a")).toEqual([item]);
  });
  it("replays the same identity after an ambiguous lost response without a second server transaction", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    let serverWrites = 0;
    let first = true;
    const accepted = new Map<string, ReturnType<typeof crypto.randomUUID>>();
    const transport = {
      currentUser: async () => item.userId,
      send: vi.fn(async (o: OfflineOperation) => {
        if (!accepted.has(o.id)) {
          serverWrites++;
          accepted.set(o.id, crypto.randomUUID());
        }
        if (first) {
          first = false;
          throw new TypeError("Failed to fetch");
        }
        return receipt(o, accepted.get(o.id)!);
      }),
    };
    await sync.replayOfflineOperations(item.userId, transport);
    expect((await store.offlineOperations(item.userId))[0]?.status).toBe("pending");
    await sync.replayOfflineOperations(item.userId, transport);
    expect(serverWrites).toBe(1);
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
      status: "synced",
      serverId: accepted.get(item.id),
      attempts: 2,
    });
    expect(transport.send.mock.calls.map(([o]) => o.id)).toEqual([item.id, item.id]);
  });
  it("stops a queue when the authenticated account differs", async () => {
    await store.addOfflineOperation(operation());
    const send = vi.fn();
    await expect(
      sync.replayOfflineOperations("user-a", { currentUser: async () => "user-b", send }),
    ).rejects.toThrow("original account");
    expect(send).not.toHaveBeenCalled();
  });
  it("keeps rejected stock/pricing operations for review without automatically retrying", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    const send = vi.fn(async () => {
      throw { code: "P0001", message: "Price changed" };
    });
    await sync.replayOfflineOperations("user-a", { currentUser: async () => "user-a", send });
    expect((await store.offlineOperations("user-a"))[0]).toMatchObject({
      status: "review",
      rejectionCode: "P0001",
      error: "Price changed",
    });
    await sync.replayOfflineOperations("user-a", { currentUser: async () => "user-a", send });
    expect(send).toHaveBeenCalledOnce();
  });
  it("only permits explicit sale corrections under the original identity and retains the original lines", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    await expect(
      store.replaceRejectedOperation(item.id, item.userId, { items: [] }, "Review"),
    ).rejects.toThrow("Only a rejected");
    await store.patchOfflineOperation(item.id, item.userId, {
      status: "review",
      rejectionCode: "P0001",
      error: "Price or product changed. Review this offline sale before syncing.",
    });
    await store.replaceRejectedOperation(
      item.id,
      item.userId,
      { ...item.payload, discount: 10 },
      "Payment reconciled",
    );
    const rows = await store.offlineOperations(item.userId);
    expect(rows).toHaveLength(1);
    const replacement = rows[0]!;
    expect(replacement).toMatchObject({
      id: item.id,
      corrections: [{ payload: item.payload, reason: "Payment reconciled" }],
      userId: item.userId,
      pharmacyId: item.pharmacyId,
      branchId: item.branchId,
      status: "pending",
      attempts: 0,
      capturedAt: item.capturedAt,
    });
    expect(replacement.payload["discount"]).toBe(10);
  });
  it("never downgrades a confirmed operation when another tab reports an older failure", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    await store.patchOfflineOperation(item.id, item.userId, { status: "synced", serverId: "sale" });
    await store.patchOfflineOperation(item.id, item.userId, {
      status: "pending",
      error: "stale network error",
    });
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
      status: "synced",
      serverId: "sale",
    });
  });
});

it("removes retired financial snapshots and acknowledged sale payloads without dropping pending work", async () => {
  const pending = operation(),
    synced = operation({ status: "synced" });
  await store.addOfflineOperation(pending);
  await store.addOfflineOperation(synced);
  await store.writeOfflineCache("queries:user-a", { recordedSales: 999 });
  await store.writeOfflineCache("queries:blind-v1:user-a", { products: ["allowed"] });
  await store.purgeBlindFinancialCache();
  expect(await store.readOfflineCache("queries:user-a")).toBeUndefined();
  expect(await store.readOfflineCache("queries:blind-v1:user-a")).toEqual({
    products: ["allowed"],
  });
  const rows = await store.offlineOperations("user-a");
  expect(rows.find((row) => row.id === pending.id)?.payload).toEqual(pending.payload);
  expect(rows.find((row) => row.id === synced.id)?.payload).toEqual({});
});

it("confirms checkout using the native promise-based RPC adapter", async () => {
  const item = operation();
  await store.addOfflineOperation(item);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  vi.mocked(cloudhike.auth.getSession).mockResolvedValue({
    data: { session: { user: { id: item.userId } } },
    error: null,
  } as any);
  const confirmation = receipt(item);
  vi.mocked(cloudhike.rpc).mockResolvedValue({ data: confirmation, error: null } as any);
  await sync.syncOfflineOperations(item.userId);
  expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
    status: "synced",
    serverId: confirmation.id,
  });
  expect(cloudhike.rpc).toHaveBeenCalledWith(
    "sync_offline_operation",
    expect.objectContaining({
      _id: item.id,
      _pharmacy: item.pharmacyId,
      _branch: item.branchId,
      _payload: item.payload,
    }),
    { userId: item.userId, shiftId: null },
  );
});

it.each(["NATIVE_CONNECTION_FAILED", "INVALID_SESSION", "57014", "NATIVE_QUERY_FAILED"])(
  "keeps %s retryable and blocks editing the sale",
  async (code) => {
    const item = operation();
    await store.addOfflineOperation(item);
    await sync.replayOfflineOperations(item.userId, {
      currentUser: async () => item.userId,
      send: async () => {
        throw { code, message: "Unexpected response" };
      },
    });
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
      status: "pending",
      payload: item.payload,
      rejectionCode: "",
    });
    await expect(
      store.replaceRejectedOperation(item.id, item.userId, {}, "edit"),
    ).rejects.toThrow();
  },
);

it("retains every incomplete, mismatched or rejected result until a positive confirmation", async () => {
  const item = operation();
  await store.addOfflineOperation(item);
  const success = receipt(item);
  for (const invalid of [
    null,
    {},
    { ...success, id: "" },
    { ...success, kind: "receive" },
    { ...success, captured_at: "2000-01-01" },
    { ...success, synced_at: "" },
    { ...success, status: "rejected", code: "PST01", message: "Stock changed" },
  ]) {
    await sync.replayOfflineOperations(item.userId, {
      currentUser: async () => item.userId,
      send: async () => invalid,
    });
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
      status:
        invalid && "status" in invalid && invalid.status === "rejected" ? "review" : "pending",
      payload: item.payload,
    });
  }
});

it("waits for background work then retries only the requested receipt, even if clicked twice", async () => {
  const item = operation({
    shiftId: "shift-a",
    status: "review",
    rejectionCode: "P0001",
    error: "Maximum shift duration reached",
  });
  const other = operation({ status: "review", shiftId: "shift-b" });
  const cancelled = operation({ status: "cancelled" });
  for (const row of [item, other, cancelled]) await store.addOfflineOperation(row);
  await expect(store.replaceRejectedOperation(item.id, item.userId, {}, "edit")).rejects.toThrow();
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  vi.mocked(cloudhike.auth.getSession).mockResolvedValue({
    data: { session: { user: { id: item.userId } } },
    error: null,
  } as any);
  vi.mocked(cloudhike.rpc).mockResolvedValue({ data: receipt(item), error: null } as any);
  await Promise.all([
    sync.syncOfflineOperations(item.userId),
    sync.syncOfflineOperations(item.userId, [item.id, cancelled.id]),
    sync.syncOfflineOperations(item.userId, [item.id]),
  ]);
  expect(cloudhike.rpc).toHaveBeenCalledOnce();
  expect(cloudhike.rpc).toHaveBeenCalledWith(
    "sync_offline_operation",
    expect.objectContaining({
      _id: item.id,
      _captured_at: item.capturedAt,
      _payload: item.payload,
    }),
    { userId: item.userId, shiftId: item.shiftId },
  );
  const rows = await store.offlineOperations(item.userId);
  expect(rows).toContainEqual(other);
  expect(rows).toContainEqual(cancelled);
  expect(rows.find((o) => o.id === item.id)).toMatchObject({ status: "synced", payload: {} });
});
