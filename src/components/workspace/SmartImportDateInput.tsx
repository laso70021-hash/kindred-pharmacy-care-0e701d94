import { formatImportDate, normalizeSmartImportDate } from "@/lib/smart-import-defaults";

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
  const normalized = normalizeSmartImportDate(value);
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
      {valid && (
        <small className="block px-2 pb-1" aria-label={`${label} formatted`}>
          {formatImportDate(normalized)}
        </small>
      )}
      {!!value && value !== (valid ? normalized : "") && (
        <small className="block px-2 pb-1">
          Entered: {value}
          {valid ? "" : ". Use MM/DD/YYYY or choose the exact date using the calendar."}
        </small>
      )}
    </div>
  );
}
