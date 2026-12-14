import { CloudhikeAuthError } from "./cloudhike-auth.server";
import { primaryRuntime } from "./primary-runtime.server";
import { NativeAccountError } from "./native-accounts.server";
import { ZodError } from "zod";
import { primaryAuthMessage } from "./primary-auth-messages";
import { AuthOriginError } from "./auth-origin.server";
import {randomBytes} from 'node:crypto';
import {secretEqual, sessionHash} from './primary-session.server';
import type { PrimaryActor } from './primary-session.server';

const SESSION = "afyadawa_primary_session",
  OAUTH = "afyadawa_google_binding";
function cookieValue(request: Request, name: string) {
  const values = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((v) => v.trim())
    .filter((v) => v.startsWith(name + "="));
  // Refuse ambiguous cookies rather than choosing an attacker-controlled path cookie.
  return values.length === 1 ? values[0]!.slice(name.length + 1) : null;
}
export const primarySessionToken = (request: Request) => cookieValue(request, SESSION);
async function optionalBootstrap(runtime: ReturnType<typeof primaryRuntime>, actor: PrimaryActor) {
  try {
    return await runtime.permissions.bootstrap(actor);
  } catch (error) {
    // The session is already authenticated. A failed acceleration snapshot must
    // not turn a successful login into a 503; the browser loads profile and roles
    // through the usual authenticated, RLS-protected reads instead.
    const code = typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "unknown";
    console.warn("Auth bootstrap snapshot unavailable; using authenticated profile reads.", code);
    return undefined;
  }
}
function cookie(name: string, token: string, request: Request, age: number) {
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
export async function readBody(request: Request) {
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    throw new CloudhikeAuthError(403, "SAME_ORIGIN_JSON_REQUIRED");
  const reader = request.body?.getReader();
  if (!reader) throw new CloudhikeAuthError(400, "BODY_REQUIRED");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    bytes += part.value.length;
    if (bytes > 16_384) {
      await reader.cancel();
      throw new CloudhikeAuthError(413, "BODY_TOO_LARGE");
    }
    chunks.push(part.value);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || Array.isArray(value) || typeof value !== "object") throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new CloudhikeAuthError(400, "INVALID_JSON");
  }
}
export async function handlePrimaryAuth(request: Request) {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  });
  const path = new URL(request.url).pathname;
  try {
    const runtime = primaryRuntime(request);
    await runtime.ensureBusinessHost();
    const token = cookieValue(request, SESSION);
    if(request.method==='GET'&&new URL(request.url).searchParams.get('business_context')==='1')
      return Response.json({origin:runtime.origin,slug:runtime.businessSlug,enabled:runtime.businessDomainsEnabled},{headers});
    if (request.method === "GET" && path.endsWith("/google-callback")) {
      if (!(await runtime.isActive())) throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
      const params = new URL(request.url).searchParams;
      try {
        const state = params.get("state") ?? "";
        const binding = cookieValue(request, OAUTH);
        const identity = await runtime.google().complete(state, binding, params.get("code") ?? "");
        if (state.startsWith("s")) {
          const [handoff] = await runtime.db`UPDATE afyadawa_primary.oauth_requests
            SET nonce='native-google-signup-ready', verifier=${JSON.stringify(identity)}
            WHERE state_hash=${sessionHash(state)} AND binding_hash=${sessionHash(binding!)}
              AND consumed_at IS NOT NULL AND expires_at>clock_timestamp()
            RETURNING state_hash`;
          if (!handoff) throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
          headers.set("Location", "/auth?mode=signup&native_google=" + encodeURIComponent(state));
          return new Response(null, { status: 303, headers });
        }
        const result = await runtime.sessions.google(identity.subject);
        headers.append("Set-Cookie", cookie(SESSION, result.token, request, 12 * 3600));
        headers.append("Set-Cookie", cookie(OAUTH, "", request, 0));
        headers.set("Location", "/auth");
        return new Response(null, { status: 303, headers });
      } catch (error) {
        await runtime.sessions.audit(
          "google-callback",
          "denied",
          null,
          error instanceof CloudhikeAuthError ? error.code : "GOOGLE_FAILED",
        );
        headers.append("Set-Cookie", cookie(OAUTH, "", request, 0));
        headers.set("Location", params?.get("state")?.startsWith("s") ? "/auth?mode=signup&google=failed" : "/auth?google=failed");
        return new Response(null, { status: 303, headers });
      }
    }
    if (request.method === "GET") {
      const actor = await runtime.sessions.authenticate(token);
      return Response.json(
        {
          user: { id: actor.id, email: actor.email },
          method: actor.method,
          preview: runtime.preview,
          csrf: runtime.sessions.csrfFor(token!),
          bootstrap: await optionalBootstrap(runtime, actor),
          ...(new URL(request.url).searchParams.get("include") === "scopes"
            ? await runtime.permissions.overview(actor)
            : {}),
        },
        { headers },
      );
    }
    if (request.method !== "POST") return new Response(null, { status: 405, headers });
    const body = await readBody(request);
    if (!(await runtime.isActive())) throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
    const signedIn = async (identity: { id: string; version: string }) => {
      if(runtime.businessSlug)await runtime.businesses!.authorize(identity,runtime.businessSlug);
      const result = await runtime.sessions.verifiedLink(identity.id, identity.version);
      headers.append("Set-Cookie", cookie(SESSION, result.token, request, 12 * 3600));
      return Response.json(
        {
          user: result.user,
          csrf: result.csrf,
          method: "password",
          bootstrap: await optionalBootstrap(runtime, {
            ...result.user,
            version: identity.version,
            method: "password",
          }),
        },
        { headers },
      );
    };
    if(body['action']==='business_login'){
      if(!runtime.businessSlug)throw new CloudhikeAuthError(400,'INVALID_BUSINESS_LOGIN');
      const state=String(body['state']??''),binding=cookieValue(request,'afyadawa_business_binding');
      if(!binding||!/^[A-Za-z0-9_-]{43}$/.test(state)||!secretEqual(binding,state))throw new CloudhikeAuthError(401,'INVALID_BUSINESS_LOGIN');
      const identity=await runtime.businesses!.consume(String(body['token']??''),runtime.businessSlug,state);
      headers.append('Set-Cookie',cookie('afyadawa_business_binding','',request,0));
      return await signedIn(identity);
    }
    if(body['action']==='business_start'){
      if(!runtime.businessSlug)throw new CloudhikeAuthError(400,'INVALID_BUSINESS_LOGIN');
      const state=randomBytes(32).toString('base64url');
      headers.append('Set-Cookie',cookie('afyadawa_business_binding',state,request,120));
      const destination=new URL('/auth',runtime.origin);
      destination.searchParams.set('workspace',runtime.businessSlug);destination.searchParams.set('business_state',state);
      return Response.json({url:destination.href},{headers});
    }
    if (body["action"] === "signup")
      return Response.json(
        await runtime.accounts.signUp({
          email: String(body["email"] ?? ""),
          password: String(body["password"] ?? ""),
          fullName: String(body["fullName"] ?? ""),
          registration: body["registration"],
        }),
        { headers },
      );
    if (body["action"] === "request_reset")
      return Response.json(await runtime.accounts.requestReset(String(body["email"] ?? "")), {
        headers,
      });
    if (body["action"] === "verify_email" || body["action"] === "reset_password") {
      const identity = await runtime.accounts.redeem(
        String(body["token"] ?? ""),
        body["action"] === "reset_password" ? String(body["password"] ?? "") : undefined,
      );
      return await signedIn(identity);
    }
    if (body["action"] === "password") {
      if (
        typeof body["email"] !== "string" ||
        body["email"].length > 320 ||
        typeof body["password"] !== "string" ||
        body["password"].length > 4096
      )
        throw new CloudhikeAuthError(400, "INVALID_LOGIN_FIELDS");
      // Forwarded client IP is intentionally not trusted. A shared deployment bucket
      // is conservative until hosting supplies an authenticated address adapter.
      const result = await runtime.sessions.password(body["email"], body["password"], "deployment");
      if(runtime.businessSlug){
        try{await runtime.businesses!.authorize(result.user,runtime.businessSlug)}
        catch(error){await runtime.sessions.logout(result.token,result.csrf,false);throw error}
      }
      headers.append("Set-Cookie", cookie(SESSION, result.token, request, 12 * 3600));
      return Response.json(
        {
          user: result.user,
          csrf: result.csrf,
          preview: runtime.preview,
          bootstrap: await optionalBootstrap(runtime, {
            id: result.user.id,
            email: result.user.email,
            version: "",
            method: "password",
          }),
        },
        { headers },
      );
    }
    if (body["action"] === "google") {
      if (!(await runtime.isActive())) throw new CloudhikeAuthError(503, "MIGRATION_NOT_ACTIVATED");
      const purpose = body["purpose"] === "signup" ? "signup" : "signin";
      const start = await (
        runtime.usesManagedGoogle ? runtime.managedGoogle() : runtime.google()
      ).start(purpose);
      headers.append("Set-Cookie", cookie(OAUTH, start.binding, request, 600));
      return Response.json({ url: start.url }, { headers });
    }
    if (body["action"] === "cloudhike_google") {
      const state = String(body["state"] ?? "");
      const registration = body["registration"];
      const identity = await runtime
        .managedGoogle()
        .complete(
          state,
          cookieValue(request, OAUTH),
          String(body["token"] ?? ""),
        );
      if (state.startsWith("s")) {
        if (!registration || typeof registration !== "object" || Array.isArray(registration))
          throw new CloudhikeAuthError(400, "INVALID_GOOGLE_REGISTRATION");
        await runtime.accounts.googleSignUp({
          ...identity,
          fullName: String((registration as Record<string, unknown>)["owner_name"] ?? ""),
          registration,
        });
      }
      const result = await runtime.sessions.google(identity.subject);
      headers.append("Set-Cookie", cookie(SESSION, result.token, request, 12 * 3600));
      headers.append("Set-Cookie", cookie(OAUTH, "", request, 0));
      return Response.json(
        {
          user: result.user,
          csrf: result.csrf,
          method: "google",
          bootstrap: await optionalBootstrap(runtime, {
            ...result.user,
            version: "",
            method: "google",
          }),
        },
        { headers },
      );
    }
    if (body["action"] === "primary_google_complete") {
      const state = String(body["state"] ?? ""), binding = cookieValue(request, OAUTH);
      const registration = body["registration"];
      if (!state.startsWith("s") || !binding || !registration || typeof registration !== "object" || Array.isArray(registration))
        throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      const [handoff] = await runtime.db`UPDATE afyadawa_primary.oauth_requests
        SET nonce='native-google-signup-finished'
        WHERE state_hash=${sessionHash(state)} AND binding_hash=${sessionHash(binding)}
          AND nonce='native-google-signup-ready' AND consumed_at IS NOT NULL
          AND expires_at>clock_timestamp()
        RETURNING verifier`;
      if (!handoff) throw new CloudhikeAuthError(401, "GOOGLE_STATE_REJECTED");
      let identity: { subject: string; email: string };
      try { identity = JSON.parse(String(handoff["verifier"])) as typeof identity; }
      catch { throw new CloudhikeAuthError(401, "GOOGLE_IDENTITY_REJECTED"); }
      await runtime.accounts.googleSignUp({
        ...identity,
        fullName: String((registration as Record<string, unknown>)["owner_name"] ?? ""),
        registration,
      });
      const result = await runtime.sessions.google(identity.subject);
      headers.append("Set-Cookie", cookie(SESSION, result.token, request, 12 * 3600));
      headers.append("Set-Cookie", cookie(OAUTH, "", request, 0));
      return Response.json({ user: result.user, csrf: result.csrf, method: "google", bootstrap: await optionalBootstrap(runtime, { ...result.user, version: "", method: "google" }) }, { headers });
    }
    const csrf = request.headers.get("x-afyadawa-csrf") ?? "";
    const actor = await runtime.sessions.authenticate(token, csrf);
    if(body['action']==='business_transfer'){
      if(!runtime.businesses)throw new CloudhikeAuthError(503,'BUSINESS_DOMAINS_NOT_CONFIGURED');
      return Response.json(await runtime.businesses.transfer(actor,token!,String(body['slug']??''),String(body['state']??'')),{headers});
    }
    if (body["action"] === "update_password")
      return await signedIn(
        await runtime.accounts.updatePassword(actor, actor.id, String(body["password"] ?? "")),
      );
    if (body["action"] === "logout") {
      await runtime.sessions.logout(token!, csrf, body["global"] === true);
      headers.append("Set-Cookie", cookie(SESSION, "", request, 0));
      return Response.json({ signedOut: true }, { headers });
    }
    if (body["action"] === "permission") {
      if (
        typeof body["pharmacyId"] !== "string" ||
        !(body["branchId"] === null || typeof body["branchId"] === "string") ||
        typeof body["permission"] !== "string" ||
        typeof body["write"] !== "boolean"
      )
        throw new CloudhikeAuthError(400, "INVALID_PERMISSION_REQUEST");
      return Response.json(
        {
          allowed: await runtime.permissions.check(
            actor,
            body["pharmacyId"],
            body["branchId"],
            body["permission"],
            body["write"],
          ),
        },
        { headers },
      );
    }
    throw new CloudhikeAuthError(400, "UNKNOWN_ACTION");
  } catch (error) {
    if (error instanceof NativeAccountError || error instanceof ZodError)
      return Response.json(
        {
          code: "INVALID_ACCOUNT_REQUEST",
          error:
            error instanceof NativeAccountError
              ? error.message
              : "Enter a valid email and a password of 8–72 characters.",
        },
        { status: 400, headers },
      );
    const known = error instanceof CloudhikeAuthError;
    const status = known ? error.status : 503;
    const code = known ? error.code : "AUTH_UNAVAILABLE";
    return Response.json(
      {
        code,
        error: primaryAuthMessage(code, status),
        ...(error instanceof AuthOriginError && error.website ? { website: error.website } : {}),
      },
      { status, headers },
    );
  }
}
