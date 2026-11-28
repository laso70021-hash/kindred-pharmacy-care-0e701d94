import { useShiftState } from "@/hooks/useShiftState";
import { operatingStatus } from "@/lib/business-hours";
import type { Workspace } from "@/lib/pharmacy-types";
export function BusinessOperatingStatus({ ws, userId }: { ws: Workspace; userId: string }) {
  const state = useShiftState(ws.id, userId, ws.active_branch_id ?? null);
  if (!state.snapshot || state.now === null)
    return <span className="text-xs text-slate-500">Business hours unavailable</span>;
  return (
    <span className="text-xs font-semibold text-slate-600">
      Business: {operatingStatus(state.now, state.snapshot.rules, ws.active_branch_id).label}
      {state.stale ? " · stale" : ""}
    </span>
  );
}
