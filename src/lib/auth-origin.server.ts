import { CloudhikeAuthError } from "./cloudhike-auth.server";

export class AuthOriginError extends CloudhikeAuthError {
  constructor(
    code: string,
    public readonly website?: { configuredOrigin: string; requestOrigin: string },
  ) {
    super(503, code);
  }
}

/** Normalize an explicit origin; never infer a trusted website from request headers. */
export function configuredAuthOrigin(raw: string | undefined, requestUrl: URL): string {
  if (!raw?.trim()) throw new AuthOriginError("AUTH_ORIGIN_NOT_CONFIGURED");
  let configured: URL;
  try {
    configured = new URL(raw.trim());
  } catch {
    throw new AuthOriginError("AUTH_ORIGIN_INVALID");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(configured.hostname);
  if (
    configured.username ||
    configured.password ||
    configured.pathname !== "/" ||
    configured.search ||
    configured.hash ||
    !(configured.protocol === "https:" || (local && configured.protocol === "http:"))
  )
    throw new AuthOriginError("AUTH_ORIGIN_INVALID");
  if (configured.origin !== requestUrl.origin)
    throw new AuthOriginError("AUTH_ORIGIN_MISMATCH", {
      configuredOrigin: configured.origin,
      requestOrigin: requestUrl.origin,
    });
  return configured.origin;
}
