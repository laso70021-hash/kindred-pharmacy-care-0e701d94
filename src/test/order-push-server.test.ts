import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/cloudhike-query.server", () => ({ executeCloudQuery: state.query }));
vi.mock("@/lib/primary-auth-handler.server", () => ({ primarySessionToken: () => "cookie-token" }));
import { orderPushResponse } from "@/lib/order-push.server";
const supplier = "11111111-1111-4111-8111-111111111111",
  warehouse = "22222222-2222-4222-8222-222222222222";
function setup() {
  state.query.mockResolvedValue({ data: [], error: null });
  let notify: (payload: string) => void = () => {};
  const unlisten = vi.fn().mockResolvedValue(undefined),
    authenticate = vi.fn().mockResolvedValue({ id: "staff" }),
    listen = vi.fn(async (_channel: string, fn: typeof notify) => {
      notify = fn;
      return { unlisten };
    });
  const ctx = {
    actor: { id: "staff" },
    runtime: { db: { listen }, sessions: { authenticate } },
  } as any;
  const request = new Request(
    `http://localhost/api/orders/events?supplier=${supplier}&warehouse=${warehouse}`,
  );
  return { ctx, request, unlisten, authenticate, listen, notify: (p: string) => notify(p) };
}
afterEach(() => {
  vi.clearAllMocks();
});
it("pushes only authorized tenant invalidations and removes the listener on disconnect", async () => {
  const s = setup(),
    r = await orderPushResponse(s.request, s.ctx),
    reader = r.body!.getReader(),
    decode = new TextDecoder();
  expect(r.headers.get("content-type")).toBe("text/event-stream");
  expect(decode.decode((await reader.read()).value)).toContain("ready");
  const checks = s.authenticate.mock.calls.length;
  s.notify("another-tenant");
  expect(s.authenticate).toHaveBeenCalledTimes(checks);
  s.notify(supplier);
  const message = decode.decode((await reader.read()).value);
  expect(message).toContain("orders-changed");
  expect(message).not.toContain(supplier);
  expect(message).not.toContain("customer");
  expect(s.authenticate.mock.calls.length).toBeGreaterThan(checks);
  await reader.cancel();
  expect(s.unlisten).toHaveBeenCalledOnce();
});
it("does not subscribe when the native session or branch permission is denied", async () => {
  const s = setup();
  state.query.mockResolvedValue({ data: null, error: { message: "denied" } });
  const r = await orderPushResponse(s.request, s.ctx);
  expect(r.status).toBe(403);
  expect(s.listen).not.toHaveBeenCalled();
});
it("closes a live stream when order access is revoked", async () => {
  const s = setup(),
    r = await orderPushResponse(s.request, s.ctx),
    reader = r.body!.getReader();
  await reader.read();
  state.query.mockResolvedValue({ data: null, error: { message: "revoked" } });
  s.notify(supplier);
  expect((await reader.read()).done).toBe(true);
  expect(s.unlisten).toHaveBeenCalledOnce();
});
it("rejects another origin before opening a subscription", async () => {
  const s = setup(),
    r = await orderPushResponse(
      new Request(s.request, { headers: { origin: "https://elsewhere.invalid" } }),
      s.ctx,
    );
  expect(r.status).toBe(403);
  expect(s.listen).not.toHaveBeenCalled();
});
