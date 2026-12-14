import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type postgres from "postgres";
import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { secretEqual, sessionHash } from "./primary-session.server";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"), {
  timeoutDuration: 10_000,
});
const randomToken = () => randomBytes(32).toString("base64url");
export async function verifyGoogleIdentity(
  token: string,
  clientId: string,
  nonce: string,
  keys: JWTVerifyGetKey = googleKeys,
) {
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
      algorithms: ["RS256"],
      maxTokenAge: "10 minutes",
      requiredClaims: ["sub", "iat", "exp", "nonce", "email_verified"],
    });
    const email = typeof payload["email"] === "string" ? payload["email"].trim().toLowerCase() : "";
    if (
      typeof payload.sub !== "string" ||
      !payload.sub ||
      payload.sub.length > 256 ||
      payload["email_verified"] !== true ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof payload["nonce"] !== "string" ||
      !secretEqual(payload["nonce"], nonce) ||
      (payload["azp"] !== undefined && payload["azp"] !== clientId)
    )
      throw new Error("Rejected Google identity");
    // A verified email is used only to create a new account. Existing accounts
    // are still linked by the provider subject, never by an email match.
    return { subject: payload.sub, email };
  } catch {
    throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED");
  }
}

export function createPrimaryGoogle(config: {
  db: postgres.Sql;
  clientId: string;
  clientSecret: string;
  origin: string;
  transport?: typeof fetch;
  keys?: JWTVerifyGetKey;
}) {
  const origin = new URL(config.origin);
  if (
    origin.origin !== config.origin ||
    (origin.protocol !== "https:" &&
      !(origin.protocol === "http:" && ["127.0.0.1", "localhost"].includes(origin.hostname))) ||
    !config.clientId ||
    !config.clientSecret
  )
    throw new CloudhikeAuthError(503, "GOOGLE_NOT_CONFIGURED");
  const redirectUri = config.origin + "/api/cloudhike-auth/google-callback";
  return {
    async start(purpose: "signin" | "signup" = "signin") {
      const state = (purpose === "signup" ? "s" : "i") + randomToken().slice(1),
        binding = randomToken(),
        nonce = randomToken(),
        verifier = randomToken();
      await config.db`INSERT INTO afyadawa_primary.oauth_requests(state_hash,binding_hash,nonce,verifier,expires_at)
        VALUES(${sessionHash(state)},${sessionHash(binding)},${nonce},${verifier},clock_timestamp()+interval '10 minutes')`;
      const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      target.search = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state,
        nonce,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account",
      }).toString();
      return { url: target.toString(), binding };
    },
    async complete(state: string, binding: string | null, code: string) {
      if (
        !/^[A-Za-z0-9_-]{43}$/.test(state) ||
        !binding ||
        !/^[A-Za-z0-9_-]{43}$/.test(binding) ||
        !code ||
        code.length > 4096
      )
        throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      // The conditional UPDATE consumes state once, including concurrent callbacks. A failed exchange requires a fresh flow.
      const [flow] =
        await config.db`UPDATE afyadawa_primary.oauth_requests SET consumed_at=clock_timestamp()
        WHERE state_hash=${sessionHash(state)} AND binding_hash=${sessionHash(binding)}
        AND consumed_at IS NULL AND expires_at>clock_timestamp() RETURNING nonce,verifier`;
      if (!flow) throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      let response: Response;
      try {
        response = await (config.transport ?? fetch)("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: config.clientId,
            client_secret: config.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
            code_verifier: flow["verifier"],
          }),
          signal: AbortSignal.timeout(15_000),
          redirect: "error",
          cache: "no-store",
        });
      } catch {
        throw new CloudhikeAuthError(503, "GOOGLE_UNAVAILABLE");
      }
      if (!response.ok) throw new CloudhikeAuthError(401, "GOOGLE_EXCHANGE_REJECTED");
      const data = await response.json();
      if (typeof data.id_token !== "string")
        throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED");
      return verifyGoogleIdentity(data.id_token, config.clientId, flow["nonce"], config.keys);
    },
  };
}
