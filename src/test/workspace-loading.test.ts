import { beforeEach, expect, it, vi } from "vitest";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { QueryClient } from "@tanstack/react-query";
import { cachedWorkspace } from "@/lib/offline-prepare";

const db = vi.hoisted(() => ({
  rpc: vi.fn(),
  memberships: vi.fn(),
  snapshot: vi.fn(),
  hostFilter: vi.fn(),
  rows: Array.from({ length: 20 }, (_, index) => ({
    id: `shop-${index}`,
    owner_id: "owner",
    business_subdomain: `shop${index}`,
    status: "active",
    business_type: index % 2 ? "supplier" : "pharmacy",
  })),
}));
vi.mock("@/lib/cloudhike-browser-client", () => ({
  readActiveWorkspace: db.snapshot,
  cloudhike: {
    rpc: db.rpc,
    from: (table: string) => ({
      select: () => ({
        order: async () => ({ data: table === "pharmacies" ? db.rows : [], error: null }),
        eq: table === "pharmacies" ? db.hostFilter : db.memberships,
      }),
    }),
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
  db.memberships.mockResolvedValue({
    data: [{ pharmacy_id: "shop-1", role: "cashier", branch_ids: ["main"] }],
    error: null,
  });
  db.rpc.mockReset().mockImplementation(async (name: string) => ({
    data: name === "business_access_snapshot" ? { revision: "r1" } : { active: true },
    error: null,
  }));
});
it("reopens the last active workspace offline without crossing accounts, hosts or requested IDs", async () => {
  const client = new QueryClient();
  const key = ["workspaces", "staff", false] as const;
  const active = await WorkspaceService.openWorkspace("staff", false, "shop-1", null);
  client.setQueryData([...key, "active", "shop-1", null], active);
  expect(cachedWorkspace(client, key, undefined, null)).toEqual(active);
  expect(cachedWorkspace(client, key, "shop-2", null)).toBeUndefined();
  expect(cachedWorkspace(client, key, undefined, "shop2")).toBeUndefined();
  expect(cachedWorkspace(client, ["workspaces", "other", false], undefined, null)).toBeUndefined();
  expect(cachedWorkspace(client, ["workspaces", "staff", true], undefined, null)).toBeUndefined();
  client.clear();
});
it("loads only the selected business's access and plan while retaining the owner's switcher", async () => {
  const { ws, choices } = await WorkspaceService.openWorkspace("owner", false, "shop-7", null);
  expect(choices).toHaveLength(20);
  expect(ws).toMatchObject({
    id: "shop-7",
    access: { revision: "r1" },
    enterprise: { active: true },
  });
  expect(db.rpc.mock.calls).toEqual([
    ["business_access_snapshot", { _pharmacy: "shop-7" }],
    ["enterprise_configuration", { _business: "shop-7" }],
  ]);
});
it("only reads the directory to choose the destination at sign-in", async () => {
  expect(await WorkspaceService.workspaceDirectory("owner", false)).toHaveLength(20);
  expect(db.rpc).not.toHaveBeenCalled();
});
it("does not fetch details for another host or an unassigned business", async () => {
  expect(
    (await WorkspaceService.openWorkspace("owner", false, "shop-1", "shop2")).ws,
  ).toBeUndefined();
  expect(db.hostFilter).toHaveBeenCalledWith("business_subdomain", "shop2");
  expect((await WorkspaceService.openWorkspace("staff", false, "shop-2", null)).ws).toBeUndefined();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("opens a direct link from one session-scoped read without extra requests", async () => {
  const id = "c7c5d01b-e7ef-4c01-bfb6-26d33b178cd6";
  db.snapshot.mockResolvedValue({
    data: {
      uid: "admin",
      admin: true,
      businesses: [{ ...db.rows[1], id }],
      memberships: [],
      access: { revision: "v1" },
      enterprise: { active: true },
    },
    error: null,
  });
  const { ws } = await WorkspaceService.openWorkspace("admin", true, id, null);
  expect(ws).toMatchObject({
    id,
    role: "admin",
    access: { revision: "v1" },
    enterprise: { active: true },
  });
  expect(db.snapshot).toHaveBeenCalledWith(id, null);
  expect(db.rpc).not.toHaveBeenCalled();
  expect(db.memberships).not.toHaveBeenCalled();
  await expect(WorkspaceService.openWorkspace("another", true, id, null)).rejects.toThrow(
    "session changed",
  );
  expect((await WorkspaceService.openWorkspace("admin", true, id, "other")).ws).toBeUndefined();
});
it("retains branch restrictions in the combined workspace response and requires an access snapshot", async () => {
  const id = "c7c5d01b-e7ef-4c01-bfb6-26d33b178cd6";
  const data = {
    uid: "staff",
    admin: false,
    businesses: [{ ...db.rows[1], id }],
    memberships: [{ pharmacy_id: id, role: "cashier", branch_ids: ["main"] }],
    access: { revision: "scope" },
    enterprise: null,
  };
  db.snapshot
    .mockResolvedValueOnce({ data })
    .mockResolvedValueOnce({ data: { ...data, access: null } });
  expect((await WorkspaceService.openWorkspace("staff", false, id, null)).ws).toMatchObject({
    id,
    role: "cashier",
    assigned_branch_ids: ["main"],
  });
  await expect(WorkspaceService.openWorkspace("staff", false, id, null)).rejects.toThrow(
    "access could not be verified",
  );
});
it("does not interpret a failed membership lookup as having no assigned business", async () => {
  db.memberships.mockResolvedValueOnce({
    data: null,
    error: { code: "NATIVE_CONNECTION_FAILED", message: "signal timed out" },
  });
  await expect(
    WorkspaceService.openWorkspace("staff", false, "shop-1", null),
  ).rejects.toMatchObject({
    code: "NATIVE_CONNECTION_FAILED",
  });
  expect(db.rpc).not.toHaveBeenCalled();
});
it("retains assigned branch restrictions and isolates admin workspace choices", async () => {
  const staff = await WorkspaceService.openWorkspace("staff", false, undefined, null);
  expect(staff.ws).toMatchObject({ id: "shop-1", role: "cashier", assigned_branch_ids: ["main"] });
  const admin = await WorkspaceService.openWorkspace("admin", true, "shop-3", null);
  expect(admin.choices.map((w) => w.id)).toEqual(["shop-3"]);
});
it("refuses to open if the selected access snapshot fails", async () => {
  db.rpc.mockResolvedValueOnce({ data: null, error: { message: "Access denied" } });
  await expect(WorkspaceService.openWorkspace("owner", false, "shop-3", null)).rejects.toThrow(
    "Access denied",
  );
});
