import { reportPerformance } from "./performance-browser";
import { createCloudhikeDataClient } from "./cloudhike-query-client";
import { authStartupRead } from "./auth-startup";
import { startLoginTiming, loginTiming } from "./local-login-timing";
import { setNativeBootstrap } from "./native-auth-bootstrap";
// CloudHike native backend client.
// Every operation uses an HTTP-only application session.
import type { CloudHikeClient, Session, User, AuthChangeEvent } from "@/lib/cloudhike-client.types";
import type { Database } from "@/lib/cloudhike-database.types";
import type { CloudQuery } from "./cloudhike-query.server";
let csrf = "",
  session: Session | null = null;
const listeners = new Set<(event: AuthChangeEvent, session: Session | null) => void>();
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
        : { cache: "no-store", signal: AbortSignal.timeout(20000) },
    );
    const value = await response.json();
    if (!response.ok) {
      const message =
        typeof value?.error === "string"
          ? value.error
          : typeof value?.message === "string"
            ? value.message
            : "Sign-in could not be verified.";
      const error = Object.assign(new Error(message), {
        code: typeof value?.code === "string" ? value.code : "AUTH_REJECTED",
      });
      if (response.status === 401) return { data: null, error };
      throw error;
    }
    return { data: value, error: null };
  };
  // Retire a stalled read even if a transport ignores its abort signal. The next
  // attempt gets a new request; uncertain account mutations are never replayed.
  return action ? request() : authStartupRead(request(), 20000);
}
let currentRequest: Promise<Session | null> | null = null;
function current(): Promise<Session | null> {
  if (!currentRequest)
    currentRequest = loadCurrent().finally(() => {
      currentRequest = null;
    });
  return currentRequest;
}
async function loadCurrent() {
  const callback = new URL(location.href);
  if (callback.searchParams.has("native_google")) {
    const state = callback.searchParams.get("native_google");
    const fragment = new URLSearchParams(callback.hash.slice(1));
    const token = fragment.get("token");
    callback.searchParams.delete("native_google");
    callback.hash = "";
    history.replaceState(null, "", callback.pathname + callback.search);
    if (!token || fragment.has("error")) {
      // CloudHike returns provider cancellations/errors in the fragment. Restore
      // the cookie session instead of treating this as a workspace outage.
      const existing = await authCall();
      return applySession(existing.data);
    }
    const result = await authCall({ action: "cloudhike_google", state, token });
    if (result.error) throw result.error;
    return applySession(result.data);
  }
  const verification = new URLSearchParams(location.hash.slice(1)).get("native_verify");
  if (verification) {
    const result = await authCall({ action: "verify_email", token: verification });
    if (result.error) throw result.error;
    history.replaceState(null, "", location.pathname + location.search);
    return applySession(result.data);
  }
  const r = await authCall();
  return applySession(r.data);
}
function applySession(
  data: {
    user: { id: string; email: string };
    csrf: string;
    method?: string;
    bootstrap?: Parameters<typeof setNativeBootstrap>[1];
  } | null,
) {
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
async function query(input: CloudQuery | Record<string, unknown>) {
  const began = performance.now();
  try {
    if (!csrf) await current();
    const r = await fetch("/api/cloudhike-workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-afyadawa-csrf": csrf },
      body: JSON.stringify(input),
      ...(input.kind === "table" && input.operation === "SELECT"
        ? { signal: AbortSignal.timeout(25000) }
        : {}),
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
      await authCall({ action: "logout", global: options?.scope === "global" });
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
