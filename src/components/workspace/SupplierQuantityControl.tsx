import { useId } from "react";
import { ghostBtn, inputCls } from "./ws-ui";

export function SupplierQuantityControl({
  name,
  label,
  value,
  available,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: number;
  available: number;
  disabled: boolean;
  onChange: (quantity: number) => void;
}) {
  const hint = useId();
  const normalize = (quantity: number) =>
    Math.max(1, Math.min(Math.max(1, available), Math.floor(quantity) || 1));
  return (
    <div className="min-w-36">
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={ghostBtn}
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= 1}
          onClick={() => onChange(normalize(value - 1))}
        >
          −
        </button>
        <input
          className={`${inputCls} supplier-quantity-input !w-16 text-center`}
          aria-label={label}
          aria-describedby={hint}
          type="number"
          min="1"
          max={available}
          step="1"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          onBlur={() => onChange(normalize(value))}
        />
        <button
          type="button"
          className={ghostBtn}
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= available}
          onClick={() => onChange(normalize(value + 1))}
        >
          +
        </button>
      </div>
      <p id={hint} className="text-[10px] text-slate-500 mt-1">
        Available: {available}
        {value >= available ? " · Stock limit reached" : ""}
        <span className="sr-only"> for {name}</span>
      </p>
    </div>
  );
}
