import { useEffect, useRef } from "react";
import type { EntryRow } from "@/lib/entry-model";
import { ENTRY_MODELS } from "@/lib/entry-model";
import type { SmartIssue } from "@/lib/smart-import";

/** Recheck the latest draft, never a stale value captured by a blur event. */
export function SmartImportReadiness({
  rows,
  scope,
  mode,
  issues,
  excluded,
  busy,
  validating,
  reviewed,
  onValidate,
  onFocus,
}: {
  rows: EntryRow[];
  scope: string;
  mode: string;
  issues: SmartIssue[];
  excluded: Set<number>;
  busy: boolean;
  validating: boolean;
  reviewed: boolean;
  onValidate: () => void;
  onFocus: (row: number, column: string) => void;
}) {
  const validate = useRef(onValidate);
  useEffect(() => {
    validate.current = onValidate;
  }, [onValidate]);
  const signature = JSON.stringify([scope, mode, rows]);
  useEffect(() => {
    if (busy || !rows.length) return;
    const timer = setTimeout(() => validate.current(), 350);
    return () => clearTimeout(timer);
    // The serialized signature changes only when validation inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, busy]);
  const active = issues.filter((issue) => issue.row < 2 || !excluded.has(issue.row - 2));
  const groups = new Map<string, SmartIssue[]>();
  for (const issue of active)
    groups.set(issue.column, [...(groups.get(issue.column) ?? []), issue]);
  return (
    <section
      aria-label="Import readiness"
      aria-live="polite"
      className={`bi-msg ${active.length ? "bi-error" : "bi-info"}`}
    >
      <strong>
        {busy
          ? "Preparing your data…"
          : validating
            ? "Checking your latest edits…"
            : active.length
              ? `Import needs ${active.length} corrections`
              : rows.length === excluded.size
                ? "Select at least one row to import"
                : !reviewed
                  ? "Data checks passed — confirm your review below"
                  : "Ready to import the selected products"}
      </strong>
      {!!active.length && (
        <ul>
          {[...groups].map(([column, checks]) => {
            const label =
              ENTRY_MODELS.products.fields.find((field) => field.key === column)?.label ?? column;
            const rowCount = new Set(checks.map((check) => check.row)).size;
            return (
              <li key={column}>
                <strong>
                  {label}: {rowCount} {rowCount === 1 ? "row" : "rows"}.
                </strong>{" "}
                {checks[0]?.reason}
                {column === "expiry_date" &&
                  (checks[0]?.reason.includes("expired")
                    ? " Choose the actual expiry of an unexpired batch, or use Catalogue only to create the product without receiving stock."
                    : " Choose the exact date using the calendar. Fully written year-first dates are formatted automatically; incomplete dates are never guessed.")}
                {column === "supplier_name" &&
                  " Choose an existing supplier, or leave this optional field blank if unknown."}
                {column === "is_prescription_required" &&
                  " Choose Yes or No for each item, or apply the temporary restriction above."}
                {checks[0] && checks[0].row >= 2 && (
                  <button type="button" onClick={() => onFocus(checks[0]!.row - 2, column)}>
                    Go to row {checks[0].row - 1}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!busy && !validating && !active.length && !reviewed && (
        <p>
          Tick “I verified the selected rows…” to enable Import. Final confirmation is required
          before saving.
        </p>
      )}
    </section>
  );
}
