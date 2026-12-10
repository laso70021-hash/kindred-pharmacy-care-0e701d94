import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Workspace } from "@/lib/pharmacy-types";
import { hasPermission } from "@/lib/access";
const connected = new Set<string>(),
  listeners = new Set<() => void>();
const key = (ws: Workspace, user: string) =>
  JSON.stringify([ws.id, user, ws.active_branch_id, ws.role, ws.access?.revision]);
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const publish = (scope: string, live: boolean) => {
  const old = connected.has(scope);
  if (live) connected.add(scope);
  else connected.delete(scope);
  if (old !== live) listeners.forEach((fn) => fn());
};
export function useOrderPushLive(ws: Workspace, user: string) {
  return useSyncExternalStore(
    subscribe,
    () => connected.has(key(ws, user)),
    () => false,
  );
}
export function SupplierOrderLive({ ws, userId }: { ws: Workspace; userId: string }) {
  const qc = useQueryClient(),
    scope = key(ws, userId);
  const enabled =
    ws.business_type === "supplier" &&
    !!ws.active_branch_id &&
    hasPermission(ws, "sales.pos", ws.active_branch_id) &&
    hasPermission(ws, "procurement.view", null) &&
    hasPermission(ws, "prices.selling", null);
  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    const source = new EventSource(
      `/api/orders/events?supplier=${encodeURIComponent(ws.id)}&warehouse=${encodeURIComponent(ws.active_branch_id!)}`,
      { withCredentials: true },
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    source.onmessage = (event) => {
      let kind: string;
      try {
        kind = JSON.parse(event.data).type;
      } catch {
        return;
      }
      if (!["ready", "orders-changed"].includes(kind)) return;
      publish(scope, true);
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        void qc.invalidateQueries({ queryKey: ["wholesale"] });
        void qc.invalidateQueries({ queryKey: ["notifications"] });
        if (kind === "orders-changed") {
          void qc.invalidateQueries({ queryKey: ["business-dashboard-v2"] });
          void qc.invalidateQueries({ queryKey: ["business-dashboard-demand"] });
        }
      }, 100);
    };
    source.onerror = () => publish(scope, false);
    return () => {
      clearTimeout(timer);
      source.close();
      publish(scope, false);
    };
  }, [scope, enabled, qc]);
  return null;
}
