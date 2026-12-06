import { trialCountdown } from "@/lib/daily-dashboard";
import { Link } from "@tanstack/react-router";
import { useShiftState } from "@/hooks/useShiftState";
import { canManageSubscription } from "@/lib/dashboard-roles";
import type { Workspace } from "@/lib/pharmacy-types";

export function TrialCountdownBadge({
  ws,
  userId,
  onCompletePayment,
}: {
  ws: Workspace;
  userId: string;
  onCompletePayment?: () => void;
}) {
  const state = useShiftState(ws.id, userId, ws.active_branch_id ?? null);
  if (ws.status !== "trial") return null;
  const remaining =
    state.stale || state.isError
      ? "Clock unavailable"
      : trialCountdown(ws.trial_ends_at, state.now);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">
        {remaining === "Trial ended" ? remaining : `In Trial · ${remaining}`}
      </span>
      {canManageSubscription(ws.role, ws.access?.permissions) &&
        (onCompletePayment ? (
          <button
            type="button"
            onClick={onCompletePayment}
            className="rounded-md bg-blue-600 px-2 py-1 text-[10px] font-bold text-white"
          >
            Complete payment
          </button>
        ) : (
          <Link
            to="/account"
            hash={`subscription-${ws.id}`}
            className="rounded-md bg-blue-600 px-2 py-1 text-[10px] font-bold text-white"
          >
            Complete payment
          </Link>
        ))}
    </div>
  );
}
