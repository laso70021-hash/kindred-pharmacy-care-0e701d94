import { useState } from "react";
import type { OfflineOperation } from "@/lib/offline-store";
import { Modal, Field, inputCls, primaryBtn, ghostBtn } from "@/components/workspace/ws-ui";
export function OfflineCorrectionDialog({
  operation,
  onSave,
  onClose,
}: {
  operation: OfflineOperation;
  onSave: (payload: Record<string, unknown>, reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [payload, setPayload] = useState<Record<string, unknown>>(() =>
      JSON.parse(JSON.stringify(operation.payload)),
    ),
    [reason, setReason] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const field = (key: string, label: string, type = "text") => (
    <Field key={key} label={label}>
      <input
        className={inputCls}
        type={type}
        step="any"
        value={String(payload[key] ?? "")}
        onChange={(e) =>
          setPayload({
            ...payload,
            [key]: type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
    </Field>
  );
  return (
    <Modal
      title="Correct rejected offline transaction"
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="flex flex-col min-h-0"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          try {
            if (
              operation.kind === "sale" &&
              (!Array.isArray(payload["items"]) ||
                (payload["items"] as any[]).some(
                  (i) =>
                    !Number.isInteger(i.quantity) ||
                    i.quantity <= 0 ||
                    !Number.isFinite(i.unit_price) ||
                    i.unit_price < 0,
                ))
            )
              throw new Error("Check sale quantities and prices.");
            if (
              operation.kind === "expense" &&
              (!Number.isFinite(Number(payload["amount"])) || Number(payload["amount"]) <= 0)
            )
              throw new Error("Enter a positive expense amount.");
            if (
              operation.kind === "receive" &&
              (!Number.isInteger(Number(payload["quantity"])) || Number(payload["quantity"]) <= 0)
            )
              throw new Error("Enter a positive whole stock quantity.");
            await onSave(payload, reason);
            onClose();
          } catch (e) {
            setError(e instanceof Error ? e.message : "Correction was not saved");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="overflow-auto p-5 space-y-4">
          <p>
            This transaction was rejected by the database. Check the real payment and stock before
            correcting it. Confirmed records are never overwritten.
          </p>
          <p className="text-rose-700">{operation.error}</p>
          {operation.kind === "sale" &&
            Array.isArray(payload["items"]) &&
            (payload["items"] as any[]).map((item, index) => (
              <div key={item.product_id} className="grid sm:grid-cols-3 gap-2">
                <span>{item.name || item.product_id}</span>
                {(["quantity", "unit_price"] as const).map((key) => (
                  <Field key={key} label={key === "quantity" ? "Quantity" : "Unit price (TZS)"}>
                    <input
                      className={inputCls}
                      type="number"
                      min={key === "quantity" ? 1 : 0}
                      step={key === "quantity" ? 1 : "any"}
                      value={item[key]}
                      onChange={(e) =>
                        setPayload({
                          ...payload,
                          items: (payload["items"] as any[]).map((row, i) =>
                            i === index ? { ...row, [key]: Number(e.target.value) } : row,
                          ),
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
            ))}
          {operation.kind === "sale" &&
            field("discount", "Discount (requires current permission)", "number")}
          {operation.kind === "receive" && (
            <>
              {field("batch_number", "Batch number")}
              {field("quantity", "Quantity", "number")}
              {field("cost_per_unit", "Cost per unit (TZS)", "number")}
              {field("expiry_date", "Expiry date", "date")}
            </>
          )}
          {operation.kind === "expense" && (
            <>
              {field("category", "Category")}
              {field("amount", "Amount (TZS)", "number")}
              {field("description", "Description")}
              {field("expense_date", "Expense date", "date")}
            </>
          )}
          <Field label="Reason for correction">
            <input
              required
              maxLength={500}
              className={inputCls}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            I have reconciled the payment or stock for this correction.
          </label>
          {error && (
            <p role="alert" className="text-rose-700">
              {error}
            </p>
          )}
        </div>
        <div className="border-t p-4 flex justify-end gap-2">
          <button type="button" disabled={busy} className={ghostBtn} onClick={onClose}>
            Cancel
          </button>
          <button disabled={busy || !confirmed || !reason.trim()} className={primaryBtn}>
            {busy ? "Saving…" : "Save correction and sync"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
