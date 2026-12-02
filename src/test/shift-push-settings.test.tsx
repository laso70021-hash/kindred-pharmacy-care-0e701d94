import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ShiftPushSettings } from "@/components/workspace/ShiftPushSettings";
const mock = vi.hoisted(() => ({
  publicKey: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  register: vi.fn(),
  sync: vi.fn(),
  permission: vi.fn(),
  unsubscribe: vi.fn(),
  current: vi.fn(),
}));
vi.mock("@/lib/pharmacy-service", () => ({
  ShiftPushService: { publicKey: mock.publicKey, save: mock.save, remove: mock.remove },
}));
vi.mock("@/lib/shift-push-browser", () => ({
  supportsShiftPush: () => true,
  SHIFT_PUSH_OWNER: "owner",
  SHIFT_PUSH_SCOPE: "/push-notifications/",
  registerShiftPushWorker: mock.register,
  syncShiftPushAccount: mock.sync,
  vapidBytes: () => new Uint8Array(65),
}));
const subscription = {
  endpoint: "https://fcm.googleapis.com/fixture",
  toJSON: () => ({
    endpoint: "https://fcm.googleapis.com/fixture",
    keys: { p256dh: "fixture", auth: "fixture" },
  }),
  unsubscribe: mock.unsubscribe,
};
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.stubGlobal("Notification", { permission: "default", requestPermission: mock.permission });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => ({ pushManager: { getSubscription: mock.current } }) },
  });
  mock.current.mockResolvedValue(null);
  mock.permission.mockResolvedValue("granted");
  mock.publicKey.mockResolvedValue("public");
  mock.save.mockResolvedValue(undefined);
  mock.unsubscribe.mockResolvedValue(true);
  mock.register.mockResolvedValue({
    pushManager: { getSubscription: async () => null, subscribe: async () => subscription },
  });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});
it("requests permission only on explicit enable and saves the native browser subscription", async () => {
  render(<ShiftPushSettings userId="employee" />);
  expect(mock.permission).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Enable shift push reminders" }));
  await screen.findByRole("button", { name: "Disable shift push on this device" });
  expect(mock.permission).toHaveBeenCalledOnce();
  expect(mock.save).toHaveBeenCalledWith(subscription.toJSON());
  expect(localStorage.getItem("owner")).toBe("employee");
  expect(mock.sync).toHaveBeenCalledWith("employee");
});
it("shows permission denial without creating a subscription", async () => {
  mock.permission.mockResolvedValue("denied");
  render(<ShiftPushSettings userId="employee" />);
  fireEvent.click(screen.getByRole("button", { name: "Enable shift push reminders" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Allow notifications");
  expect(mock.register).not.toHaveBeenCalled();
  expect(mock.save).not.toHaveBeenCalled();
});
it("invalidates a previous account’s device before enabling a new account", async () => {
  localStorage.setItem("owner", "another-account");
  mock.current.mockResolvedValue(subscription);
  render(<ShiftPushSettings userId="employee" />);
  await waitFor(() => expect(mock.unsubscribe).toHaveBeenCalledOnce());
  expect(localStorage.getItem("owner")).toBeNull();
  expect(mock.remove).not.toHaveBeenCalled();
});

it("automatically verifies and enables push when permission was already granted", async () => {
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: mock.permission });
  render(<ShiftPushSettings userId="employee" />);
  expect(await screen.findByRole("status")).toHaveTextContent("Push notifications enabled");
  expect(mock.permission).not.toHaveBeenCalled();
  expect(mock.save).toHaveBeenCalledWith(subscription.toJSON());
});
it("respects a device opt-out and never pretends a rejected subscription is enabled", async () => {
  vi.stubGlobal("Notification", { permission: "granted", requestPermission: mock.permission });
  localStorage.setItem("afyadawa:shift-push-disabled:employee", "true");
  const view = render(<ShiftPushSettings userId="employee" />);
  await waitFor(() => expect(mock.sync).toHaveBeenCalled());
  expect(mock.publicKey).not.toHaveBeenCalled();
  view.unmount();
  localStorage.clear();
  mock.save.mockRejectedValueOnce(new Error("Unsupported push service"));
  render(<ShiftPushSettings userId="employee" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Unsupported push service");
  expect(screen.queryByText("Push notifications enabled")).toBeNull();
  expect(mock.unsubscribe).toHaveBeenCalled();
});
