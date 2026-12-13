import { useId, useState, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import {
  blankEntry,
  validateEntries,
  type EntryReferences,
  type EntryRow,
} from "@/lib/entry-model";
import { Modal, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

/** Same supplier entry contract in Admin and both business workspaces. */
export function SupplierEntryForm({
  initial,
  references = {},
  existing = [],
  onClose,
  onSave,
}: {
  initial?: EntryRow | undefined;
  references?: EntryReferences | undefined;
  existing?: EntryRow[] | undefined;
  onClose: () => void;
  onSave: (row: EntryRow) => Promise<void>;
}) {
  const [row, setRow] = useState<EntryRow>(() => ({ ...blankEntry("suppliers"), ...initial }));
  const [moreOptions, setMoreOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const optionsId = useId();
  const close = () => {
    if (!busy) onClose();
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const errors = validateEntries(
      "suppliers",
      [row],
      existing.filter((r) => r["id"] !== initial?.["id"]),
      references,
    );
    if (errors.length) {
      setError(errors.map((e) => `${e.column}: ${e.reason}`).join("; "));
      return;
    }
    setError("");
    setBusy(true);
    try {
      await onSave(row);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Supplier could not be saved");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={initial?.["id"] ? "Edit supplier" : "Add supplier"}
      contained
      compact
      onClose={close}
    >
      <form className="flex flex-col min-h-0" onSubmit={submit}>
        <fieldset disabled={busy} className="p-4 sm:p-5 overflow-auto min-h-0 min-w-0 space-y-3">
          {(
            [
              ["name", "Company name"],
              ["email", "Email"],
              ["phone", "Phone"],
              ["address", "Address"],
              ["tax_id", "TIN"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-4"
            >
              <span className="text-sm text-slate-600">
                {label}
                {key === "name" && (
                  <span className="text-rose-600" aria-hidden="true">
                    {" "}
                    *
                  </span>
                )}
              </span>
              <input
                className={inputCls}
                required={key === "name"}
                type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                autoComplete={
                  key === "name"
                    ? "organization"
                    : key === "phone"
                      ? "tel"
                      : key === "address"
                        ? "street-address"
                        : key === "email"
                          ? "email"
                          : "off"
                }
                value={row[key] ?? ""}
                onChange={(e) => setRow((r) => ({ ...r, [key]: e.target.value }))}
              />
            </label>
          ))}
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-semibold text-blue-700 py-2"
            aria-expanded={moreOptions}
            aria-controls={optionsId}
            onClick={() => setMoreOptions((open) => !open)}
          >
            More options
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 ${moreOptions ? "rotate-180" : ""}`}
            />
          </button>
          {moreOptions && (
            <div id={optionsId} className="border-t pt-4 space-y-4">
              <label className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-4">
                <span className="text-sm text-slate-600">Contact person</span>
                <input
                  className={inputCls}
                  value={row["contact_name"] ?? ""}
                  onChange={(e) => setRow((r) => ({ ...r, contact_name: e.target.value }))}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={row["is_active"] === "true"}
                  onChange={(e) => setRow((r) => ({ ...r, is_active: String(e.target.checked) }))}
                />
                Active supplier
              </label>
            </div>
          )}
          {error && (
            <p role="alert" className="text-red-700 text-sm break-words">
              {error}
            </p>
          )}
        </fieldset>
        <div className="p-4 border-t flex gap-2 justify-end shrink-0">
          <button type="button" className={ghostBtn} disabled={busy} onClick={close}>
            Cancel
          </button>
          <button type="submit" className={primaryBtn} disabled={busy}>
            {busy ? "Saving…" : "Save supplier"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
