import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Re-fetch through RLS instead of trusting event payloads as notification data. */
export function useRealtimeNotifications(userId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    const refresh = () => {
      if (!disposed) void qc.invalidateQueries({ queryKey: ["notifications", userId] });
    };
    // Refresh through the authenticated CloudHike query path, including catch-up
    // after reconnect or tab focus. Never trust a broadcast payload as authority.
    const visibleRefresh = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(visibleRefresh, 15000);
    window.addEventListener("focus", visibleRefresh);
    document.addEventListener("visibilitychange", visibleRefresh);
    window.addEventListener("online", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
      window.removeEventListener("focus", visibleRefresh);
      document.removeEventListener("visibilitychange", visibleRefresh);
    };
  }, [qc, userId]);
}
