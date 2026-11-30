import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Re-fetch through RLS instead of trusting event payloads as notification data. */
export function useRealtimeNotifications(userId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let disposed = false;
    const refresh = () => {
      if (!disposed) void qc.invalidateQueries({ queryKey: ["notifications", userId] });
    };
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        refresh,
      )
      .subscribe((status) => {
        // Catch up events missed before the initial connection or during a reconnect.
        if (status === "SUBSCRIBED") refresh();
      });
    window.addEventListener("online", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("online", refresh);
      void supabase.removeChannel(channel);
    };
  }, [qc, userId]);
}
