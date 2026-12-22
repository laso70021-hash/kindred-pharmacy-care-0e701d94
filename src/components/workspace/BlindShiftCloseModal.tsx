import { useOffline } from "@/components/pwa/OfflineProvider";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Workspace } from "@/lib/pharmacy-types";
import type { Shift } from "@/lib/shifts";
import { ShiftService } from "@/lib/shift-service";
import { declarationAmount } from "@/lib/blind-reconciliation";
import { Field, Modal, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";
import { pendingShiftSales } from "@/lib/shift-pending-sales";
import { canCorrectOperation, saleSyncMessage, shiftTimeExceeded } from "@/lib/offline-review";
import { offlineOperations, type OfflineOperation } from "@/lib/offline-store";
import { useOnline } from "@/hooks/useOnline";
import { OfflineCorrectionDialog } from "@/components/pwa/OfflineCorrectionDialog";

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
  const online = useOnline();
  const [checkedOperations, setCheckedOperations] = useState<OfflineOperation[] | null>(null);
  useEffect(() => setCheckedOperations(null), [offline.operations]);
  const pendingSales = pendingShiftSales(checkedOperations ?? offline.operations, userId, shift);
  const pending = pendingSales.length > 0;
  const [syncing, setSyncing] = useState(false);
  const [correcting, setCorrecting] = useState<OfflineOperation | null>(null);
  const [values, setValues] = useState({ cash: "", mobile: "", card: "", bank: "" });
  const [notes, setNotes] = useState(""),
    [to, setTo] = useState(""),
    [handover, setHandover] = useState("");
  const [request] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const syncSales = useCallback(
    async (id?: string, approvedIds?: string[]) => {
      if (syncing || busy || !online) return;
      setSyncing(true);
      try {
        if (id) await offline.retry(id);
        else await offline.sync(approvedIds ?? pendingSales.map((sale) => sale.id));
        setCheckedOperations(await offlineOperations(userId));
      } catch (error) {
        toast.error(errorText(error));
      } finally {
        setSyncing(false);
      }
    },
    [busy, offline, online, pendingSales, syncing, userId],
  );
  const expiredIds = pendingSales
    .filter(
      (sale) =>
        sale.status === "review" &&
        (shiftTimeExceeded(sale.error) ||
          (shift.awaiting_declaration &&
            /request receipt approval|original shift is no longer active|start your assigned shift/i.test(
              sale.error ?? "",
            ))),
    )
    .map((sale) => sale.id);
  const [requested, setRequested] = useState<Shift["closing_extension"]>();
  const extension =
    requested && shift.closing_extension?.id !== requested.id ? requested : shift.closing_extension;
  const listed = expiredIds.filter((id) => extension?.receipts.includes(id));
  const tried = useRef("");
  useEffect(() => {
    if (
      !extension?.approved ||
      !listed.length ||
      busy ||
      syncing ||
      !online ||
      tried.current === extension.id
    )
      return;
    tried.current = extension.id;
    void syncSales(undefined, listed);
  }, [busy, extension, listed, online, syncSales, syncing]);
  const requestClosingTime = async () => {
    if (!online || busy || syncing || !expiredIds.length) return;
    setBusy(true);
    try {
      const result = await ShiftService.requestClosingTime(shift.id, expiredIds);
      setRequested(result);
      await qc.invalidateQueries({ queryKey: ["shift", ws.id] });
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  };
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
    online &&
    !pending &&
    Object.values(amounts).every((n) => n !== null) &&
    notes.length <= 5000 &&
    (mode === "end" || Boolean(to && handed !== null && handed <= (amounts.cash ?? 0)));
  const submit = async () => {
    if (!valid || busy || syncing) return;
    setBusy(true);
    try {
      // Re-read durable storage: another tab may have queued a sale after this form rendered.
      const latest = await offlineOperations(userId);
      if (pendingShiftSales(latest, userId, shift).length) {
        setCheckedOperations(latest);
        toast.error(
          "This shift still has unsynchronized sales. Sync or review them before closing.",
        );
        return;
      }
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
    <>
      <Modal
        title={
          shift.awaiting_declaration
            ? "Reconcile ended shift"
            : mode === "transfer"
              ? "End Shift & Hand Over"
              : "End Shift"
        }
        onClose={() => {
          if (!correcting && !busy && !syncing) onClose();
        }}
        contained
      >
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {shift.awaiting_declaration && (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
              Your shift has ended. You can finish this cash count later in Shifts → Reconcile.
            </p>
          )}
          {!online && (
            <p role="alert" className="text-amber-800 text-sm">
              Reconnect to sync sales and submit your cash count.
            </p>
          )}
          {pending && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2 text-sm">
              <p role="alert" className="text-amber-900">
                Sync or resolve the {pendingSales.length} pending{" "}
                {pendingSales.length === 1 ? "sale" : "sales"} before submitting your cash count.
              </p>
              <button
                type="button"
                className={ghostBtn}
                disabled={!online || syncing || busy}
                onClick={() => void syncSales()}
              >
                {syncing ? "Synchronizing…" : "Sync sales now"}
              </button>
              <ul className="max-h-40 overflow-y-auto space-y-2">
                {pendingSales.map((operation) => (
                  <li
                    key={operation.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-xs">
                      Receipt {operation.id.slice(0, 8)} ·{" "}
                      {operation.status === "review"
                        ? "Needs review"
                        : operation.status === "syncing"
                          ? "Synchronizing"
                          : "Awaiting sync"}
                    </span>
                    {operation.status === "review" && (
                      <div className="flex gap-2">
                        {canCorrectOperation(operation) && (
                          <button
                            type="button"
                            className={ghostBtn}
                            disabled={!online || busy || syncing}
                            onClick={() => setCorrecting(operation)}
                          >
                            Review sale
                          </button>
                        )}
                        <button
                          type="button"
                          className={ghostBtn}
                          disabled={!online || busy || syncing}
                          onClick={() => void syncSales(operation.id)}
                        >
                          Retry sync
                        </button>
                      </div>
                    )}
                    {operation.error &&
                      operation.status !== "syncing" &&
                      !(extension?.approved && listed.includes(operation.id)) && (
                        <p role="status" className="w-full text-xs text-rose-800 break-words">
                          {shift.awaiting_declaration && expiredIds.includes(operation.id)
                            ? "Manager approval is needed to sync this saved receipt."
                            : saleSyncMessage(operation)}
                        </p>
                      )}
                  </li>
                ))}
              </ul>
              {expiredIds.length > 0 && (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-white p-3 text-xs">
                  {listed.length !== expiredIds.length ? (
                    <>
                      <p>Ask your manager to approve these saved receipts in Shifts.</p>
                      <button
                        type="button"
                        className={primaryBtn}
                        disabled={!online || busy || syncing}
                        onClick={() => void requestClosingTime()}
                      >
                        {shift.awaiting_declaration
                          ? "Request receipt approval"
                          : "Request closing extension"}
                      </button>
                    </>
                  ) : (
                    <p role="status">
                      {extension?.approved
                        ? "Approved. Retry sync if the receipt is still pending."
                        : "Waiting for manager approval. Keep this screen open to sync automatically."}
                    </p>
                  )}
                </div>
              )}
              <p className="text-xs text-amber-900">
                Retry the saved receipt on this device. Do not enter the sale again or clear site
                data.
              </p>
              {offline.error && (
                <p className="text-xs text-rose-700" role="status">
                  {offline.error}
                </p>
              )}
            </section>
          )}
          <h3 className="font-bold text-slate-900">Blind cash reconciliation</h3>
          <p className="text-sm text-slate-600">
            Enter the actual amounts collected during your shift. Enter 0 for payment methods you
            did not receive.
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
            Count all physical cash in your drawer, including the opening float. Do not include
            money already dropped or paid out.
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
          <button
            className={primaryBtn}
            onClick={() => void submit()}
            disabled={!valid || busy || syncing}
          >
            {busy
              ? "Submitting…"
              : shift.awaiting_declaration
                ? "Submit cash count"
                : "Submit & End Shift"}
          </button>
        </div>
      </Modal>
      {correcting && (
        <OfflineCorrectionDialog
          operation={correcting}
          onClose={() => setCorrecting(null)}
          onSave={async (payload, reason) => {
            await offline.correct(correcting.id, payload, reason);
            setCorrecting(null);
          }}
        />
      )}
    </>
  );
}
