import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { businessHostSlug, businessOrigin } from './business-domain';

export class AuthOriginError extends CloudhikeAuthError {
  constructor(
    code: string,
    public readonly website?: { configuredOrigin: string; requestOrigin: string },
  ) {
    super(503, code);
  }
}

/** Normalize an explicit origin; never infer a trusted website from request headers. */
export function configuredAuthOrigin(raw: string | undefined, requestUrl: URL, businessDomain?: string): string {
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
  // Only the explicitly first-party zone is accepted. Runtime resolves the slug
  // in the database and verifies membership before authenticating a tenant host.
  if(configured.origin!==requestUrl.origin && businessDomain &&
    [businessDomain,'www.'+businessDomain].includes(configured.hostname)) {
    let slug: string|null=null;
    try { slug=businessHostSlug(requestUrl.hostname,businessDomain); } catch { /* Refuse invalid labels. */ }
    if(slug && requestUrl.origin===businessOrigin(slug,businessDomain))return requestUrl.origin;
  }
  if (configured.origin !== requestUrl.origin)
    throw new AuthOriginError("AUTH_ORIGIN_MISMATCH", {
      configuredOrigin: configured.origin,
      requestOrigin: requestUrl.origin,
    });
  return configured.origin;
}
