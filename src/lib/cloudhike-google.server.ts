import { randomBytes } from "node:crypto";
import type postgres from "postgres";
import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { sessionHash } from "./primary-session.server";

/** CloudHike owns OAuth credentials. Native application sessions and roles stay local. */
export function createCloudhikeGoogle(config: {
  db: postgres.Sql;
  origin: string;
  url: string;
  publishableKey: string;
  transport?: typeof fetch;
}) {
  let base: URL;
  try {
    base = new URL(config.url);
  } catch {
    throw new CloudhikeAuthError(503, "GOOGLE_NOT_CONFIGURED");
  }
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    !config.publishableKey
  )
    throw new CloudhikeAuthError(503, "GOOGLE_NOT_CONFIGURED");
  const endpoint = (path: string) => config.url.replace(/\/$/, "") + path;
  return {
    async start(purpose: "signin" | "signup" = "signin") {
      const state =
        (purpose === "signup" ? "s" : "i") + randomBytes(32).toString("base64url").slice(1);
      const binding = randomBytes(32).toString("base64url");
      await config.db`INSERT INTO afyadawa_primary.oauth_requests(state_hash,binding_hash,nonce,verifier,expires_at)
        VALUES(${sessionHash(state)},${sessionHash(binding)},'cloudhike-google',${randomBytes(32).toString("base64url")},clock_timestamp()+interval '10 minutes')`;
      const target = new URL(endpoint("/social/google"));
      const callback = new URL("/auth", config.origin);
      if (purpose === "signup") callback.searchParams.set("mode", "signup");
      callback.searchParams.set("native_google", state);
      target.searchParams.set("to", callback.href);
      return { url: target.toString(), binding };
    },
    async complete(state: string, binding: string | null, token: string) {
      if (
        !/^[A-Za-z0-9_-]{43}$/.test(state) ||
        !binding ||
        !/^[A-Za-z0-9_-]{43}$/.test(binding) ||
        !/^[A-Za-z0-9._~+/=-]{16,4096}$/.test(token)
      )
        throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      const [flow] =
        await config.db`UPDATE afyadawa_primary.oauth_requests SET consumed_at=clock_timestamp()
        WHERE state_hash=${sessionHash(state)} AND binding_hash=${sessionHash(binding)} AND nonce='cloudhike-google'
        AND consumed_at IS NULL AND expires_at>clock_timestamp() RETURNING state_hash`;
      if (!flow) throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      let response: Response;
      try {
        response = await (config.transport ?? fetch)(endpoint("/get-session"), {
          headers: { "x-api-key": config.publishableKey, authorization: "Bearer " + token },
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        throw new CloudhikeAuthError(503, "GOOGLE_UNAVAILABLE");
      }
      if (response.status === 429) throw new CloudhikeAuthError(429, "GOOGLE_RATE_LIMITED");
      if (response.status >= 500) throw new CloudhikeAuthError(503, "GOOGLE_UNAVAILABLE");
      if (!response.ok) throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED");
      let result;
      try {
        result = await response.json();
      } catch {
        throw new CloudhikeAuthError(503, "GOOGLE_UNAVAILABLE");
      }
      const user = result?.user,
        session = result?.session;
      const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
      if (
        !user ||
        typeof user.id !== "string" ||
        // CloudHike user IDs reference auth.account."userId" (opaque text).
        !/^\S{1,256}$/.test(user.id) ||
        user.id.includes("\0") ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        user.emailVerified !== true ||
        !session ||
        session.userId !== user.id ||
        !(Date.parse(session.expiresAt) > Date.now())
      )
        throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED");
      // Provider-owned subject only: matching email must never grant native roles.
      const identities =
        await config.db`SELECT "accountId" subject FROM auth.account WHERE "userId"=${user.id} AND "providerId"='google'`;
      const subject = identities[0]?.["subject"];
      if (
        identities.length !== 1 ||
        typeof subject !== "string" ||
        !subject.trim() ||
        subject.length > 256
      )
        throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED");
      return { subject, email };
    },
  };
}
