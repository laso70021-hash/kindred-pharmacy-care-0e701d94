import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** These records stay server-side, separate from the ordinary inventory mirror. */
export interface ContinuityIdentity {
  id: string;
  email: string;
  passwordHash: string;
  confirmed: boolean;
  bannedUntil: string | null;
  deleted: boolean;
  anonymous: boolean;
  sso: boolean;
  mfa: boolean;
  passwordRequired: boolean;
  updatedAt: string | null;
}

export interface IdentityEnvelope {
  version: 1;
  nonce: string;
  ciphertext: string;
  tag: string;
}

function encryptionKey(key: string) {
  // An independent 256-bit key belongs in the server secret store. Do not reuse
  // the worker bearer secret or a provider's publishable key.
  if (!/^[a-f0-9]{64}$/i.test(key)) throw new Error("Invalid continuity identity key");
  return Buffer.from(key, "hex");
}

function associatedData(
  project: string,
  userId: string,
  purpose: "continuity" | "primary" = "continuity",
) {
  if (!/^[a-z0-9]{20}$/.test(project) || !/^[a-f0-9-]{36}$/i.test(userId))
    throw new Error("Invalid continuity identity scope");
  return Buffer.from(`afyadawa:${purpose}:identity:v1:${project}:${userId}`);
}

export function sealIdentity(
  identity: ContinuityIdentity,
  project: string,
  key: string,
  purpose: "continuity" | "primary" = "continuity",
): IdentityEnvelope {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(key), nonce);
  cipher.setAAD(associatedData(project, identity.id, purpose));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(identity), "utf8"),
    cipher.final(),
  ]);
  return {
    version: 1,
    nonce: nonce.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

export function openIdentity(
  envelope: IdentityEnvelope,
  project: string,
  userId: string,
  key: string,
  purpose: "continuity" | "primary" = "continuity",
): ContinuityIdentity {
  if (envelope.version !== 1) throw new Error("Unsupported identity envelope");
  const nonce = Buffer.from(envelope.nonce, "base64");
  const tag = Buffer.from(envelope.tag, "base64");
  if (nonce.length !== 12 || tag.length !== 16) throw new Error("Invalid identity envelope");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(key), nonce);
  decipher.setAAD(associatedData(project, userId, purpose));
  decipher.setAuthTag(tag);
  const identity = JSON.parse(
    Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8"),
  ) as ContinuityIdentity;
  if (identity.id !== userId) throw new Error("Continuity identity mismatch");
  return identity;
}

/** Stable across re-encryption; password/security changes revoke old sessions. */
export function identityVersion(identity: ContinuityIdentity) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        identity.id,
        identity.email,
        identity.passwordHash,
        identity.confirmed,
        identity.bannedUntil,
        identity.deleted,
        identity.anonymous,
        identity.sso,
        identity.mfa,
        identity.passwordRequired,
      ]),
    )
    .digest("hex");
}

export function passwordIdentityAllowed(identity: ContinuityIdentity, now: number) {
  if (
    !identity.confirmed ||
    identity.deleted ||
    identity.anonymous ||
    identity.sso ||
    identity.mfa ||
    identity.passwordRequired ||
    !identity.email ||
    !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(identity.passwordHash)
  )
    return false;
  if (identity.bannedUntil !== null) {
    const banned = Date.parse(identity.bannedUntil);
    if (!Number.isFinite(banned) || banned > now) return false;
  }
  return true;
}

/** An invalid password, revoked account or MFA challenge must never invoke fallback. */
export function authServiceUnavailable(error: unknown) {
  if (error instanceof TypeError) return true;
  if (!error || typeof error !== "object") return false;
  const value = error as { status?: number; name?: string };
  return (
    (typeof value.status === "number" && value.status >= 500 && value.status <= 599) ||
    value.name === "TimeoutError" ||
    value.name === "AuthRetryableFetchError"
  );
}

export function identitySnapshotFresh(capturedAt: string, maxAgeMs: number, now: number) {
  const time = Date.parse(capturedAt);
  return (
    Number.isFinite(time) &&
    Number.isFinite(maxAgeMs) &&
    maxAgeMs > 0 &&
    time <= now &&
    now - time <= maxAgeMs
  );
}
