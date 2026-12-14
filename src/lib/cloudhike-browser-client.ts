import { reportPerformance } from "./performance-browser";
import { bulkImportStatementTimeout } from "./bulk-import-runtime";
import { createCloudhikeDataClient } from "./cloudhike-query-client";
import { authStartupRead } from "./auth-startup";
import { startLoginTiming, loginTiming } from "./local-login-timing";
import { setNativeBootstrap } from "./native-auth-bootstrap";
import type { RegistrationInput } from "./pharmacy-types";
// CloudHike native backend client.
// Every operation uses an HTTP-only application session.
import type { CloudHikeClient, Session, User, AuthChangeEvent } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
import type { CloudQuery } from "./cloudhike-query.server";
let csrf = "",
  session: Session | null = null;
let authRevision = 0;
const listeners = new Set<(event: AuthChangeEvent, session: Session | null) => void>();
const sessionAttemptMs = 10000;
async function authCall(action?: Record<string, unknown>) {
  const request = async () => {
    const response = await fetch(
      "/api/cloudhike-auth",
      action
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-afyadawa-csrf": csrf },
            body: JSON.stringify(action),
          }
        : { cache: "no-store", signal: AbortSignal.timeout(sessionAttemptMs) },
    );
    const value = await response.json().catch((error: unknown) => {
      if (!action && [502, 503, 504].includes(response.status)) return null;
      throw error;
    });
    if (!response.ok) {
      const message =
        typeof value?.error === "string"
          ? value.error
          : typeof value?.message === "string"
            ? value.message
            : "Sign-in could not be verified.";
      const error = Object.assign(new Error(message), {
        code: typeof value?.code === "string" ? value.code :
          [502, 503, 504].includes(response.status) ? "AUTH_UNAVAILABLE" : "AUTH_REJECTED",
      });
      if (response.status === 401) return { data: null, error };
      throw error;
    }
    return { data: value, error: null };
  };
  // Retire a stalled read even if a transport ignores its abort signal. The next
  // attempt gets a new request; uncertain account mutations are never replayed.
  if (action) return action['action'] === 'logout'
    ? authStartupRead(request(), 20000, 'Sign-out timed out. Check your connection and try again.')
    : request();
  // Split the existing 20s budget between two reads, even if fetch ignores abort.
  const read = () => authStartupRead(request(), sessionAttemptMs);
  try {
    return await read();
  } catch (error) {
    if ((error as { code?: string })?.code === "AUTH_UNAVAILABLE" ||
        error instanceof TypeError ||
        (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))) return read();
    throw error;
  }
}
let currentRequest: Promise<Session | null> | null = null;
const pendingGoogleSignupKey = "afyadawa_pending_google_signup";
type PendingGoogleSignup = { state: string; registration: RegistrationInput; createdAt: number };
function pendingGoogleSignup(state: string): PendingGoogleSignup | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(pendingGoogleSignupKey) ?? "null") as PendingGoogleSignup | null;
    if (!value || value.state !== state || Date.now() - value.createdAt > 10 * 60_000 || !value.registration || typeof value.registration !== "object") return null;
    return value;
  } catch { return null; }
}
export async function beginGoogleSignup(registration: RegistrationInput) {
  const result = await authCall({ action: "google", purpose: "signup" });
  if (result.error) throw result.error;
  const target = new URL(String(result.data.url));
  const managedCallback = target.searchParams.get("to");
  const state = managedCallback
    ? new URL(managedCallback).searchParams.get("native_google")
    : target.searchParams.get("state");
  if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state) || !state.startsWith("s"))
    throw new Error("Google registration could not be started. Please try again.");
  sessionStorage.setItem(pendingGoogleSignupKey, JSON.stringify({ state, registration, createdAt: Date.now() } satisfies PendingGoogleSignup));
  location.assign(target.href);
}
function current(): Promise<Session | null> {
  if (!currentRequest)
    currentRequest = loadCurrent().finally(() => {
      currentRequest = null;
    });
  return currentRequest;
}
async function loadCurrent() {
  const revision = authRevision;
  // A session read started before logout/login must not restore an old identity.
  const restore = (data: Parameters<typeof applySession>[0]) =>
    revision === authRevision ? applySession(data) : session;
  if(new URLSearchParams(location.search).get('business_start')==='1'){
    history.replaceState(null,'','/auth');
    const result=await authCall({action:'business_start'});
    if(result.error)throw result.error;
    const destination=new URL(String(result.data.url));
    if(!['https://afyadawa.co.tz','https://www.afyadawa.co.tz'].includes(destination.origin)||destination.pathname!=='/auth')throw new Error('Invalid sign-in destination');
    location.assign(destination.href);return null;
  }
  const businessLogin=new URLSearchParams(location.hash.slice(1)).get('business_login');
  if(businessLogin){
    const state=new URLSearchParams(location.hash.slice(1)).get('state');
    history.replaceState(null,'',location.pathname+location.search);
    const result=await authCall({action:'business_login',token:businessLogin,state});
    if(result.error)throw result.error;
    return restore(result.data);
  }
  const callback = new URL(location.href);
  if (callback.searchParams.has("native_google")) {
    const state = callback.searchParams.get("native_google");
    const fragment = new URLSearchParams(callback.hash.slice(1));
    const token = fragment.get("token");
    const pending = state ? pendingGoogleSignup(state) : null;
    callback.searchParams.delete("native_google");
    callback.hash = "";
    history.replaceState(null, "", callback.pathname + callback.search);
    if (fragment.has("error") || (!token && !state?.startsWith("s"))) {
      if (state && pending) sessionStorage.removeItem(pendingGoogleSignupKey);
      // CloudHike returns provider cancellations/errors in the fragment. Restore
      // the cookie session instead of treating this as a workspace outage.
      const existing = await authCall();
      return restore(existing.data);
    }
    if (state?.startsWith("s") && !pending)
      throw new Error("Google registration expired. Please restart the registration.");
    if (state?.startsWith("s")) sessionStorage.removeItem(pendingGoogleSignupKey);
    const result = await authCall(token
      ? { action: "cloudhike_google", state, token, ...(pending ? { registration: pending.registration } : {}) }
      : { action: "primary_google_complete", state, registration: pending?.registration });
    if (result.error) throw result.error;
    return restore(result.data);
  }
  const verification = new URLSearchParams(location.hash.slice(1)).get("native_verify");
  if (verification) {
    const result = await authCall({ action: "verify_email", token: verification });
    if (result.error) throw result.error;
    history.replaceState(null, "", location.pathname + location.search);
    return restore(result.data);
  }
  const r = await authCall();
  return restore(r.data);
}
/** Exchange a CSRF-authenticated session for a one-use, target-bound grant.
 * The raw session cookie never leaves its host or enters a URL. */
export async function openBusinessWorkspace(slug: string,state?:string){
  const {businessOrigin}=await import('./business-domain');
  const readiness=await fetch('/api/cloudhike-auth?business_context=1',{cache:'no-store'});
  if(!readiness.ok||!(await readiness.json()).enabled)throw new Error('Your address is reserved. Business domain hosting is awaiting activation.');
  if(!state){location.assign(businessOrigin(slug)+'/auth?business_start=1');return;}
  if(!csrf)await current();
  const result=await authCall({action:'business_transfer',slug,state});
  if(result.error)throw result.error;
  const url=new URL(String(result.data.url));
  if(url.origin!==businessOrigin(slug)||url.pathname!=='/auth')throw new Error('Invalid business destination');
  location.assign(url.href);
}
function applySession(
  data: {
    user: { id: string; email: string };
    csrf: string;
    method?: string;
    bootstrap?: Parameters<typeof setNativeBootstrap>[1];
  } | null,
) {
  authRevision++;
  if (data) {
    csrf = data.csrf;
    setNativeBootstrap(data.user.id, data.bootstrap);
    const user = {
      id: data.user.id,
      email: data.user.email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { provider: data.method ?? "password" },
      user_metadata: {},
      created_at: new Date(0).toISOString(),
    } as User;
    session = {
      user,
      access_token: "cloudhike-cookie-session",
      refresh_token: "",
      expires_in: 12 * 3600,
      token_type: "bearer",
    };
  } else {
    session = null;
    setNativeBootstrap(null);
  }
  return session;
}
const pendingPermissionReads = new Map<string, ReturnType<typeof performQuery>>();
async function query(input: CloudQuery | Record<string, unknown>) {
  // Current, comparison and demand panels ask the same permission concurrently.
  // Share only that in-flight read, never cache a permission decision or a mutation.
  const args = input.args as Record<string, unknown> | undefined;
  if (
    session && csrf && input.kind === "rpc" &&
    input.name === "has_business_permission" && args?.["_write"] === false
  ) {
    const key = JSON.stringify([
      session.user.id, csrf, Object.entries(args).sort(([a], [b]) => a.localeCompare(b)),
    ]);
    const existing = pendingPermissionReads.get(key);
    if (existing) return existing;
    const pending = performQuery(input).finally(() => pendingPermissionReads.delete(key));
    pendingPermissionReads.set(key, pending);
    return pending;
  }
  return performQuery(input);
}
async function performQuery(input: CloudQuery | Record<string, unknown>) {
  const began = performance.now();
  const importTimeout = bulkImportStatementTimeout(input as CloudQuery);
  const workspaceRead = input.kind === "workspace" || (input.kind === "rpc" &&
    (input.name === "business_access_snapshot" || input.name === "enterprise_configuration"));
  const timeout = workspaceRead || (input.kind === "table" && input.operation === "SELECT")
    ? 25000
    : importTimeout === null ? null : importTimeout + 30000;
  try {
    if (!csrf) await current();
    const r = await fetch("/api/cloudhike-workspace", {
      method: "POST",
      ...(input.kind === "workspace" ? { priority: "high" as const } : {}),
      headers: { "Content-Type": "application/json", "x-afyadawa-csrf": csrf },
      body: JSON.stringify(input),
      ...(timeout === null ? {} : { signal: AbortSignal.timeout(timeout) }),
    });
    const result = await r.json();
    reportPerformance("API", performance.now() - began);
    reportPerformance("API_ERROR", result.error ? 1 : 0);
    loginTiming("data", {
      operation: input.name ?? input.table ?? input.kind,
      durationMs: Math.round(performance.now() - began),
      error: result.error ? (result.error.code ?? "request-failed") : null,
    });
    return result;
  } catch (error) {
    reportPerformance("API_ERROR", 1);
    return {
      data: null,
      error: {
        message: error instanceof Error ? error.message : "CloudHike connection unavailable",
        code: "NATIVE_CONNECTION_FAILED",
      },
    };
  }
}
const dataClient = createCloudhikeDataClient(query);
export const readActiveWorkspace = (id: string, host: string | null) =>
  query({ kind: "workspace", requestId: crypto.randomUUID(), args: { id, host } });
export const nativeChatPresence = (
  buyer: string,
  supplier: string,
  side: "buyer" | "supplier",
  leave = false,
) => query({ kind: "presence", buyer, supplier, side, leave });

export const nativeAuth = {
  async signUp(values: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }) {
    try {
      return await authCall({
        action: "signup",
        email: values.email,
        password: values.password,
        fullName: values.options?.data?.["full_name"],
        registration: values.options?.data?.["registration"],
      });
    } catch (error) {
      return { data: { user: null, session: null }, error };
    }
  },
  async resetPasswordForEmail(email: string) {
    try {
      return await authCall({ action: "request_reset", email });
    } catch (error) {
      return { data: null, error };
    }
  },
  async updateUser(values: { password: string }) {
    try {
      const fragment = new URLSearchParams(location.hash.slice(1));
      const token = fragment.get("native_reset") ?? fragment.get("native_setup");
      const result = await authCall(
        token
          ? { action: "reset_password", token, password: values.password }
          : { action: "update_password", password: values.password },
      );
      if (result.error) return { data: { user: null }, error: result.error };
      applySession(result.data);
      if (token) history.replaceState(null, "", location.pathname + location.search);
      listeners.forEach((fn) => fn("SIGNED_IN", session));
      return { data: { user: session?.user }, error: null };
    } catch (error) {
      return { data: { user: null }, error };
    }
  },
  async getSession() {
    try {
      return { data: { session: await current() }, error: null };
    } catch (error) {
      return { data: { session: null }, error };
    }
  },
  async getUser() {
    try {
      return { data: { user: (await current())?.user ?? null }, error: null };
    } catch (error) {
      return { data: { user: null }, error };
    }
  },
  onAuthStateChange(callback: (event: AuthChangeEvent, s: Session | null) => void) {
    listeners.add(callback);
    void current()
      .then((s) => callback("INITIAL_SESSION", s))
      .catch(() => {
        /* A connection failure does not mean the session ended. The caller can retry. */
      });
    return {
      data: {
        subscription: {
          unsubscribe() {
            listeners.delete(callback);
          },
        },
      },
    };
  },
  async signInWithPassword(values: { email: string; password: string }) {
    startLoginTiming();
    try {
      const r = await authCall({ action: "password", ...values });
      if (r.error) return { data: { user: null, session: null }, error: r.error };
      applySession({ ...r.data, method: "password" });
      loginTiming("password-verified");
      listeners.forEach((fn) => fn("SIGNED_IN", session));
      return { data: { user: session?.user, session }, error: null };
    } catch (error) {
      return { data: { user: null, session: null }, error };
    }
  },
  async signOut(options?: { scope?: string }) {
    try {
      const result = await authCall({ action: "logout", global: options?.scope === "global" });
      if (result.error && !['INVALID_SESSION','SESSION_REVOKED'].includes(result.error.code))
        return { error: result.error };
      authRevision++;
      session = null;
      csrf = "";
      setNativeBootstrap(null);
      listeners.forEach((fn) => fn("SIGNED_OUT", null));
      return { error: null };
    } catch (error) {
      return { error };
    }
  },
  async signInWithOAuth() {
    try {
      const r = await authCall({ action: "google" });
      if (r.error) return { data: null, error: r.error };
      location.assign(r.data.url);
      return { data: { url: r.data.url }, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },
};
export const cloudhike = {
  auth: nativeAuth,
  from: dataClient.from,
  rpc: dataClient.rpc,
  storage: {
    from: (bucket: string) => ({
      createSignedUrls: (paths: string[], seconds: number) =>
        query({ kind: "storage", action: "signMany", bucket, paths, seconds }),
      createSignedUrl: (path: string, seconds: number) =>
        query({ kind: "storage", action: "sign", bucket, path, seconds }),
      upload: async (
        path: string,
        body: Blob | ArrayBuffer | Uint8Array,
        options: { contentType?: string; upsert?: boolean } = {},
      ) => {
        const bytes =
          body instanceof Blob
            ? new Uint8Array(await body.arrayBuffer())
            : body instanceof ArrayBuffer
              ? new Uint8Array(body)
              : body;
        if (bytes.length > 10 * 1024 * 1024)
          return { data: null, error: { message: "Choose a file up to 10 MB" } };
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return query({
          kind: "storage",
          action: "upload",
          bucket,
          path,
          base64: btoa(binary),
          contentType: options.contentType ?? (body instanceof Blob ? body.type : undefined),
          upsert: options.upsert,
        });
      },
      remove: (paths: string[]) => query({ kind: "storage", action: "remove", bucket, paths }),
    }),
  },
} as unknown as CloudHikeClient<Database>;
