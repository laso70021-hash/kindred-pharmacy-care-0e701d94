import { afterEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import {
  dispatchShiftReminders,
  type ReminderJob,
} from "../../supabase/functions/shift-reminders-dispatch/processor";
const secret = "fixture-secret-".repeat(4);
const config = {
  cron_secret: secret,
  resend_key: "fixture-only",
  vapid_public: "fixture-public",
  vapid_private: "fixture-private",
};
const job = (patch: Partial<ReminderJob> = {}): ReminderJob => ({
  id: "delivery",
  token: "lease",
  channel: "email",
  email: "fixture@example.test",
  userId: "employee",
  pharmacyId: "business",
  business: "Business",
  branch: "Branch",
  startsAt: "2026-12-03T08:00:00Z",
  timezone: "Africa/Nairobi",
  minutes: 60,
  subscription: { endpoint: "https://fcm.googleapis.com/fixture", keys: {} },
  ...patch,
});
const request = (body = {}) =>
  new Request("https://example.test/dispatch", {
    method: "POST",
    headers: { "x-reminder-secret": secret },
    body: JSON.stringify(body),
  });
const setup = (jobs = [job()]) => {
  vi.stubGlobal("crypto", webcrypto);
  return {
    rpc: vi.fn(async (name: string): Promise<unknown> =>
      name === "get_shift_start_delivery_config"
        ? config
        : name === "claim_shift_start_deliveries"
          ? jobs
          : name === "shift_start_delivery_is_current"
            ? true
            : null,
    ),
    fetch: vi.fn().mockResolvedValue(new Response("{}", { status: 200 })),
    sendPush: vi.fn().mockResolvedValue({}),
  };
};
afterEach(() => vi.unstubAllGlobals());
it("rejects unauthenticated calls without claiming jobs or contacting providers", async () => {
  const deps = setup();
  const response = await dispatchShiftReminders(
    new Request("https://example.test", { method: "POST" }),
    deps,
  );
  expect(response.status).toBe(401);
  expect(deps.rpc).not.toHaveBeenCalled();
  expect(deps.fetch).not.toHaveBeenCalled();
});
it("dry-run checks readiness without creating jobs or sending real notifications", async () => {
  const deps = setup();
  expect(
    await (await dispatchShiftReminders(request({ dryRun: true }), deps)).json(),
  ).toMatchObject({ ready: true, stages: [60, 30] });
  expect(deps.rpc).toHaveBeenCalledTimes(1);
  expect(deps.fetch).not.toHaveBeenCalled();
  expect(deps.sendPush).not.toHaveBeenCalled();
});
it("delivers both channels with stable email keys and a deduplicating push tag", async () => {
  const deps = setup([job(), job({ id: "push-job", channel: "push", minutes: 30 })]);
  expect(await (await dispatchShiftReminders(request(), deps)).json()).toEqual({
    sent: 2,
    failed: 0,
  });
  expect(deps.fetch.mock.calls[0]?.[1].headers["Idempotency-Key"]).toBe("shift-start-delivery");
  expect(JSON.parse(deps.sendPush.mock.calls[0]?.[1])).toMatchObject({
    userId: "employee",
    tag: "shift-start-push-job",
  });
  expect(deps.rpc).toHaveBeenCalledWith(
    "finish_shift_start_delivery",
    expect.objectContaining({ _token: "lease", _sent: true }),
  );
});
it("keeps provider failures independent and retires expired devices", async () => {
  const deps = setup([job(), job({ channel: "push" })]);
  deps.sendPush.mockRejectedValue({ statusCode: 410 });
  expect(await (await dispatchShiftReminders(request(), deps)).json()).toEqual({
    sent: 1,
    failed: 1,
  });
  expect(deps.rpc).toHaveBeenCalledWith(
    "finish_shift_start_delivery",
    expect.objectContaining({ _expired: true, _sent: false }),
  );
});
it("rechecks revoked assignments before sending and blocks arbitrary push destinations", async () => {
  const deps = setup();
  deps.rpc.mockImplementation(async (name) =>
    name === "get_shift_start_delivery_config"
      ? config
      : name === "claim_shift_start_deliveries"
        ? [job()]
        : false,
  );
  expect(await (await dispatchShiftReminders(request(), deps)).json()).toEqual({
    sent: 0,
    failed: 1,
  });
  expect(deps.fetch).not.toHaveBeenCalled();
  const unsafe = setup([
    job({ channel: "push", subscription: { endpoint: "https://127.0.0.1/private" } }),
  ]);
  expect(await (await dispatchShiftReminders(request(), unsafe)).json()).toEqual({
    sent: 0,
    failed: 1,
  });
  expect(unsafe.sendPush).not.toHaveBeenCalled();
});
