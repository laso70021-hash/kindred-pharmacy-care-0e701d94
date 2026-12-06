import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShiftService } from "@/lib/shift-service";
import { PosService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import { hasPermission } from "@/lib/access";
import { useShiftState } from "@/hooks/useShiftState";
import { Modal, errorText } from "./ws-ui";

export function PosCashDrawer({
  ws,
  userId,
  branch,
  showExpected,
  onClose,
}: {
  ws: Workspace;
  userId: string;
  branch: string;
  showExpected: boolean;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const state = useShiftState(ws.id, userId, branch);
  const mine = state.mine;
  const ownBranch = !!mine && (mine.branch_id === branch || mine.branch_id === null);
  const [kind, setKind] = useState<"paid_out" | "drop">("paid_out");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const summary = useQuery({
    queryKey: ["pos-drawer-summary", ws.id, userId, branch, mine?.id, ws.access?.revision],
    queryFn: () => ShiftService.summary(mine!.id),
    enabled: showExpected && ownBranch && !state.stale,
    retry: false,
  });
  const allowed =
    ownBranch &&
    !state.stale &&
    mine?.status === "active" &&
    hasPermission(ws, "shifts.view", branch, true);
  const save = async () => {
    if (!allowed || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || !note.trim()) return;
    setBusy(true);
    try {
      await PosService.recordCashMovement(kind, Number(amount), note.trim());
      setAmount("");
      setNote("");
      toast.success(kind === "drop" ? "Cash drop recorded." : "Pay-out recorded.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["pos-drawer-summary"] }),
        qc.invalidateQueries({ queryKey: ["shift", ws.id] }),
      ]);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Cash drawer" onClose={onClose}>
      <div className="business-dashboard !bg-white">
        {!ownBranch && (
          <p className="bd-warning">
            Open your shift in this branch before recording drawer movements.
          </p>
        )}
        {state.stale && (
          <p className="bd-warning">
            Reconnect and refresh your shift before recording a cash movement.
          </p>
        )}
        {showExpected && summary.data && (
          <dl className="text-xs space-y-3">
            {[
              ["Opening float", summary.data.opening_cash],
              ["Cash sales", summary.data.cash],
              ["Cash refunds", -summary.data.refunds],
              ["Pay-outs", -summary.data.paid_outs],
              ["Cash drops", -summary.data.drops],
              ["Expected in drawer", summary.data.expected_cash],
            ].map(([label, value]) => (
              <div className="flex justify-between gap-3" key={String(label)}>
                <dt>{label}</dt>
                <dd className="font-bold">TZS {Number(value).toLocaleString("en-GB")}</dd>
              </div>
            ))}
          </dl>
        )}
        {summary.isError && (
          <p role="alert" className="bd-warning">
            Drawer summary unavailable: {errorText(summary.error)}
          </p>
        )}
        {!showExpected && (
          <p className="bd-note">
            Expected totals remain hidden for blind shift reconciliation. Cash movements are
            recorded against your current shift.
          </p>
        )}
        <div className="bd-tabs self-start">
          <button aria-pressed={kind === "paid_out"} onClick={() => setKind("paid_out")}>
            Pay out
          </button>
          <button aria-pressed={kind === "drop"} onClick={() => setKind("drop")}>
            Cash drop
          </button>
        </div>
        <label className="bd-field">
          Amount (TZS)
          <input
            aria-label="Drawer amount in TZS"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            disabled={!allowed || busy}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label className="bd-field">
          Reason (required)
          <input
            aria-label="Drawer movement reason"
            maxLength={1000}
            value={note}
            disabled={!allowed || busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <button
          className="bd-button bd-primary"
          disabled={
            !allowed ||
            busy ||
            !Number.isFinite(Number(amount)) ||
            Number(amount) <= 0 ||
            !note.trim()
          }
          onClick={() => void save()}
        >
          {busy ? "Recording…" : kind === "paid_out" ? "Record pay-out" : "Record cash drop"}
        </button>
        <p className="bd-note">
          A movement is saved to the platform ledger with the current user and server time. This
          does not open a physical cash drawer.
        </p>
      </div>
    </Modal>
  );
}
