import { useOffline } from "@/components/pwa/OfflineProvider";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Workspace } from "@/lib/pharmacy-types";
import type { Shift } from "@/lib/shifts";
import { ShiftService } from "@/lib/shift-service";
import { declarationAmount } from "@/lib/blind-reconciliation";
import { Field, Modal, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

export function BlindShiftCloseModal({
  ws,
  userId,
  shift,
  mode,
  onClose,
  onClosed,
}: {
  ws: Workspace;
  userId: string;
  shift: Shift;
  mode: "end" | "transfer";
  onClose: () => void;
  onClosed?: () => void;
}) {
  const qc = useQueryClient();
  const offline = useOffline();
  const pending = offline.operations.some(
    (o) =>
      o.kind === "sale" &&
      o.pharmacyId === ws.id &&
      o.userId === userId &&
      ["pending", "syncing", "review"].includes(o.status),
  );
  const [values, setValues] = useState({ cash: "", mobile: "", card: "", bank: "" });
  const [notes, setNotes] = useState(""),
    [to, setTo] = useState(""),
    [handover, setHandover] = useState("");
  const [request] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const staff = useQuery({
    queryKey: ["shift", ws.id, "handover-staff", shift.id],
    queryFn: () => ShiftService.handoverCandidates(shift.id),
    enabled: mode === "transfer",
  });
  const amounts = {
    cash: declarationAmount(values.cash),
    mobile: declarationAmount(values.mobile),
    card: declarationAmount(values.card),
    bank: declarationAmount(values.bank),
  };
  const handed = declarationAmount(handover);
  const valid =
    !pending &&
    Object.values(amounts).every((n) => n !== null) &&
    notes.length <= 5000 &&
    (mode === "end" || Boolean(to && handed !== null && handed <= (amounts.cash ?? 0)));
  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await ShiftService.blindClose(
        shift.id,
        { cash: amounts.cash!, mobile: amounts.mobile!, card: amounts.card!, bank: amounts.bank! },
        notes,
        request,
        mode === "transfer" ? to : null,
        mode === "transfer" ? handed : null,
      );
      await qc.invalidateQueries({ queryKey: ["shift", ws.id] });
      toast.success("Declaration locked and shift ended. Management will reconcile it.");
      onClose();
      onClosed?.();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={mode === "transfer" ? "End Shift & Hand Over" : "End Shift"}
      onClose={onClose}
      contained
    >
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        {pending && (
          <p role="alert" className="text-rose-700 text-sm">
            Sync or resolve your pending sales before ending this shift.
          </p>
        )}
        <h3 className="font-bold text-slate-900">Blind cash reconciliation</h3>
        <p className="text-sm text-slate-600">
          Enter the actual amounts collected during your shift. Enter 0 for payment methods you did
          not receive.
        </p>
        {(
          [
            ["cash", "Physical cash counted (TZS)"],
            ["mobile", "Mobile money received (TZS)"],
            ["card", "Card payments (TZS)"],
            ["bank", "Bank transfers (TZS)"],
          ] as const
        ).map(([key, label]) => (
          <Field key={key} label={label}>
            <input
              aria-label={label}
              inputMode="decimal"
              type="number"
              min="0"
              step="0.01"
              className={inputCls}
              value={values[key]}
              disabled={busy}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
            />
          </Field>
        ))}
        <p className="text-xs text-slate-500">
          Count all physical cash in your drawer, including the opening float. Do not include money
          already dropped or paid out.
        </p>
        <Field label="Handover notes">
          <textarea
            aria-label="Handover notes"
            className={inputCls}
            rows={3}
            maxLength={5000}
            value={notes}
            disabled={busy}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        {mode === "transfer" && (
          <>
            <Field label="Incoming employee">
              <select
                aria-label="Incoming employee"
                className={inputCls}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              >
                <option value="">Choose…</option>
                {(staff.data ?? [])
                  .filter((s) => s.user_id !== userId)
                  .map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.full_name}
                    </option>
                  ))}
              </select>
            </Field>
            {staff.error && (
              <p role="alert">Could not load incoming employees. Retry before handing over.</p>
            )}
            <Field label="Physical cash handed over (TZS)">
              <input
                aria-label="Physical cash handed over (TZS)"
                className={inputCls}
                type="number"
                min="0"
                step="0.01"
                value={handover}
                onChange={(e) => setHandover(e.target.value)}
              />
            </Field>
          </>
        )}
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
          Recorded sales are confidential and will be reconciled by authorized management. Your
          submitted declaration cannot be edited.
        </p>
      </div>
      <div className="shrink-0 flex justify-end gap-2 border-t p-4">
        <button className={ghostBtn} onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button className={primaryBtn} onClick={() => void submit()} disabled={!valid || busy}>
          {busy ? "Submitting…" : "Submit & End Shift"}
        </button>
      </div>
    </Modal>
  );
}
