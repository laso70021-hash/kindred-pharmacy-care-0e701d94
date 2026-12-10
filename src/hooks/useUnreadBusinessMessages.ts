import { useQuery } from "@tanstack/react-query";
import { WholesaleService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";

export function useUnreadBusinessMessages(ws: Workspace, userId: string, allowed: boolean) {
  return useQuery({
    queryKey: ["business-chat-unread", ws.id, userId, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.unreadMessages(ws.id),
    enabled: !!userId && allowed,
    refetchInterval: 5000,
    staleTime: 2000,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
  });
}
