import { WEEKDAYS, weeklyHours, type DayHours } from "@/lib/business-hours";
import type { OperatingHours } from "@/lib/shift-management";
import { ghostBtn, inputCls } from "./ws-ui";

export function WeeklyHoursEditor({
  value,
  onChange,
}: {
  value: OperatingHours;
  onChange: (value: OperatingHours) => void;
}) {
  const week = weeklyHours(value);
  const update = (index: number, changes: Partial<DayHours>) =>
    onChange({
      ...value,
      weekly: week.map((day, i) => (i === index ? { ...day, ...changes } : day)),
    });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          className={ghostBtn}
          onClick={() => onChange({ ...value, weekly: week.map(() => ({ ...week[1]! })) })}
        >
          Apply Monday to all days
        </button>
        <button
          className={ghostBtn}
          onClick={() =>
            onChange({
              ...value,
              weekly: week.map((day) => ({ ...day, enabled: true, always_open: true })),
            })
          }
        >
          Mark as 24/7
        </button>
      </div>
      <div className="hidden sm:grid grid-cols-5 gap-3 border-t bg-slate-50 p-3 text-xs font-bold uppercase text-slate-500">
        <span>Day</span>
        <span>Status</span>
        <span>Opens</span>
        <span>Closes</span>
        <span>24 hours</span>
      </div>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const day = week[i]!;
        return (
          <div key={i} className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-t pt-3 items-center">
            <strong className="text-sm">{WEEKDAYS[i]}</strong>
            <label className="text-xs inline-flex items-center gap-2 cursor-pointer">
              <input
                role="switch"
                aria-label={`${WEEKDAYS[i]} open`}
                className="peer sr-only"
                type="checkbox"
                checked={day.enabled}
                onChange={(e) => update(i, { enabled: e.target.checked })}
              />
              <span
                className="relative h-5 w-9 rounded-full bg-slate-300 peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
                aria-hidden="true"
              />
              {day.enabled ? "Open" : "Closed"}
            </label>
            <label className="text-xs">
              Opens
              <input
                aria-label={`${WEEKDAYS[i]} opens`}
                type="time"
                className={inputCls}
                disabled={!day.enabled || day.always_open}
                value={day.open}
                onChange={(e) => update(i, { open: e.target.value })}
              />
            </label>
            <label className="text-xs">
              Closes
              <input
                aria-label={`${WEEKDAYS[i]} closes`}
                type="time"
                className={inputCls}
                disabled={!day.enabled || day.always_open}
                value={day.close}
                onChange={(e) => update(i, { close: e.target.value })}
              />
              {day.enabled && !day.always_open && day.close < day.open && <span>Next day</span>}
            </label>
            <label className="text-xs">
              <input
                type="checkbox"
                disabled={!day.enabled}
                checked={day.always_open}
                onChange={(e) => update(i, { always_open: e.target.checked })}
              />{" "}
              24 hours
            </label>
          </div>
        );
      })}
      <p className="text-xs text-slate-500">
        Changes are saved only when you select Save. Equal opening and closing times require the
        explicit 24-hour option.
      </p>
    </div>
  );
}
