import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WholesaleService } from "@/lib/pharmacy-service";
import { hasPermission } from "@/lib/access";
import type { Workspace } from "@/lib/pharmacy-types";
import { errorText, inputCls } from "./ws-ui";
export function SalesOrderAssignment({ ws, order }: { ws: Workspace; order: string }) {
  const qc = useQueryClient(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const enabled = !!ws.active_branch_id && hasPermission(ws, "procurement.manage", null, true);
  const handlers = useQuery({
    queryKey: ["wholesale", "pos-handlers", ws.id, ws.active_branch_id, order, ws.access?.revision],
    queryFn: () => WholesaleService.posHandlers(ws.id, ws.active_branch_id!, order),
    enabled,
    retry: false,
  });
  if (!enabled) return null;
  return (
    <div className="rounded-xl bg-slate-50 p-3 space-y-2 text-xs">
      <label className="block font-bold" htmlFor={`handler-${order}`}>
        Assigned POS staff
      </label>
      <select
        id={`handler-${order}`}
        className={inputCls}
        disabled={busy || handlers.isPending || handlers.isError}
        value={handlers.data?.assigned_to ?? ""}
        onChange={async (e) => {
          const value = e.target.value;
          setBusy(true);
          setError("");
          try {
            await WholesaleService.assignPosOrder(
              ws.id,
              ws.active_branch_id!,
              order,
              value || null,
            );
            await qc.invalidateQueries({ queryKey: ["wholesale"] });
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <option value="">Available on-shift POS staff</option>
        {handlers.data?.staff.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <p>
        The assigned person receives the order popup even off shift. They still need POS access and
        an active shift to confirm payment.
      </p>
      {(error || handlers.isError) && (
        <p role="alert" className="text-red-700">
          {error || errorText(handlers.error)}
        </p>
      )}
    </div>
  );
}
