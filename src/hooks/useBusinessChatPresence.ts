import { useEffect } from "react";
import { WholesaleService } from "@/lib/pharmacy-service";

/** Each mounted workspace owns its own lease. Closing one tab leaves others online. */
export function useBusinessChatPresence(pharmacyId: string, userId: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !userId) return;
    const client = crypto.randomUUID();
    let stopped = false,
      running = false;
    const pulse = async () => {
      if (stopped || running || !navigator.onLine) return;
      running = true;
      try {
        await WholesaleService.chatHeartbeat(pharmacyId, client);
      } catch {
        /* A failed lease expires on the server; do not advertise an unverified status. */
      } finally {
        running = false;
        if (stopped) void WholesaleService.chatHeartbeat(pharmacyId, client, false).catch(() => {});
      }
    };
    const resume = () => void pulse();
    void pulse();
    const timer = window.setInterval(resume, 20000);
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
      void WholesaleService.chatHeartbeat(pharmacyId, client, false).catch(() => {});
    };
  }, [pharmacyId, userId, enabled]);
}
