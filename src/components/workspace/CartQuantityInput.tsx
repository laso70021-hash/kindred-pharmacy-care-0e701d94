import { useState } from "react";
import { toast } from "sonner";

export function CartQuantityInput({
  label,
  value,
  available,
  onChange,
  disabled,
  describedBy,
  className = "h-7 w-12 min-w-0 rounded-md border border-slate-200 bg-white text-xs font-bold focus:ring-2 focus:ring-blue-500/40",
}: {
  label: string;
  value: number;
  available: number;
  onChange: (quantity: number) => void;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}) {
  // Clearing the field while retyping must not remove the cart line.
  const [empty, setEmpty] = useState(false);
  const limit = Math.floor(available);
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={limit}
      step={1}
      aria-label={label}
      aria-describedby={describedBy}
      className={`${className} text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
      disabled={disabled || limit < 1}
      value={empty ? "" : value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const raw = event.currentTarget.value;
        if (!raw || Number(raw) === 0) {
          setEmpty(true);
          return;
        }
        if (!/^\d+$/.test(raw)) return;
        setEmpty(false);
        const quantity = Math.min(Number(raw), limit);
        if (Number(raw) > limit) toast.error(`Only ${limit} available`);
        if (quantity !== value) onChange(quantity);
      }}
      onBlur={() => setEmpty(false)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}
