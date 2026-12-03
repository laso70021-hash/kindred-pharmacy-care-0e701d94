import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OfflineOperation } from "@/lib/offline-store";
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn() }, rpc: vi.fn() },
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
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("indexedDB", new IDBFactory());
  store = await import("@/lib/offline-store");
  sync = await import("@/lib/offline-sync");
});
afterEach(() => {
  vi.unstubAllGlobals();
});
describe("durable offline outbox", () => {
  it("keeps an API cache outage pending and retries the original transaction after recovery", async () => {
    const item=operation(); await store.addOfflineOperation(item);
    const send=vi.fn().mockRejectedValueOnce({code:'PGRST002',message:'Could not query the database for the schema cache. Retrying.'})
      .mockResolvedValueOnce({id:'confirmed-after-recovery',synced_at:new Date().toISOString()});
    const transport={currentUser:async()=>item.userId,send};
    await sync.replayOfflineOperations(item.userId,transport);
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({id:item.id,status:'pending',confirmedRejected:false});
    await sync.replayOfflineOperations(item.userId,transport);
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({id:item.id,status:'synced',serverId:'confirmed-after-recovery'});
    expect(send.mock.calls.map(([value])=>value.id)).toEqual([item.id,item.id]);
  });
  it("does not treat permission, token or business-rule denials as backend outages", () => {
    for(const code of ['PGRST000','PGRST001','PGRST002','PGRST003','08006','53300','57P01'])
      expect(sync.isNetworkFailure({code,message:'Unavailable'})).toBe(true);
    for(const code of ['42501','PGRST301','P0001','PST01'])
      expect(sync.isNetworkFailure({code,message:'Denied'})).toBe(false);
  });
  it("opts into the versioned rejection API rather than changing the deployed client's contract", async () => {
    const item=operation();await store.addOfflineOperation(item);
    const {supabase}=await import('@/integrations/supabase/client');
    vi.mocked(supabase.auth.getSession).mockResolvedValue({data:{session:{user:{id:item.userId}}},error:null} as never);
    vi.mocked(supabase.rpc).mockReset();
    vi.mocked(supabase.rpc).mockReturnValue({abortSignal:async()=>({data:{status:'rejected',code:'PST01',message:'Only 0 left'},error:null})} as never);
    await sync.syncOfflineOperations(item.userId);
    expect(supabase.rpc).toHaveBeenCalledWith('sync_offline_operation_v2',expect.objectContaining({_id:item.id}));
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({status:'review',confirmedRejected:true});
  });
  it("retains the authoritative rejection receipt without marking it as a sale", async () => {
    const item=operation();await store.addOfflineOperation(item);
    await sync.replayOfflineOperations(item.userId,{currentUser:async()=>item.userId,send:async()=>{throw Object.assign(new Error('Only 0 left'),{code:'PST01',confirmedRejected:true});}});
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({status:'review',confirmedRejected:true,rejectionCode:'PST01'});
    expect((await store.offlineOperations(item.userId))[0]?.serverId).toBeUndefined();
  });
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
    const accepted = new Map<string, string>();
    const transport = {
      currentUser: async () => item.userId,
      send: vi.fn(async (o: OfflineOperation) => {
        if (!accepted.has(o.id)) {
          serverWrites++;
          accepted.set(o.id, "confirmed-sale");
        }
        if (first) {
          first = false;
          throw new TypeError("Failed to fetch");
        }
        return { id: accepted.get(o.id)!, synced_at: new Date().toISOString() };
      }),
    };
    await sync.replayOfflineOperations(item.userId, transport);
    expect((await store.offlineOperations(item.userId))[0]?.status).toBe("pending");
    await sync.replayOfflineOperations(item.userId, transport);
    expect(serverWrites).toBe(1);
    expect((await store.offlineOperations(item.userId))[0]).toMatchObject({
      status: "synced",
      serverId: "confirmed-sale",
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
  it("cannot replace an uncertain transaction, but atomically replaces a rejected one with a new identity", async () => {
    const item = operation();
    await store.addOfflineOperation(item);
    await expect(
      store.replaceRejectedOperation(item.id, item.userId, { items: [] }, "Review"),
    ).rejects.toThrow("Only a rejected");
    await store.patchOfflineOperation(item.id, item.userId, {
      status: "review",
      rejectionCode: "P0001",
    });
    await store.replaceRejectedOperation(
      item.id,
      item.userId,
      { ...item.payload, discount: 10 },
      "Payment reconciled",
    );
    const rows = await store.offlineOperations(item.userId);
    expect(rows.find((o) => o.id === item.id)?.status).toBe("cancelled");
    const replacement = rows.find((o) => o.id !== item.id)!;
    expect(replacement).toMatchObject({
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
 const pending=operation(),synced=operation({status:'synced'});
 await store.addOfflineOperation(pending);await store.addOfflineOperation(synced);
 await store.writeOfflineCache('queries:user-a',{recordedSales:999});
 await store.writeOfflineCache('queries:blind-v1:user-a',{products:['allowed']});
 await store.purgeBlindFinancialCache();
 expect(await store.readOfflineCache('queries:user-a')).toBeUndefined();
 expect(await store.readOfflineCache('queries:blind-v1:user-a')).toEqual({products:['allowed']});
 const rows=await store.offlineOperations('user-a');
 expect(rows.find(row=>row.id===pending.id)?.payload).toEqual(pending.payload);
 expect(rows.find(row=>row.id===synced.id)?.payload).toEqual({});
});
