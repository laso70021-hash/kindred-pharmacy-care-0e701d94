import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { IDBFactory } from "fake-indexeddb";
import { expect, it, vi } from "vitest";
const source = readFileSync("public/shift-push-worker.js", "utf8");
function setup() {
  const events = new Map<string, (event: unknown) => void>();
  const show = vi.fn().mockResolvedValue(undefined),
    open = vi.fn();
  const context = createContext({
    indexedDB: new IDBFactory(),
    URL,
    self: {
      addEventListener: (name: string, handler: (event: unknown) => void) =>
        events.set(name, handler),
      location: { origin: "https://app.example.test" },
      registration: { showNotification: show },
      clients: { matchAll: async () => [], openWindow: open },
    },
  });
  runInContext(source, context);
  const dispatch = async (name: string, event: object) => {
    const pending: Promise<unknown>[] = [];
    events.get(name)!({ ...event, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  };
  return { dispatch, show, open };
}
it("shows only the active account’s notifications and opens the schedule on this origin", async () => {
  const t = setup();
  await t.dispatch("message", {
    source: { url: "https://app.example.test/pharmacy" },
    data: { type: "SHIFT_PUSH_ACCOUNT", userId: "employee" },
  });
  const payload = {
    userId: "employee",
    title: "Upcoming shift",
    body: "Starts at 08:00",
    tag: "stable-tag",
    url: "https://www.afyadawa.co.tz/pharmacy?id=business#shifts/schedule",
  };
  await t.dispatch("push", { data: { json: () => payload } });
  expect(t.show).toHaveBeenCalledWith(
    "Upcoming shift",
    expect.objectContaining({
      tag: "stable-tag",
      renotify: false,
      data: { url: "https://app.example.test/pharmacy?id=business#shifts/schedule" },
    }),
  );
  await t.dispatch("message", {
    source: { url: "https://app.example.test/auth" },
    data: { type: "SHIFT_PUSH_ACCOUNT", userId: null },
  });
  await t.dispatch("push", { data: { json: () => payload } });
  expect(t.show).toHaveBeenCalledTimes(1);
});
it("does not display another account’s payload or navigate to arbitrary pages", async () => {
  const t = setup();
  await t.dispatch("message", {
    source: { url: "https://app.example.test/pharmacy" },
    data: { type: "SHIFT_PUSH_ACCOUNT", userId: "new-account" },
  });
  await t.dispatch("push", { data: { json: () => ({ userId: "old-account", url: "/pharmacy" }) } });
  expect(t.show).not.toHaveBeenCalled();
  await t.dispatch("notificationclick", {
    notification: { close: vi.fn(), data: { url: "https://elsewhere.example/private" } },
  });
  expect(t.open).not.toHaveBeenCalled();
});
