import { expect, it } from "vitest";
import { businessHoursDraftSchema } from "@/lib/business-hours-contract";
import { operatingStatus, weeklyHours } from "@/lib/business-hours";
import { DEFAULT_SHIFT_RULES, closingReminder } from "@/lib/shift-management";
const week = weeklyHours(DEFAULT_SHIFT_RULES);
const draft = {
  enabled: true,
  timezone: "Africa/Dar_es_Salaam",
  report_mode: "calendar",
  turnover_time: "00:00",
  weekly: week,
};
it("validates calendar boundaries and complete breaks", () => {
  expect(businessHoursDraftSchema.safeParse(draft).success).toBe(true);
  expect(businessHoursDraftSchema.safeParse({ ...draft, turnover_time: "06:00" }).success).toBe(
    false,
  );
  expect(
    businessHoursDraftSchema.safeParse({ ...draft, report_mode: "custom", turnover_time: "06:00" })
      .success,
  ).toBe(true);
  expect(
    businessHoursDraftSchema.safeParse({
      ...draft,
      weekly: week.map((d) => ({ ...d, break_start: "12:00" })),
    }).success,
  ).toBe(false);
  expect(
    businessHoursDraftSchema.safeParse({
      ...draft,
      weekly: week.map((d) => ({ ...d, break_start: "12:00", break_end: "21:00" })),
    }).success,
  ).toBe(false);
});
it("supports overnight breaks and explicit 24-hour mode", () => {
  expect(
    businessHoursDraftSchema.safeParse({
      ...draft,
      weekly: week.map((d) => ({
        ...d,
        open: "20:00",
        close: "06:00",
        break_start: "01:00",
        break_end: "02:00",
      })),
    }).success,
  ).toBe(true);
  expect(
    businessHoursDraftSchema.safeParse({
      ...draft,
      weekly: week.map((d) => ({ ...d, open: "00:00", close: "00:00", always_open: true })),
    }).success,
  ).toBe(true);
  expect(
    businessHoursDraftSchema.safeParse({
      ...draft,
      weekly: week.map((d) => ({ ...d, open: "00:00", close: "00:00", always_open: false })),
    }).success,
  ).toBe(false);
});
it("adapts existing status labels and reminders to disabled hours and breaks", () => {
  const disabled = { ...DEFAULT_SHIFT_RULES, hours_enabled: false, operating_configured: true };
  expect(operatingStatus(Date.parse("2026-11-28T16:45:00Z"), disabled).label).toBe(
    "Business hours disabled",
  );
  expect(closingReminder(Date.parse("2026-11-28T16:45:00Z"), disabled)).toBe(false);
  const rules = {
    ...DEFAULT_SHIFT_RULES,
    operating_configured: true,
    weekly: week.map((d) => ({ ...d, break_start: "12:00", break_end: "13:00" })),
  };
  expect(operatingStatus(Date.parse("2026-11-28T09:30:00Z"), rules).label).toBe("On break");
  expect(operatingStatus(Date.parse("2026-11-28T10:00:00Z"), rules).label).toBe("Open");
});
it("central rules supersede legacy branch overrides without deleting them", () => {
  const rules = {
    ...DEFAULT_SHIFT_RULES,
    operating_configured: true,
    centralized_hours: true,
    weekly: week,
    branches: { b: { ...DEFAULT_SHIFT_RULES, days: [] } },
  };
  expect(operatingStatus(Date.parse("2026-11-28T08:00:00Z"), rules, "b").label).toBe("Open");
  expect(rules.branches.b.days).toEqual([]);
});
