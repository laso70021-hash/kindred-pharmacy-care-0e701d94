/** Native CloudHike authentication for the staged primary-backend migration.
 * Server only. An explicit trusted ID mapping is mandatory: email matching must
 * never grant an existing pharmacy account to a newly registered native user.
 * This adapter does not grant roles or replace the current production provider.
 */
export class CloudhikeAuthError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(
      status === 503
        ? "Authentication service is temporarily unavailable."
        : "Sign-in could not be verified.",
    );
  }
}
export interface CloudhikeIdentityLink {
  nativeUserId: string;
  appUserId: string;
  enabled: boolean;
}
type Config = {
  url: string;
  publishableKey: string;
  resolveIdentity: (nativeUserId: string) => Promise<CloudhikeIdentityLink | null>;
  transport?: typeof fetch;
  now?: () => number;
};
const COOKIE = "afyadawa_primary";
const tokenValid = (token: string) => /^[A-Za-z0-9._~+/=-]{16,4096}$/.test(token);
const uuidValid = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function createCloudhikeAuth(config: Config) {
  const base = new URL(config.url);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !config.publishableKey
  )
    throw new Error("Invalid native authentication configuration");
  const transport = config.transport ?? fetch;
  const now = config.now ?? Date.now;
  async function call(path: string, options: { token?: string; body?: unknown } = {}) {
    if (options.token && !tokenValid(options.token))
      throw new CloudhikeAuthError(401, "INVALID_SESSION");
    let response: Response;
    try {
      response = await transport(config.url.replace(/\/$/, "") + path, {
        method: options.body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.publishableKey,
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new CloudhikeAuthError(503, "AUTH_UNAVAILABLE");
    }
    if (!response.ok)
      throw new CloudhikeAuthError(
        response.status === 429 ? 429 : response.status >= 500 ? 503 : 401,
        response.status === 429
          ? "AUTH_RATE_LIMITED"
          : response.status >= 500
            ? "AUTH_UNAVAILABLE"
            : "AUTH_REJECTED",
      );
    try {
      return await response.json();
    } catch {
      throw new CloudhikeAuthError(503, "INVALID_PROVIDER_RESPONSE");
    }
  }
  async function session(token: string) {
    const data = await call("/get-session", { token });
    const user = data?.user;
    const expires = Date.parse(data?.session?.expiresAt ?? "");
    if (
      !user ||
      typeof user.id !== "string" ||
      user.emailVerified !== true ||
      !Number.isFinite(expires) ||
      expires <= now()
    )
      throw new CloudhikeAuthError(401, "INVALID_SESSION");
    if (data.session.userId !== user.id) throw new CloudhikeAuthError(401, "INVALID_SESSION");
    let link: CloudhikeIdentityLink | null;
    try {
      link = await config.resolveIdentity(user.id);
    } catch {
      throw new CloudhikeAuthError(503, "ACCOUNT_LOOKUP_UNAVAILABLE");
    }
    if (!link?.enabled || link.nativeUserId !== user.id || !uuidValid(link.appUserId))
      throw new CloudhikeAuthError(401, "ACCOUNT_NOT_MIGRATED");
    return {
      appUserId: link.appUserId,
      nativeUserId: user.id,
      expiresAt: new Date(expires).toISOString(),
    };
  }
  async function signOut(token: string) {
    await call("/sign-out", { token, body: {} });
  }
  return {
    session,
    signOut,
    async signIn(email: string, password: string) {
      if (!email.trim() || !password) throw new CloudhikeAuthError(401, "AUTH_REJECTED");
      const data = await call("/sign-in/email", {
        body: { email: email.trim().toLowerCase(), password },
      });
      if (typeof data?.token !== "string" || !tokenValid(data.token))
        throw new CloudhikeAuthError(503, "INVALID_PROVIDER_RESPONSE");
      try {
        return { token: data.token, identity: await session(data.token) };
      } catch (error) {
        // Do not leave an unusable newly minted session behind after mapping fails.
        try {
          await signOut(data.token);
        } catch {
          /* Preserve the original denial. */
        }
        throw error;
      }
    },
  };
}

export function cloudhikeSessionCookie(token: string, expiresAt: string, now = Date.now()) {
  const expires = Date.parse(expiresAt);
  if (!tokenValid(token) || !Number.isFinite(expires) || expires <= now)
    throw new CloudhikeAuthError(401, "INVALID_SESSION");
  const maxAge = Math.min(12 * 3600, Math.floor((expires - now) / 1000));
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function readCloudhikeSessionCookie(request: Request) {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  if (!cookie) return null;
  try {
    const token = decodeURIComponent(cookie.slice(COOKIE.length + 1));
    return tokenValid(token) ? token : null;
  } catch {
    return null;
  }
}
