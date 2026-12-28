import { beforeAll, expect, it, vi } from "vitest";
import { hash } from "bcryptjs";
import { createPrimaryPasswordVerifier } from "@/lib/primary-password.server";
import {
  identityVersion,
  openIdentity,
  sealIdentity,
  type ContinuityIdentity,
} from "@/lib/continuity-identity.server";
const project = "jegvtxmdxdpedqfptwiv",
  key = "a".repeat(64),
  password = "local-unit-test-password";
let identity: ContinuityIdentity;
beforeAll(async () => {
  identity = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "owner@example.test",
    passwordHash: await hash(password, 10),
    confirmed: true,
    bannedUntil: null,
    deleted: false,
    anonymous: false,
    sso: false,
    mfa: false,
    passwordRequired: false,
    updatedAt: null,
  };
});
function fixture(overrides: Partial<ContinuityIdentity> = {}) {
  const current = { ...identity, ...overrides };
  const store = {
    isActive: vi.fn().mockResolvedValue(true),
    consumeAttempt: vi.fn().mockResolvedValue(true),
    load: vi
      .fn()
      .mockResolvedValue({
        userId: current.id,
        envelope: sealIdentity(current, project, key, "primary"),
        version: identityVersion(current),
      }),
  };
  return { store, verify: createPrimaryPasswordVerifier({ project, identityKey: key, store }) };
}
it("preserves a bcrypt password and the exact original app user ID", async () => {
  const f = fixture();
  expect((await f.verify(" Owner@example.test ", password)).appUserId).toBe(identity.id);
});
it("cannot authenticate before the authoritative migration gate is active", async () => {
  const f = fixture();
  f.store.isActive.mockResolvedValue(false);
  await expect(f.verify(identity.email, password)).rejects.toMatchObject({
    code: "MIGRATION_NOT_ACTIVATED",
  });
  expect(f.store.load).not.toHaveBeenCalled();
});
it.each([
  { mfa: true },
  { deleted: true },
  { sso: true },
  { anonymous: true },
  { passwordRequired: true },
  { bannedUntil: "2999-01-01T00:00:00Z" },
])("preserves account restrictions (%j)", async (change) => {
  await expect(fixture(change).verify(identity.email, password)).rejects.toMatchObject({
    status: 401,
  });
});
it("asks a correctly authenticated new account to verify its email", async () => {
  await expect(fixture({ confirmed: false }).verify(identity.email, password)).rejects.toMatchObject({
    status: 403,
    code: "AUTH_EMAIL_NOT_CONFIRMED",
  });
});
it("does not reveal verification state when an unverified account uses the wrong password", async () => {
  await expect(fixture({ confirmed: false }).verify(identity.email, "wrong-password")).rejects.toMatchObject({
    status: 401,
    code: "AUTH_REJECTED",
  });
});
it("rejects incorrect passwords and unknown accounts uniformly", async () => {
  const f = fixture();
  await expect(f.verify(identity.email, "wrong-password")).rejects.toMatchObject({
    status: 401,
    code: "AUTH_REJECTED",
  });
  f.store.load.mockResolvedValue(null);
  await expect(f.verify(identity.email, password)).rejects.toMatchObject({
    status: 401,
    code: "AUTH_REJECTED",
  });
});
it("keeps standby and primary credential ciphertext cryptographically separate", () => {
  const primary = sealIdentity(identity, project, key, "primary");
  expect(() => openIdentity(primary, project, identity.id, key)).toThrow();
  const standby = sealIdentity(identity, project, key);
  expect(() => openIdentity(standby, project, identity.id, key, "primary")).toThrow();
});
it("rejects stale credential revisions and rate-limited requests", async () => {
  const f = fixture();
  const record = await f.store.load();
  f.store.load.mockResolvedValue({ ...record, version: "old-version" });
  await expect(f.verify(identity.email, password)).rejects.toMatchObject({ status: 401 });
  f.store.consumeAttempt.mockResolvedValue(false);
  await expect(f.verify(identity.email, password)).rejects.toMatchObject({ status: 429 });
});
