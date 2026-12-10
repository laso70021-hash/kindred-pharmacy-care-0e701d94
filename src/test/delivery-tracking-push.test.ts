import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  exists: true,
  listener: null as null | ((value: string) => void),
  unlisten: vi.fn(async () => {}),
}));
vi.mock("@/lib/primary-runtime.server", () => ({
  primaryRuntime: () => ({
    isActive: async () => true,
    db: {
      begin: async (fn: any) =>
        fn(Object.assign(async () => [{ data: state.exists ? { id: "known" } : null }], {})),
      listen: async (_channel: string, listener: (value: string) => void) => {
        state.listener = listener;
        return { unlisten: state.unlisten };
      },
    },
  }),
}));
import { deliveryPushResponse } from "@/lib/delivery-tracking-push.server";
const job = "00000000-0000-0000-0000-000000000001";
afterEach(() => {
  state.exists = true;
  state.listener = null;
  state.unlisten.mockClear();
});
it("filters shipment notifications, emits no private values and unsubscribes when closed", async () => {
  const request = new Request("http://127.0.0.1:5173/api/deliveries/events?job=" + job);
  const result = await deliveryPushResponse(request);
  expect(result.status).toBe(200);
  const reader = result.body!.getReader();
  expect(new TextDecoder().decode((await reader.read()).value)).toContain("tracking-changed");
  state.listener?.(job);
  expect(new TextDecoder().decode((await reader.read()).value)).toBe(
    'data: {"type":"tracking-changed"}\n\n',
  );
  await reader.cancel();
  expect(state.unlisten).toHaveBeenCalledOnce();
});
it("rejects foreign origins, malformed identifiers and unavailable shipments", async () => {
  expect(
    (
      await deliveryPushResponse(
        new Request("http://127.0.0.1:5173/api/deliveries/events?job=" + job, {
          headers: { origin: "https://other.invalid" },
        }),
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await deliveryPushResponse(
        new Request("http://127.0.0.1:5173/api/deliveries/events?job=invalid"),
      )
    ).status,
  ).toBe(400);
  state.exists = false;
  expect(
    (
      await deliveryPushResponse(
        new Request("http://127.0.0.1:5173/api/deliveries/events?job=" + job),
      )
    ).status,
  ).toBe(404);
});
