import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Pharmacy } from "@/lib/pharmacy-types";
import { PharmacyService } from "@/lib/pharmacy-service";
import { Modal, Field, errorText, inputCls, primaryBtn, ghostBtn } from "../workspace/ws-ui";

export function AdminBusinessTypeDialog({
  business,
  onClose,
  onSaved,
}: {
  business: Pharmacy;
  onClose: () => void;
  onSaved: () => void;
}) {
  const current = business.business_type ?? "pharmacy";
  const [type, setType] = useState<"pharmacy" | "supplier">(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ type: string; id: string } | null>(null);
  const client = useQueryClient();
  return (
    <Modal
      title={`Change business type — ${business.name}`}
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="min-h-0 flex flex-col"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || type === current) return;
          setBusy(true);
          setError("");
          try {
            if (request.current?.type !== type) request.current = { type, id: crypto.randomUUID() };
            await PharmacyService.changeBusinessType(
              business.id,
              current,
              type,
              request.current.id,
            );
            await Promise.allSettled([
              client.invalidateQueries({
                predicate: ({ queryKey }) => queryKey.includes(business.id),
              }),
              ...[
                "admin-business-registry",
                "admin-enterprise-elite",
                "admin-overview-records",
                "admin-role-context",
                "workspaces",
                "my-business",
              ].map((key) => client.invalidateQueries({ queryKey: [key] })),
            ]);
            onSaved();
            toast.success(
              `Business type changed to ${type === "supplier" ? "Supplier" : "Pharmacy"}. Open workspaces will refresh.`,
            );
            onClose();
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <p className="text-sm text-slate-600">
            Choose the workspace this business uses. Existing branches, staff permissions, products,
            stock, sales and subscription records stay with this business.
          </p>
          <Field label="Business type">
            <select
              aria-label="Business type"
              className={inputCls}
              value={type}
              disabled={busy}
              onChange={(e) => {
                setType(e.target.value as typeof type);
                setError("");
              }}
            >
              <option value="pharmacy">Pharmacy</option>
              <option value="supplier">Wholesale Supplier</option>
            </select>
          </Field>
          <p className="text-sm text-slate-500">
            Current type:{" "}
            <strong>{current === "supplier" ? "Wholesale Supplier" : "Pharmacy"}</strong>
          </p>
          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
        </div>
        <div className="shrink-0 border-t p-4 flex justify-end gap-2">
          <button type="button" className={ghostBtn} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={primaryBtn} disabled={busy || type === current}>
            {busy ? "Saving…" : "Save business type"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
