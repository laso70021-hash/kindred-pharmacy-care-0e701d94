import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type postgres from "postgres";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), sign: vi.fn(), lookup: vi.fn() }));
vi.mock("@/lib/cloudhike-query.server", () => ({ executeCloudQuery: mocks.rpc }));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl: mocks.sign }));
import { nativeStorage } from "@/lib/cloudhike-storage.server";
const root = "00000000-0000-4000-8000-000000000001";
const paths = [`${root}/one.png`, `${root}/two.png`];
const database = ((strings: TemplateStringsArray | string[]) => {
  if (!("raw" in strings)) return strings;
  mocks.lookup();
  return Promise.resolve(paths.map((path) => ({ path, object_key: "native/" + path })));
}) as unknown as postgres.Sql;
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CLOUDHIKE_AUTH_DEVELOPMENT", "0");
  for (const [key, value] of Object.entries({
    ENDPOINT: "https://storage.example",
    REGION: "auto",
    ACCESS_KEY_ID: "test",
    SECRET_ACCESS_KEY: "test",
    BUCKET: "private",
  }))
    vi.stubEnv("CLOUDHIKE_S3_" + key, value);
  mocks.rpc.mockImplementation(async (_db, _actor, input) => ({
    data: input.name === "has_any_business_permission",
    error: null,
  }));
  mocks.sign.mockImplementation(
    async (_s3, command) => "https://storage.example/" + command.input.Key,
  );
});
afterEach(() => vi.unstubAllEnvs());
it("authorizes every path while sharing business checks and one file lookup", async () => {
  const result = await nativeStorage(database, {
    id: root,
    email: "test@example.invalid",
    version: "1",
    method: "password",
  })
    .from("product-images")
    .createSignedUrls(paths, 600);
  expect(result.data).toHaveLength(2);
  expect(result.data.every((r) => r.signedUrl)).toBe(true);
  expect(mocks.lookup).toHaveBeenCalledTimes(1);
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  expect(mocks.sign).toHaveBeenCalledTimes(2);
});
it("rechecks revoked permissions on the next batch and never signs denied files", async () => {
  const store = nativeStorage(database, {
    id: root,
    email: "test@example.invalid",
    version: "1",
    method: "password",
  }).from("product-images");
  await store.createSignedUrls(paths, 600);
  mocks.sign.mockClear();
  mocks.lookup.mockClear();
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  const result = await store.createSignedUrls(paths, 600);
  expect(result.data.every((r) => !r.signedUrl && r.error)).toBe(true);
  expect(mocks.sign).not.toHaveBeenCalled();
  expect(mocks.lookup).not.toHaveBeenCalled();
});
it("rejects traversal paths before reading links or signing URLs", async () => {
  const result = await nativeStorage(database, {
    id: root,
    email: "test@example.invalid",
    version: "1",
    method: "password",
  })
    .from("product-images")
    .createSignedUrls([`${root}/../secret.png`], 600);
  expect(result.data[0]?.signedUrl).toBeNull();
  expect(mocks.lookup).not.toHaveBeenCalled();
  expect(mocks.sign).not.toHaveBeenCalled();
});

it("does not reuse business permission across tenants in the same request", async () => {
  const other = "00000000-0000-4000-8000-000000000002";
  mocks.rpc.mockImplementation(async (_db, _actor, input) => ({
    data: input.name === "has_any_business_permission" && input.args._pharmacy === root,
    error: null,
  }));
  const result = await nativeStorage(database, {
    id: root,
    email: "test@example.invalid",
    version: "1",
    method: "password",
  })
    .from("product-images")
    .createSignedUrls([paths[0]!, `${other}/private.png`], 600);
  expect(result.data[0]?.signedUrl).toBeTruthy();
  expect(result.data[1]?.signedUrl).toBeNull();
  expect(mocks.sign).toHaveBeenCalledTimes(1);
});
