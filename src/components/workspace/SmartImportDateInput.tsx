import { normalizeInventoryDate } from "@/lib/inventory-date";

export function SmartImportDateInput({
  value,
  onChange,
  disabled,
  id,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  id: string;
  label: string;
}) {
  const normalized = normalizeInventoryDate(value);
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? Date.parse(normalized) : NaN;
  const valid =
    Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === normalized;
  return (
    <div>
      <input
        id={id}
        aria-label={label}
        type="date"
        disabled={disabled}
        value={valid ? normalized : ""}
        onChange={(event) => onChange(event.target.value)}
      />
      {!!value && value !== (valid ? normalized : "") && (
        <small className="block px-2 pb-1">
          Entered: {value}
          {valid ? " (year-month-day)" : ". Choose the exact date using the calendar."}
        </small>
      )}
    </div>
  );
}
