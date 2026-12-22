import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useShiftState } from "@/hooks/useShiftState";
import { hasPermission } from "@/lib/access";
import { ShiftService } from "@/lib/shift-service";
import { shiftTimeExceeded, shiftTimeMessage } from "@/lib/offline-review";
import type { Workspace } from "@/lib/pharmacy-types";
import { errorText, ghostBtn, primaryBtn } from "./ws-ui";

export function SupplierShiftExtensionNotice({
  ws,
  branch,
  error,
}: {
  ws: Workspace;
  branch: string | null;
  error: string;
}) {
  const { user } = useAuth();
  const state = useShiftState(ws.id, user?.id ?? "", branch, "status");
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(false);
  if (!shiftTimeExceeded(error)) return null;
  const shift = state.mine;
  const active = Boolean(shift && !shift.ended_at && shift.branch_id === branch);
  const manager = hasPermission(ws, "shifts.manage", branch, true);
  const unavailable = !active || state.isLoading || state.stale || state.isError;

  const extend = async () => {
    if (!shift || unavailable || busy || updated) return;
    setBusy(true);
    try {
      await ShiftService.extension(
        shift.id,
        30,
        "Requested from supplier POS while submitting a sale",
        manager,
      );
      setUpdated(true);
      await queryClient.invalidateQueries({ queryKey: ["shift", ws.id] });
      toast.success(
        manager
          ? "Shift extended. Retry the sale; the saved basket is still ready."
          : "Extension request sent to the owner. Retry the sale after approval.",
      );
    } catch (cause) {
      toast.error(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
      <p>
        <strong>The sale was not posted.</strong> Your basket is still here.
        {!manager && <span className="block font-semibold">{shiftTimeMessage}</span>}
      </p>
      {active ? (
        <>
          {updated ? (
            <p role="status">
              {manager
                ? "Shift extended. Retry the sale."
                : "Request sent. Wait for owner approval, then retry the sale."}
            </p>
          ) : (
            <button
              type="button"
              className={manager ? primaryBtn : ghostBtn}
              disabled={!active || state.isLoading || busy}
              onClick={() => (state.stale || state.isError ? void state.refetch() : void extend())}
            >
              {busy
                ? "Saving…"
                : state.stale || state.isError
                  ? "Refresh shift status"
                  : manager
                    ? "Approve 30-minute extension"
                    : "Request 30-minute extension"}
            </button>
          )}
        </>
      ) : (
        <p role="status">
          No active shift is open in this warehouse. Start a shift before submitting this sale.
        </p>
      )}
    </div>
  );
}
