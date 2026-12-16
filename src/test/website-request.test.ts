// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { canonicalWebsiteRequest } from "@/lib/website-request.server";
import { readBody } from "@/lib/primary-auth-handler.server";

const site = "https://www.afyadawa.co.tz";
const internal = "http://www.afyadawa.co.tz";
beforeEach(() => {
  vi.stubEnv("CLOUDHIKE_AUTH_ORIGIN", site);
  vi.stubEnv("AFYADAWA_HOSTINGER_HTTPS", "1");
  vi.stubEnv("AFYADAWA_PREVIEW_HOST", "preview.hostingersite.com");
});
afterEach(() => vi.unstubAllEnvs());

it("sends localhost page navigation to the configured local cookie origin", () => {
  vi.stubEnv("CLOUDHIKE_AUTH_DEVELOPMENT", "1");
  vi.stubEnv("CLOUDHIKE_AUTH_ORIGIN", "http://127.0.0.1:5173");
  const res = canonicalWebsiteRequest(new Request("http://localhost:5173/auth?mode=signup"));
  expect(res).toBeInstanceOf(Response);
  expect(res.headers.get("location")).toBe("http://127.0.0.1:5173/auth?mode=signup");
});

it.each(["https://afyadawa.co.tz", "http://preview.hostingersite.com"])(
  "redirects pages on %s without letting the path change the destination",
  (base) => {
    const res = canonicalWebsiteRequest(new Request(base + "//other.invalid/auth?a=1"));
    expect(res.headers.get("location")).toBe(site + "//other.invalid/auth?a=1");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const api = new Request(base + "/api/cloudhike-auth");
    const post = new Request(base + "/auth", { method: "POST" });
    expect(canonicalWebsiteRequest(api)).toBe(api);
    expect(canonicalWebsiteRequest(post)).toBe(post);
  },
);

it("restores HTTPS for same-origin JSON without changing the host or losing the body", async () => {
  const req = new Request(internal + "/api/cloudhike-auth", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: site,
      "x-forwarded-proto": "https",
      "x-forwarded-host": "other.invalid",
    },
    body: JSON.stringify({ action: "test" }),
  });
  const result = canonicalWebsiteRequest(req);
  expect(result.url).toBe(site + "/api/cloudhike-auth");
  await expect(readBody(result as Request)).resolves.toEqual({ action: "test" });
});

it.each([
  [internal, "http", "1"],
  [internal, "https,http", "1"],
  [internal, "https", "0"],
  [internal + ":8080", "https", "1"],
  [internal + ".other.invalid", "https", "1"],
  ["http://tenant.afyadawa.co.tz", "https", "1"],
])("leaves %s unchanged for forwarded protocol %s and proxy flag %s", (host, proto, flag) => {
  vi.stubEnv("AFYADAWA_HOSTINGER_HTTPS", flag);
  const req = new Request(host + "/api/cloudhike-auth", {
    headers: { "x-forwarded-proto": proto },
  });
  expect(canonicalWebsiteRequest(req)).toBe(req);
});
