import { compare } from "bcryptjs";
import {
  identityVersion,
  openIdentity,
  passwordIdentityAllowed,
  type IdentityEnvelope,
} from "./continuity-identity.server";
import { CloudhikeAuthError } from "./cloudhike-auth.server";

export interface ImportedCredential {
  userId: string;
  envelope: IdentityEnvelope;
  version: string;
}
export interface PrimaryPasswordStore {
  /** Must verify the private, completed cutover gate, not just an env flag. */
  isActive: () => Promise<boolean>;
  consumeAttempt: (normalizedEmail: string) => Promise<boolean>;
  load: (normalizedEmail: string) => Promise<ImportedCredential | null>;
}

/** Staged application-managed authentication on CloudHike: preserves bcrypt
 * passwords without sending them to a different provider or weakening the
 * existing four-hour standby policy. This verifier does not grant app roles.
 * Session issuance and business authorization remain separate requirements.
 */
export function createPrimaryPasswordVerifier(config: {
  project: string;
  identityKey: string;
  store: PrimaryPasswordStore;
  now?: () => number;
}) {
  if (!/^[a-z0-9]{20}$/.test(config.project) || !/^[a-f0-9]{64}$/i.test(config.identityKey))
    throw new Error("Invalid primary credential configuration");
  const now = config.now ?? Date.now;
  async function storeRead<T>(read: () => Promise<T>): Promise<T> {
    try {
      return await read();
    } catch {
      throw new CloudhikeAuthError(503, "CREDENTIAL_STORE_UNAVAILABLE");
    }
  }
  return async (email: string, password: string) => {
    if (!(await storeRead(config.store.isActive)))
      throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
    const normalized = email.trim().toLowerCase();
    if (!normalized || !password) throw new CloudhikeAuthError(401, "AUTH_REJECTED");
    if (!(await storeRead(() => config.store.consumeAttempt(normalized))))
      throw new CloudhikeAuthError(429, "AUTH_RATE_LIMITED");
    const record = await storeRead(() => config.store.load(normalized));
    let identity = null;
    if (record) {
      try {
        identity = openIdentity(
          record.envelope,
          config.project,
          record.userId,
          config.identityKey,
          "primary",
        );
      } catch {
        throw new CloudhikeAuthError(503, "CREDENTIAL_RECORD_INVALID");
      }
    }
    const dummy = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";
    const valid = await compare(password, identity?.passwordHash || dummy);
    const structurallyAllowed = identity
      ? passwordIdentityAllowed({ ...identity, confirmed: true }, now())
      : false;
    if (
      !record ||
      !identity ||
      !valid ||
      identity.email.toLowerCase() !== normalized ||
      record.version !== identityVersion(identity) ||
      !structurallyAllowed
    )
      throw new CloudhikeAuthError(401, "AUTH_REJECTED");
    // Only reveal the verification step after proving the submitted password.
    // Unknown accounts and incorrect passwords retain the same generic error.
    if (!identity.confirmed) throw new CloudhikeAuthError(403, "AUTH_EMAIL_NOT_CONFIRMED");
    return { appUserId: identity.id, credentialVersion: record.version };
  };
}
