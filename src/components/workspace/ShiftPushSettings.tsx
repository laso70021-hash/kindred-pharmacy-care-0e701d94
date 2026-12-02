import { useEffect, useRef, useState } from "react";
import { ShiftPushService } from "@/lib/pharmacy-service";
import {
  SHIFT_PUSH_OWNER,
  SHIFT_PUSH_SCOPE,
  supportsShiftPush,
  registerShiftPushWorker,
  syncShiftPushAccount,
  vapidBytes,
} from "@/lib/shift-push-browser";
import { errorText } from "./ws-ui";

export function ShiftPushSettings({ userId }: { userId: string }) {
  const [supported, setSupported] = useState(false),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const permissionRequest = useRef<Promise<NotificationPermission> | null>(null);
  const preferenceKey = `afyadawa:shift-push-disabled:${userId}`;
  useEffect(() => {
    let stopped = false;
    setEnabled(false);
    setError("");
    setSupported(supportsShiftPush());
    if (
      supportsShiftPush() &&
      Notification.permission !== "denied" &&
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
          let permission = Notification.permission;
          if (permission === "default" && localStorage.getItem(preferenceKey) !== "true") {
            permissionRequest.current ??= Notification.requestPermission();
            permission = await permissionRequest.current;
            if (stopped) return;
          }
          if (permission === "granted" && localStorage.getItem(preferenceKey) !== "true") {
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
  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
      aria-label="Shift start reminders"
    >
      <p className="text-sm font-semibold">Shift-start reminders: 60 & 30 minutes</p>
      <p className="text-xs text-slate-500">
        Email reminders are automatic, 60 and 30 minutes before a scheduled shift starts. Push
        connects automatically when this browser allows notifications.
      </p>
      {enabled && (
        <p role="status" className="text-xs font-semibold text-emerald-700">
          Push notifications enabled
        </p>
      )}
      {!enabled && (
        <p role="status" className="text-xs text-slate-500">
          {busy
            ? "Connecting browser notifications..."
            : "Email reminders need no activation. Browser push requires notification permission in browser settings."}
        </p>
      )}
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
