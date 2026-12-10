import { useQuery } from "@tanstack/react-query";
import { WholesaleService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";

/** Unseen active customer orders and updates, persisted per user on the server. */
export function useIncomingSupplierOrders(ws: Workspace, userId: string, allowed: boolean) {
  return useQuery({
    queryKey: ["wholesale", "incoming-count", ws.id, userId, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.incomingCount(ws.id),
    enabled: ws.business_type === "supplier" && allowed,
    refetchInterval: 15_000,
  });
}
