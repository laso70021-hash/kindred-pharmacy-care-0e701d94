export const SHIFT_PUSH_SCOPE = "/push-notifications/";
export const SHIFT_PUSH_OWNER = "afyadawa:shift-push-owner";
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
