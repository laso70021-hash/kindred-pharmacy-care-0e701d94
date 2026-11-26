import { Trash2 } from "lucide-react";
import { ghostBtn } from "./ws-ui";

export function ProductBulkActions({
  count,
  total,
  disabled = false,
  onSelectAll,
  onClear,
  onDelete,
}: {
  count: number;
  total: number;
  disabled?: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
      aria-label="Bulk product actions"
    >
      <span role="status" className="font-semibold text-slate-700">
        {count} selected
      </span>
      <button
        type="button"
        className={ghostBtn}
        disabled={disabled || !total || count === total}
        onClick={onSelectAll}
      >
        Select all matching ({total})
      </button>
      <button type="button" className={ghostBtn} disabled={disabled || !count} onClick={onClear}>
        Clear selection
      </button>
      <button
        type="button"
        className={`${ghostBtn} text-rose-700 border-rose-200 disabled:opacity-50`}
        disabled={disabled || !count}
        onClick={onDelete}
      >
        <Trash2 className="w-4 h-4" />
        Delete selected ({count})
      </button>
    </div>
  );
}
