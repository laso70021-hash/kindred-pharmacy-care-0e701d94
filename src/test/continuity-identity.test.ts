import { describe, expect, it } from "vitest";
import {
  authServiceUnavailable,
  identitySnapshotFresh,
  identityVersion,
  openIdentity,
  passwordIdentityAllowed,
  sealIdentity,
  type ContinuityIdentity,
} from "@/lib/continuity-identity.server";

const project = "jegvtxmdxdpedqfptwiv";
const userId = "00000000-0000-0000-0000-000000000001";
const key = "a1".repeat(32);
// Synthetic verifier shape only; no production credential is used in these tests.
const identity: ContinuityIdentity = {
  id: userId,
  email: "fixture@example.test",
  passwordHash: "$2b$10$" + "a".repeat(53),
  confirmed: true,
  bannedUntil: null,
  deleted: false,
  anonymous: false,
  sso: false,
  mfa: false,
  passwordRequired: false,
  updatedAt: "2026-12-03T09:00:00Z",
};
const now = Date.parse("2026-12-03T10:00:00Z");

describe("standby identity security boundaries", () => {
  it("encrypts verifiers with unique nonces and authenticates their user/project scope", () => {
    const sealed = sealIdentity(identity, project, key);
    expect(JSON.stringify(sealed)).not.toContain(identity.passwordHash);
    expect(JSON.stringify(sealed)).not.toContain(identity.email);
    expect(sealIdentity(identity, project, key)).not.toEqual(sealed);
    expect(openIdentity(sealed, project, userId, key)).toEqual(identity);
    expect(() => openIdentity(sealed, project, userId.replace(/1$/, "2"), key)).toThrow();
    expect(() => openIdentity(sealed, "a".repeat(20), userId, key)).toThrow();
    expect(() => openIdentity(sealed, project, userId, "b2".repeat(32))).toThrow();
    expect(() =>
      openIdentity({ ...sealed, tag: Buffer.alloc(16).toString("base64") }, project, userId, key),
    ).toThrow();
  });
  it("invalidates session versions on password changes and restrictions", () => {
    const version = identityVersion(identity);
    expect(identityVersion({ ...identity })).toBe(version);
    for (const change of [
      { passwordHash: "$2b$10$" + "b".repeat(53) },
      { mfa: true },
      { bannedUntil: "2026-12-04T10:00:00Z" },
      { passwordRequired: true },
      { email: "changed@example.test" },
      { deleted: true },
    ])
      expect(identityVersion({ ...identity, ...change })).not.toBe(version);
  });
  it("refuses unconfirmed, banned, deleted, onboarding, SSO and MFA accounts", () => {
    expect(passwordIdentityAllowed(identity, now)).toBe(true);
    for (const change of [
      { confirmed: false },
      { deleted: true },
      { anonymous: true },
      { sso: true },
      { mfa: true },
      { passwordRequired: true },
      { passwordHash: "" },
      { bannedUntil: "invalid" },
      { bannedUntil: "2026-12-04T10:00:00Z" },
    ])
      expect(passwordIdentityAllowed({ ...identity, ...change }, now)).toBe(false);
    expect(passwordIdentityAllowed({ ...identity, bannedUntil: "2026-12-02T10:00:00Z" }, now)).toBe(
      true,
    );
  });
  it("never treats an authentication denial or rate limit as a provider outage", () => {
    for (const status of [400, 401, 403, 422, 429])
      expect(authServiceUnavailable({ status })).toBe(false);
    expect(authServiceUnavailable(new Error("Invalid login credentials"))).toBe(false);
    expect(authServiceUnavailable({ status: 503 })).toBe(true);
    expect(authServiceUnavailable(new TypeError("fetch failed"))).toBe(true);
    expect(authServiceUnavailable({ name: "TimeoutError" })).toBe(true);
  });
  it("rejects stale, future or invalid identity snapshots", () => {
    expect(identitySnapshotFresh("2026-12-03T09:59:00Z", 120_000, now)).toBe(true);
    expect(identitySnapshotFresh("2026-12-03T09:00:00Z", 120_000, now)).toBe(false);
    expect(identitySnapshotFresh("2026-12-03T10:01:00Z", 120_000, now)).toBe(false);
    expect(identitySnapshotFresh("invalid", 120_000, now)).toBe(false);
    expect(identitySnapshotFresh("2026-12-03T09:59:00Z", Infinity, now)).toBe(false);
  });
});
