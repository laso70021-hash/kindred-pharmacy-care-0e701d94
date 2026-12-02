import { useEffect, useState } from "react";
import { ShiftPushService } from "@/lib/pharmacy-service";
import {
  SHIFT_PUSH_OWNER,
  SHIFT_PUSH_SCOPE,
  supportsShiftPush,
  registerShiftPushWorker,
  syncShiftPushAccount,
  vapidBytes,
} from "@/lib/shift-push-browser";
import { ghostBtn, errorText } from "./ws-ui";

export function ShiftPushSettings({ userId }: { userId: string }) {
  const [supported, setSupported] = useState(false),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const preferenceKey = `afyadawa:shift-push-disabled:${userId}`;
  useEffect(() => {
    let stopped = false;
    setEnabled(false);
    setError("");
    setSupported(supportsShiftPush());
    if (
      supportsShiftPush() &&
      Notification.permission === "granted" &&
      localStorage.getItem(preferenceKey) !== "true"
    )
      setBusy(true);
    if (supportsShiftPush())
      void (async () => {
        try {
          const oldRegistration = await navigator.serviceWorker.getRegistration(SHIFT_PUSH_SCOPE);
          let subscription = await oldRegistration?.pushManager.getSubscription();
          if (stopped) return;
          if (subscription && localStorage.getItem(SHIFT_PUSH_OWNER) !== userId) {
            await subscription.unsubscribe();
            subscription = null;
            localStorage.removeItem(SHIFT_PUSH_OWNER);
          }
          if (
            Notification.permission === "granted" &&
            localStorage.getItem(preferenceKey) !== "true"
          ) {
            const key = await ShiftPushService.publicKey();
            if (stopped) return;
            const registration = await registerShiftPushWorker();
            if (stopped) return;
            subscription =
              (await registration.pushManager.getSubscription()) ??
              (await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: vapidBytes(key),
              }));
            if (stopped) return;
            try {
              await ShiftPushService.save(subscription.toJSON());
            } catch (error) {
              await subscription.unsubscribe();
              throw error;
            }
            if (stopped) return;
            localStorage.setItem(SHIFT_PUSH_OWNER, userId);
            setEnabled(true);
          }
          await syncShiftPushAccount(userId);
        } catch (error) {
          if (!stopped) setError(errorText(error));
        } finally {
          if (!stopped) setBusy(false);
        }
      })();
    return () => {
      stopped = true;
    };
  }, [userId, preferenceKey]);
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (enabled) {
        const registration = await navigator.serviceWorker.getRegistration(SHIFT_PUSH_SCOPE);
        const subscription = await registration?.pushManager.getSubscription();
        try {
          if (subscription) await ShiftPushService.remove(subscription.endpoint);
        } finally {
          await subscription?.unsubscribe();
          localStorage.removeItem(SHIFT_PUSH_OWNER);
          localStorage.setItem(preferenceKey, "true");
          setEnabled(false);
        }
      } else {
        if ((await Notification.requestPermission()) !== "granted")
          throw new Error(
            "Allow notifications in your browser settings to receive shift push reminders.",
          );
        const key = await ShiftPushService.publicKey();
        const registration = await registerShiftPushWorker();
        const subscription =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: vapidBytes(key),
          }));
        try {
          await ShiftPushService.save(subscription.toJSON());
        } catch (cause) {
          await subscription.unsubscribe();
          throw cause;
        }
        localStorage.removeItem(preferenceKey);
        localStorage.setItem(SHIFT_PUSH_OWNER, userId);
        await syncShiftPushAccount(userId);
        setEnabled(true);
      }
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
      aria-label="Shift start reminders"
    >
      <p className="text-sm font-semibold">Shift-start reminders: 60 & 30 minutes</p>
      <p className="text-xs text-slate-500">
        Email reminders go to your confirmed account email. Enable push on this device for reminders
        60 and 30 minutes before a scheduled shift starts.
      </p>
      {enabled && (
        <p role="status" className="text-xs font-semibold text-emerald-700">
          Push notifications enabled
        </p>
      )}
      <button
        type="button"
        className={ghostBtn}
        disabled={!supported || busy}
        onClick={() => void toggle()}
      >
        {busy
          ? "Updating…"
          : enabled
            ? "Disable shift push on this device"
            : "Enable shift push reminders"}
      </button>
      {!supported && (
        <p className="text-xs text-slate-500">
          Push needs a supported browser and a secure connection. On iPhone, use the app installed
          on your Home Screen.
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
