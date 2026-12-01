import { useEffect, useState } from "react";
import type { EntryRow } from "@/lib/entry-model";
import { SMART_COLUMNS, type SmartChange } from "@/lib/smart-import";
import { transformSmartRows, type SmartTransformation } from "@/lib/smart-import-transforms";
import { Modal, ghostBtn, primaryBtn } from "./ws-ui";

export function SmartImportFillTools({
  rows,
  sources,
  excluded,
  busy,
  onApply,
}: {
  rows: EntryRow[];
  sources: string[];
  excluded: Set<number>;
  busy: boolean;
  onApply: (rows: EntryRow[], changes: SmartChange[], operation?: SmartTransformation) => void;
}) {
  const [column, setColumn] = useState("category_name");
  const [pending, setPending] = useState<
    (ReturnType<typeof transformSmartRows> & { operation: SmartTransformation }) | null
  >(null);
  const [undo, setUndo] = useState<SmartChange[]>([]);
  useEffect(() => {
    setPending(null);
  }, [rows, sources, excluded]);
  const preview = (kind: "fill_up" | "fill_down") => {
    const operation = { kind, column, sourceColumn: null };
    setPending({ ...transformSmartRows(rows, operation, { sources, excluded }), operation });
  };
  return (
    <div className="bi-bar" aria-label="Fill blank cells">
      <label>
        Column{" "}
        <select
          aria-label="Fill column"
          value={column}
          disabled={busy}
          onChange={(event) => setColumn(event.target.value)}
        >
          {SMART_COLUMNS.map((field) => (
            <option key={field} value={field}>
              {field}
            </option>
          ))}
        </select>
      </label>
      <button disabled={busy} onClick={() => preview("fill_down")}>
        Fill Down
      </button>
      <button disabled={busy} onClick={() => preview("fill_up")}>
        Fill Up
      </button>
      <button
        disabled={busy || !undo.length}
        onClick={() => {
          const next = rows.map((row) => ({ ...row }));
          const changes: SmartChange[] = [];
          for (const change of undo) {
            const row = next[change.row - 2];
            if (row?.[change.field] !== change.value) continue;
            row[change.field] = change.original;
            changes.push({
              ...change,
              original: change.value,
              value: change.original,
              source: "Undid manual Fill operation",
            });
          }
          setUndo([]);
          onApply(next, changes);
        }}
      >
        Undo Fill
      </button>
      {pending && (
        <Modal title="Review Fill operation" contained onClose={() => setPending(null)}>
          <div className="space-y-3 p-3">
            <p>
              {pending.operation.kind === "fill_down" ? "Fill Down" : "Fill Up"}:{" "}
              {pending.changes.length} blank cells in {column}. Existing values stay unchanged. Each
              file and excluded row forms a boundary.
            </p>
            <p>
              Copy only when adjacent rows share this information. For prices, quantities, batches
              and expiry dates, applying this preview confirms that the copied source values are
              correct for these rows.
            </p>
            <div className="max-h-64 overflow-auto">
              {pending.changes.slice(0, 100).map((change) => (
                <p key={change.row}>
                  Row {change.row - 1}: (blank) → {change.value} · {change.source}
                </p>
              ))}
            </div>
            <div className="flex gap-2">
              <button className={ghostBtn} onClick={() => setPending(null)}>
                Cancel
              </button>
              <button
                className={primaryBtn}
                disabled={busy || !pending.changes.length}
                onClick={() => {
                  setUndo(pending.changes);
                  onApply(pending.rows, pending.changes, pending.operation);
                  setPending(null);
                }}
              >
                Apply Fill
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
