import { useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { WholesaleService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { hasPermission } from "@/lib/access";
export function BusinessChatPresence({ ws }: { ws: Workspace }) {
  const { user } = useAuth(),
    client = useRef(crypto.randomUUID());
  const allowed = hasPermission(ws, "procurement.view", null);
  useEffect(() => {
    if (!user || !allowed) return;
    let closed = false;
    const pulse = () => {
      if (!closed) void WholesaleService.heartbeat(ws.id, client.current).catch(() => {});
    };
    pulse();
    const timer = setInterval(pulse, 30000);
    document.addEventListener("visibilitychange", pulse);
    return () => {
      closed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pulse);
      void WholesaleService.heartbeat(ws.id, client.current, false).catch(() => {});
    };
  }, [user?.id, ws.id, ws.access?.revision, allowed]);
  return null;
}
