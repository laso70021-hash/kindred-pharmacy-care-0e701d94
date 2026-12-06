import { afterEach, describe, expect, it, vi } from "vitest";
import { performanceRoute, validPerformanceSample } from "@/lib/performance";
import { receivePerformance } from "@/routes/api/performance";
import { observeRequest } from "@/lib/performance.server";
afterEach(() => vi.restoreAllMocks());
const request = (value: unknown, origin = "https://app.example") =>
  new Request("https://app.example/api/performance", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(value),
  });
describe("private performance monitoring", () => {
  it("strips identity-bearing routes and rejects arbitrary fields", () => {
    expect(performanceRoute("/track/private-token")).toBe("/track/:id");
    expect(performanceRoute("/customers/123")).toBe("/other");
    expect(
      validPerformanceSample({ name: "LCP", value: 1400, route: "/pharmacy", business: "secret" }),
    ).toBe(false);
    expect(
      validPerformanceSample({ name: "LCP", value: 1400, route: "/pharmacy?token=secret" }),
    ).toBe(false);
    expect(validPerformanceSample({ name: "LCP", value: NaN, route: "/" })).toBe(false);
  });
  it("logs only validated metrics and rejects cross-origin, oversized and private payloads", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(
      (await receivePerformance(request({ name: "CLS", value: 0.02, route: "/pharmacy" }))).status,
    ).toBe(204);
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ type: "web-vital", name: "CLS", value: 0.02, route: "/pharmacy" }),
    );
    log.mockClear();
    expect(
      (await receivePerformance(request({ name: "LCP", value: 1, route: "/", token: "private" })))
        .status,
    ).toBe(400);
    expect(
      (
        await receivePerformance(
          request({ name: "LCP", value: 1, route: "/" }, "https://other.example"),
        )
      ).status,
    ).toBe(403);
    expect((await receivePerformance(request("x".repeat(3000)))).status).toBe(413);
    expect(log).not.toHaveBeenCalled();
  });
  it("adds timing without buffering streamed bodies or altering auth/cache headers", async () => {
    const response = await observeRequest(
      new Request("https://app.example/pharmacy?id=private"),
      async () =>
        new Response("stream", {
          status: 200,
          headers: { "cache-control": "no-store", "set-cookie": "session=example; HttpOnly" },
        }),
    );
    expect(response.headers.get("server-timing")).toMatch(/app;dur=/);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(await response.text()).toBe("stream");
  });
});
