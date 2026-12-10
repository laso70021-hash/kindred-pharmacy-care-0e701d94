import { useQuery } from "@tanstack/react-query";
import { WholesaleService } from "@/lib/pharmacy-service";
import { hasPermission } from "@/lib/access";
import { useAuth } from "./useAuth";
import type { Workspace } from "@/lib/pharmacy-types";
import {useOrderPushLive} from './useSupplierOrderPush';
export const isIncomingPosOrder = (order: {
  status: string;
  supplier_customer_id?: string | null;
}) =>
  !order.supplier_customer_id &&
  ["quote_requested", "quoted", "payment_submitted"].includes(order.status);
export function supplierPosOrderAccess(ws: Workspace) {
  return (
    ws.business_type === "supplier" &&
    hasPermission(ws, "sales.pos", ws.active_branch_id ?? null) &&
    hasPermission(ws, "procurement.view", null) &&
    hasPermission(ws, "prices.selling", null)
  );
}
export function useSupplierPosInbox(ws: Workspace) {
  const { user } = useAuth();
  const live=useOrderPushLive(ws,user?.id??'');
  return useQuery({
    queryKey: [
      "wholesale",
      "pos-inbox",
      ws.id,
      user?.id,
      ws.active_branch_id,
      ws.role,
      ws.access?.revision,
    ],
    queryFn: () => WholesaleService.posInbox(ws.id, ws.active_branch_id!),
    enabled: supplierPosOrderAccess(ws) && !!ws.active_branch_id,
    refetchInterval: live ? false : 15000,
    retry: false,
  });
}
export function useSupplierPosOrders(ws: Workspace) {
  const { user } = useAuth();
  const live=useOrderPushLive(ws,user?.id??'');
  return useQuery({
    queryKey: ["wholesale", "pos-incoming", ws.id, user?.id, ws.role, ws.access?.revision],
    queryFn: () => WholesaleService.orders(ws.id, "supplier", null),
    enabled: supplierPosOrderAccess(ws),
    refetchInterval: live ? false : 15000,
    retry: false,
  });
}
