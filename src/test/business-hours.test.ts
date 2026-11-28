import { expect, it } from "vitest";
import { operatingStatus, weeklyHours } from "@/lib/business-hours";
import { DEFAULT_SHIFT_RULES, closingReminder } from "@/lib/shift-management";
const rules = {
  ...DEFAULT_SHIFT_RULES,
  operating_configured: true,
  weekly: weeklyHours(DEFAULT_SHIFT_RULES),
};
it("distinguishes unconfigured hours from default reminder values", () => {
  expect(operatingStatus(Date.parse("2026-11-28T07:00:00Z"), DEFAULT_SHIFT_RULES).label).toBe(
    "Operating hours not configured",
  );
});
it("keeps Saturday overnight operations open after midnight even when Sunday is closed", () => {
  const r = {
    ...rules,
    weekly: rules.weekly.map((d, i) => ({ ...d, enabled: i === 6, open: "18:00", close: "06:00" })),
  };
  expect(operatingStatus(Date.parse("2026-11-29T01:00:00Z"), r).label).toBe("Open");
  expect(operatingStatus(Date.parse("2026-11-29T02:45:00Z"), r).label).toBe("Closing soon");
  expect(closingReminder(Date.parse("2026-11-29T02:45:00Z"), r)).toBe(true);
  expect(operatingStatus(Date.parse("2026-11-29T03:00:00Z"), r).label).toBe("Closed");
});
it("supports per-day 24-hour flags, opening soon and branch overrides", () => {
  const full = { ...rules, weekly: rules.weekly.map((d) => ({ ...d, always_open: true })) };
  expect(operatingStatus(Date.parse("2026-11-29T20:59:00Z"), full).label).toBe("Open 24 hours");
  expect(operatingStatus(Date.parse("2026-11-28T04:45:00Z"), rules).label).toBe("Opening soon");
  const closed = {
    ...rules,
    branches: {
      b: { ...DEFAULT_SHIFT_RULES, weekly: rules.weekly.map((d) => ({ ...d, enabled: false })) },
    },
  };
  expect(operatingStatus(Date.parse("2026-11-28T09:00:00Z"), closed, "b").label).toBe("Closed");
});
