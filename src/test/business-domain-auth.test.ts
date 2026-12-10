import { beforeEach, expect, it, vi } from "vitest";
import { CloudhikeAuthError } from "@/lib/cloudhike-auth.server";
const f = vi.hoisted(() => ({
  resolve: vi.fn(),
  authorize: vi.fn(),
  consume: vi.fn(),
  transfer: vi.fn(),
  verifiedLink: vi.fn(),
  authenticate: vi.fn(),
  bootstrap: vi.fn(),
}));
vi.mock("@/lib/primary-runtime.server", () => ({
  primaryRuntime: () => ({
    origin: "https://www.afyadawa.co.tz",
    businessSlug: "issa",
    ensureBusinessHost: f.resolve,
    isActive: async () => true,
    businesses: { authorize: f.authorize, consume: f.consume, transfer: f.transfer },
    sessions: { verifiedLink: f.verifiedLink, authenticate: f.authenticate },
    permissions: { bootstrap: f.bootstrap },
  }),
}));
import { handlePrimaryAuth } from "@/lib/primary-auth-handler.server";
const state = "N".repeat(43),
  token = "T".repeat(43);
function request(
  body: Record<string, unknown>,
  cookie = "",
  origin = "https://issa.afyadawa.co.tz",
) {
  return new Request("https://issa.afyadawa.co.tz/api/cloudhike-auth", {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      cookie,
      "x-afyadawa-csrf": "C".repeat(43),
    },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  f.resolve.mockResolvedValue({ id: "business-id" });
  f.authorize.mockResolvedValue({ id: "business-id" });
  f.consume.mockResolvedValue({ id: "user-id", version: "v1" });
  f.verifiedLink.mockResolvedValue({
    user: { id: "user-id", email: "fixture@example.invalid" },
    token: "S".repeat(43),
    csrf: "C".repeat(43),
  });
  f.authenticate.mockResolvedValue({ id: "user-id" });
  f.bootstrap.mockResolvedValue({ roles: [] });
});
it("establishes a secure host-only receiving-browser nonce before redirecting to the canonical login", async () => {
  const response = await handlePrimaryAuth(request({ action: "business_start" })),
    body = await response.json();
  expect(response.status).toBe(200);
  expect(body.url).toMatch(/^https:\/\/www.afyadawa.co.tz\/auth\?workspace=issa&business_state=/);
  const cookie = response.headers.get("set-cookie");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(cookie).not.toContain("Domain=");
});
it.each([
  "",
  "afyadawa_business_binding=" + "X".repeat(43),
  "afyadawa_business_binding=" + state + "; afyadawa_business_binding=" + state,
])("refuses a missing, wrong or ambiguous browser binding", async (cookie) => {
  const response = await handlePrimaryAuth(
    request({ action: "business_login", token, state }, cookie),
  );
  expect(response.status).toBe(401);
  expect(f.consume).not.toHaveBeenCalled();
  expect(f.verifiedLink).not.toHaveBeenCalled();
});
it("rechecks membership before issuing a host-only session and clears the binding", async () => {
  const response = await handlePrimaryAuth(
    request({ action: "business_login", token, state }, "afyadawa_business_binding=" + state),
  );
  expect(response.status).toBe(200);
  expect(f.consume).toHaveBeenCalledWith(token, "issa", state);
  expect(f.authorize).toHaveBeenCalledWith({ id: "user-id", version: "v1" }, "issa");
  expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(response.headers.get("set-cookie")).not.toContain("Domain=");
});
it("refuses a previously permitted user after business access is revoked", async () => {
  f.authorize.mockRejectedValue(new CloudhikeAuthError(403, "BUSINESS_ADDRESS_ACCESS_DENIED"));
  const response = await handlePrimaryAuth(
    request({ action: "business_login", token, state }, "afyadawa_business_binding=" + state),
  );
  expect(response.status).toBe(403);
  expect(f.verifiedLink).not.toHaveBeenCalled();
});
it("requires same-origin JSON even for the nonce initialization", async () => {
  const response = await handlePrimaryAuth(
    request({ action: "business_start" }, "", "https://other.afyadawa.co.tz"),
  );
  expect(response.status).toBe(403);
});
it("does not initialize authentication on an unregistered host", async () => {
  f.resolve.mockRejectedValue(new CloudhikeAuthError(404, "BUSINESS_ADDRESS_NOT_FOUND"));
  const response = await handlePrimaryAuth(request({ action: "business_start" }));
  expect(response.status).toBe(404);
});
