import { beforeEach, expect, it, vi } from "vitest";
import type { CloudHikeClient } from "@/lib/cloudhike-client.types";
const state = vi.hoisted(() => ({
  send: vi.fn(),
  rpc: vi.fn(),
  finish: vi.fn(),
  links: [] as { bucket: string; path: string; object_key: string }[],
  completed: false,
  identity: vi.fn(),
}));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = state.send;
    destroy = vi.fn();
  },
  DeleteObjectCommand: class {
    input: unknown;
    constructor(input: unknown) {
      this.input = input;
    }
  },
}));
vi.mock("@/lib/cloudhike-server-client.server", () => ({ nativeRequestIdentity: state.identity }));
import { cleanupDemoFiles } from "@/lib/demo-cleanup.server";
const client = { rpc: state.rpc } as unknown as CloudHikeClient;
beforeEach(() => {
  vi.clearAllMocks();
  state.completed = false;
  state.links = [
    { bucket: "product-images", path: "demo/image.png", object_key: "captured-demo-key" },
  ];
  state.send.mockResolvedValue({});
  state.rpc.mockResolvedValue({
    data: [
      {
        id: "file",
        bucket: "product-images",
        path: "demo/image.png",
        object_key: "captured-demo-key",
      },
    ],
    error: null,
  });
  const tx = async (strings: TemplateStringsArray) => {
    const sql = strings.join("?");
    if (sql.includes("finish_demo_cleanup_file")) {
      state.finish();
      state.completed = true;
      return [];
    }
    if (sql.includes("file_links")) return state.links;
    return [{ completed_at: state.completed ? "done" : null, object_key: "captured-demo-key" }];
  };
  state.identity.mockResolvedValue({
    runtime: { db: { begin: (callback: (query: typeof tx) => Promise<void>) => callback(tx) } },
  });
  for (const key of ["ENDPOINT", "REGION", "BUCKET", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY"])
    vi.stubEnv("CLOUDHIKE_DEV_S3_" + key, "fixture");
  vi.stubEnv("CLOUDHIKE_AUTH_DEVELOPMENT", "1");
});
it("removes only the server manifest object key and acknowledges successful cleanup", async () => {
  expect(await cleanupDemoFiles(client, "job")).toEqual({ pending_files: 0 });
  expect(state.rpc).toHaveBeenCalledWith("admin_demo_cleanup_files", { _job: "job" });
  expect(state.send.mock.calls[0]?.[0].input).toEqual({
    Bucket: "fixture",
    Key: "captured-demo-key",
  });
  expect(state.finish).toHaveBeenCalledTimes(1);
});
it("keeps a failed object deletion pending for retry without falsely completing its manifest", async () => {
  state.send.mockRejectedValueOnce(new Error("Storage unavailable"));
  expect(await cleanupDemoFiles(client, "job")).toEqual(
    expect.objectContaining({ pending_files: 1 }),
  );
  expect(state.finish).not.toHaveBeenCalled();
  expect(await cleanupDemoFiles(client, "job")).toEqual({ pending_files: 0 });
  expect(state.finish).toHaveBeenCalledTimes(1);
});
it("refuses a remapped or shared private object before deleting it", async () => {
  state.links.push({
    bucket: "product-images",
    path: "real/image.png",
    object_key: "captured-demo-key",
  });
  expect(await cleanupDemoFiles(client, "job")).toEqual(
    expect.objectContaining({ pending_files: 1 }),
  );
  expect(state.send).not.toHaveBeenCalled();
  expect(state.finish).not.toHaveBeenCalled();
});
it("does not initialize storage or touch the database for an empty completed manifest", async () => {
  state.rpc.mockResolvedValue({ data: [], error: null });
  expect(await cleanupDemoFiles(client, "job")).toEqual({ pending_files: 0 });
  expect(state.identity).not.toHaveBeenCalled();
  expect(state.send).not.toHaveBeenCalled();
});
