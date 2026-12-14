import { afterEach, expect, it, vi } from "vitest";
it("sends scoped queries and private uploads through same-origin CloudHike sessions", async () => {
  const fetch = vi.fn(async (input: RequestInfo | URL) =>
    input === "/api/cloudhike-auth"
      ? Response.json({
          user: { id: "native-user", email: "native@example.invalid" },
          csrf: "native-csrf",
        })
      : Response.json({ data: [], error: null }),
  );
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  await cloudhike.from("sales").select("id").eq("pharmacy_id", "tenant").range(0, 1);
  await cloudhike.storage
    .from("product-images")
    .upload("tenant/photo", new Uint8Array([1, 2, 3]), { contentType: "image/png" });
  expect(fetch.mock.calls.map((call) => call[0])).toEqual([
    "/api/cloudhike-auth",
    "/api/cloudhike-workspace",
    "/api/cloudhike-workspace",
  ]);
  const calls = fetch.mock.calls as unknown as [string, RequestInit][];
  for (const [, options] of calls.slice(1)) {
    expect(options.method).toBe("POST");
    expect(options.headers).toMatchObject({ "x-afyadawa-csrf": "native-csrf" });
    expect(options.headers).not.toHaveProperty("Authorization");
  }
  expect(JSON.parse(String(calls[1]?.[1].body))).toMatchObject({
    table: "sales",
    filters: [{ column: "pharmacy_id", op: "eq", value: "tenant" }],
  });
  expect(JSON.parse(String(calls[2]?.[1].body))).toMatchObject({
    kind: "storage",
    bucket: "product-images",
    path: "tenant/photo",
    action: "upload",
    base64: "AQID",
  });
});
afterEach(() => {
  history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  vi.resetModules();
});
it("bounds workspace reads without applying a read timeout to writes", async () => {
  const fetch = vi.fn(async (input: RequestInfo | URL, _options?: RequestInit) =>
    input === "/api/cloudhike-auth"
      ? Response.json({ user: { id: "owner", email: "test@example.invalid" }, csrf: "csrf" })
      : Response.json({ data: {}, error: null }),
  );
  vi.stubGlobal("fetch", fetch);
  const { cloudhike, readActiveWorkspace } = await import("@/lib/cloudhike-browser-client");
  await cloudhike.rpc("business_access_snapshot", { _pharmacy: "tenant" });
  await cloudhike.rpc("enterprise_configuration", { _business: "tenant" });
  await cloudhike.from("pharmacies").update({ name: "Test" }).eq("id", "tenant");
  expect(fetch.mock.calls[1]?.[1]?.signal).toBeDefined();
  expect(fetch.mock.calls[2]?.[1]?.signal).toBeDefined();
  expect(fetch.mock.calls[3]?.[1]?.signal).toBeUndefined();
  await readActiveWorkspace("tenant", null);
  expect(fetch.mock.calls[4]?.[1]?.signal).toBeDefined();
  expect(JSON.parse(String(fetch.mock.calls[4]?.[1]?.body))).toMatchObject({
    kind: "workspace", args: { id: "tenant", host: null },
  });
});
it("shares concurrent permission reads but rechecks after they finish", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let reads = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/cloudhike-auth") return Response.json({user:{id:"staff",email:"staff@example.invalid"},csrf:"csrf"});
    reads++;
    await gate;
    return Response.json({data:true,error:null});
  }));
  const {cloudhike} = await import("@/lib/cloudhike-browser-client");
  await cloudhike.auth.getSession();
  const args = {_pharmacy:"tenant",_branch:null,_permission:"sales.history",_write:false};
  const first = cloudhike.rpc("has_business_permission",args);
  const second = cloudhike.rpc("has_business_permission",args);
  await vi.waitFor(()=>expect(reads).toBe(1));
  release();
  expect((await first).data).toBe(true);
  expect((await second).data).toBe(true);
  await cloudhike.rpc("has_business_permission",args);
  expect(reads).toBe(2);
});
it('recovers one transient session outage while sharing the verified result across startup callers', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({code:'AUTH_UNAVAILABLE',error:'Temporarily unavailable'},{status:503}))
    .mockResolvedValueOnce(Response.json({user:{id:'verified-user',email:'test@example.invalid'},csrf:'verified-csrf'}));
  vi.stubGlobal('fetch',fetch);
  const {cloudhike}=await import('@/lib/cloudhike-browser-client');
  const [a,b]=await Promise.all([cloudhike.auth.getSession(),cloudhike.auth.getUser()]);
  expect(a.error).toBeNull();expect(a.data.session?.user.id).toBe('verified-user');
  expect(b.error).toBeNull();expect(b.data.user?.id).toBe('verified-user');
  expect(fetch).toHaveBeenCalledTimes(2);
});
it.each(['AUTH_ORIGIN_MISMATCH','MIGRATION_NOT_ACTIVATED'])('does not retry a persistent configuration rejection: %s',async code=>{
  const fetch=vi.fn(async()=>Response.json({code,error:'Configuration unavailable'},{status:503}));
  vi.stubGlobal('fetch',fetch);
  const {cloudhike}=await import('@/lib/cloudhike-browser-client');
  expect((await cloudhike.auth.getSession()).error).toMatchObject({code});
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('does not replay a password submission when the backend reports a transient failure',async()=>{
  const fetch=vi.fn(async()=>Response.json({code:'AUTH_UNAVAILABLE',error:'Temporarily unavailable'},{status:503}));
  vi.stubGlobal('fetch',fetch);
  const {cloudhike}=await import('@/lib/cloudhike-browser-client');
  expect((await cloudhike.auth.signInWithPassword({email:'test@example.invalid',password:'test-only'})).error).toMatchObject({code:'AUTH_UNAVAILABLE'});
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("exchanges a managed Google callback once and clears the provider token before the request", async () => {
  history.replaceState(
    null,
    "",
    "/auth?native_google=flow-state#token=provider-secret.sig%2B%2F%3D",
  );
  const fetch = vi.fn(async (_input: RequestInfo | URL, options?: RequestInit) => {
    expect(location.hash).toBe("");
    expect(location.search).toBe("");
    expect(JSON.parse(String(options?.body))).toEqual({
      action: "cloudhike_google",
      state: "flow-state",
      token: "provider-secret.sig+/=",
    });
    return Response.json({
      user: { id: "existing-user", email: "owner@example.invalid" },
      csrf: "native-csrf",
      method: "google",
    });
  });
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const [a, b] = await Promise.all([cloudhike.auth.getSession(), cloudhike.auth.getSession()]);
  expect(a.data.session?.user.id).toBe("existing-user");
  expect(b.data.session?.user.id).toBe("existing-user");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem("token")).toBeNull();
});
it("shares concurrent session hydration without caching future authentication checks", async () => {
  let finish: () => void = () => {};
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const fetch = vi.fn(async () => {
    await wait;
    return Response.json({
      user: { id: "test-user", email: "test@example.invalid" },
      csrf: "test-csrf",
      method: "password",
    });
  });
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const a = cloudhike.auth.getSession(),
    b = cloudhike.auth.getSession();
  expect(fetch).toHaveBeenCalledTimes(1);
  finish();
  expect((await a).data.session?.user.id).toBe("test-user");
  expect((await b).data.session?.user.id).toBe("test-user");
  await cloudhike.auth.getSession();
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("returns to the existing cookie session after a provider cancellation without exchanging a token", async () => {
  history.replaceState(
    null,
    "",
    "/auth?native_google=cancelled#token=do-not-exchange&error=access_denied",
  );
  const fetch = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) => {
    expect(options?.method).not.toBe("POST");
    expect(location.hash).toBe("");
    expect(location.search).toBe("");
    return Response.json({
      user: { id: "existing", email: "existing@example.invalid" },
      csrf: "existing-csrf",
    });
  });
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const result = await cloudhike.auth.getSession();
  expect(result.error).toBeNull();
  expect(result.data.session?.user.id).toBe("existing");
  expect(fetch).toHaveBeenCalledTimes(1);
});
it("keeps a cancelled Google login on the sign-in screen instead of reporting a startup outage", async () => {
  history.replaceState(null, "", "/auth?native_google=cancelled#error=access_denied");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ code: "INVALID_SESSION", error: "Signed out" }, { status: 401 }),
    ),
  );
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const result = await cloudhike.auth.getSession();
  expect(result.error).toBeNull();
  expect(result.data.session).toBeNull();
  expect(location.hash).toBe("");
  expect(location.search).toBe("");
});
it.each([
  { error: "Check your account and try again." },
  { message: "Check your account and try again." },
])("preserves rejected password messages as errors for the sign-in form: %j", async (payload) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ code: "AUTH_REJECTED", ...payload }, { status: 401 })),
  );
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const result = await cloudhike.auth.signInWithPassword({
    email: "user@example.invalid",
    password: "test-only",
  });
  expect(result.error).toBeInstanceOf(Error);
  expect(result.error).toMatchObject({
    message: "Check your account and try again.",
    code: "AUTH_REJECTED",
  });
  expect(result.data.session).toBeNull();
});
it("uses the verified login response without a second session or scope request", async () => {
  const fetch = vi.fn(async (_input: RequestInfo | URL, _options?: RequestInit) =>
    Response.json({
      user: { id: "signed-in-user", email: "test@example.invalid" },
      csrf: "verified-csrf",
    }),
  );
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const result = await cloudhike.auth.signInWithPassword({
    email: "test@example.invalid",
    password: "test-only",
  });
  expect(result.error).toBeNull();
  expect(result.data.session?.user.id).toBe("signed-in-user");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0]?.[0]).toBe("/api/cloudhike-auth");
});

it("does not report a sign-out when the initial session read fails", async () => {
  const fetch = vi.fn(async () => {
    throw new TypeError("Failed to fetch");
  });
  vi.stubGlobal("fetch", fetch);
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const listener = vi.fn();
  const subscription = cloudhike.auth.onAuthStateChange(listener);
  const result = await cloudhike.auth.getSession();
  await Promise.resolve();
  expect(result.error).toBeTruthy();
  expect(listener).not.toHaveBeenCalled();
  subscription.data.subscription.unsubscribe();
});
it("reports a verified expired session as signed out", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ error: "Expired" }, { status: 401 })),
  );
  const { cloudhike } = await import("@/lib/cloudhike-browser-client");
  const listener = vi.fn();
  const subscription = cloudhike.auth.onAuthStateChange(listener);
  await cloudhike.auth.getSession();
  await Promise.resolve();
  expect(listener).toHaveBeenCalledWith("INITIAL_SESSION", null);
  subscription.data.subscription.unsubscribe();
});
