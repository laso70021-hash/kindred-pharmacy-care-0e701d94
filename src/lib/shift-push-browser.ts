export const SHIFT_PUSH_SCOPE = "/push-notifications/";
export const SHIFT_PUSH_OWNER = "afyadawa:shift-push-owner";
export const SHIFT_PUSH_OPT_OUT = "afyadawa:shift-push-opt-out";
export function supportsShiftPush() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
export async function syncShiftPushAccount(userId: string | null) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration(SHIFT_PUSH_SCOPE);
    registration?.active?.postMessage({ type: "SHIFT_PUSH_ACCOUNT", userId });
  } catch {
    /* Account state cannot interfere with sign-in or sign-out. */
  }
}
export async function registerShiftPushWorker() {
  const registration = await navigator.serviceWorker.register("/shift-push-worker.js", {
    scope: SHIFT_PUSH_SCOPE,
  });
  if (registration.active) return registration;
  const worker = registration.installing ?? registration.waiting;
  if (!worker) throw new Error("Push worker could not start. Reload and retry.");
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      worker.removeEventListener("statechange", changed);
      reject(new Error("Push worker activation timed out."));
    }, 15000);
    const changed = () => {
      if (worker.state === "activated" || worker.state === "redundant") {
        clearTimeout(timeout);
        worker.removeEventListener("statechange", changed);
        if (worker.state === "activated") resolve();
        else reject(new Error("Push worker activation failed."));
      }
    };
    worker.addEventListener("statechange", changed);
    changed();
  });
  return registration;
}
export function vapidBytes(key: string) {
  const value = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (key.length % 4)) % 4),
  );
  return Uint8Array.from(value, (char) => char.charCodeAt(0));
}
export async function ensureAutoShiftPush(
  userId: string,
  service: {
    publicKey: () => Promise<string>;
    save: (subscription: PushSubscriptionJSON) => Promise<void>;
  },
) {
  if (!supportsShiftPush() || Notification.permission !== "granted") return false;
  if (localStorage.getItem(SHIFT_PUSH_OPT_OUT) === userId) return false;
  try {
    const registration = await registerShiftPushWorker();
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && localStorage.getItem(SHIFT_PUSH_OWNER) !== userId) {
      await subscription.unsubscribe();
      localStorage.removeItem(SHIFT_PUSH_OWNER);
      subscription = null;
    }
    if (!subscription) {
      const key = await service.publicKey();
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidBytes(key),
      });
      try {
        await service.save(subscription.toJSON());
      } catch (cause) {
        await subscription.unsubscribe();
        throw cause;
      }
    }
    localStorage.setItem(SHIFT_PUSH_OWNER, userId);
    await syncShiftPushAccount(userId);
    return true;
  } catch {
    return false;
  }
}
