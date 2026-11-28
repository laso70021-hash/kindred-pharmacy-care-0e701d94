import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const businessHoursDaySchema = z.object({
  enabled: z.boolean(),
  open: time,
  close: time,
  always_open: z.boolean(),
  break_start: time.or(z.literal("")).optional(),
  break_end: time.or(z.literal("")).optional(),
});
const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export const businessHoursDraftSchema = z
  .object({
    enabled: z.boolean(),
    timezone: z.string().refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, "Choose a valid business timezone"),
    report_mode: z.enum(["calendar", "custom"]),
    turnover_time: time,
    weekly: z.array(businessHoursDaySchema).length(7),
  })
  .superRefine((value, context) => {
    if (value.report_mode === "calendar" && value.turnover_time !== "00:00")
      context.addIssue({
        code: "custom",
        path: ["turnover_time"],
        message: "Calendar reporting begins at midnight",
      });
    value.weekly.forEach((day, index) => {
      const add = (message: string) =>
        context.addIssue({ code: "custom", path: ["weekly", index], message });
      if (day.enabled && !day.always_open && day.open === day.close)
        add("Use explicit 24-hour mode for equal opening and closing times");
      if (Boolean(day.break_start) !== Boolean(day.break_end)) {
        add("Enter both break times or leave both blank");
        return;
      }
      if (!day.break_start || !day.break_end) return;
      if (day.break_start === day.break_end) {
        add("Break end must be after its start");
        return;
      }
      if (!day.enabled) return;
      const opening = day.always_open ? 0 : minutes(day.open);
      let closing = day.always_open ? 1440 : minutes(day.close);
      if (closing < opening) closing += 1440;
      let start = minutes(day.break_start),
        end = minutes(day.break_end);
      if (start < opening) start += 1440;
      if (end <= start % 1440) end += 1440;
      if (end < opening) end += 1440;
      if (start < opening || end > closing || start >= end)
        add("Break must be within the operating period");
    });
  });
const windowSchema = z.object({
  start: z.string(),
  end: z.string(),
  source_day: z.string(),
  schedule: businessHoursDaySchema,
  break_start_at: z.string().nullable(),
  break_end_at: z.string().nullable(),
});
export const businessHoursStatusSchema = z.object({
  status: z.enum(["disabled", "open", "closed", "on_break"]),
  available: z.boolean(),
  server_time: z.string(),
  timezone: z.string(),
  local_time: z.string(),
  today: z.number(),
  today_schedule: businessHoursDaySchema,
  active_window: windowSchema.nullable(),
  next_window: windowSchema.nullable(),
  next_opening_at: z.string().nullable(),
  next_closing_at: z.string().nullable(),
  next_change_at: z.string().nullable(),
  progress: z.number().min(0).max(100),
  continuous_hours: z.boolean(),
});
export const businessHoursSnapshotSchema = z.object({
  configuration: businessHoursDraftSchema,
  status: businessHoursStatusSchema,
  server_time: z.string(),
  can_edit: z.boolean(),
  centralized: z.boolean(),
  updated_at: z.string().nullable(),
  updated_by: z.string().nullable(),
  reporting_history: z.array(
    z.object({
      effective_day: z.string(),
      timezone: z.string(),
      turnover_time: time,
      updated_at: z.string().optional(),
      updated_by: z.string().nullable().optional(),
    }),
  ),
});
export type BusinessHoursDraft = z.infer<typeof businessHoursDraftSchema>;
export type BusinessHoursStatus = z.infer<typeof businessHoursStatusSchema>;
export type BusinessHoursSnapshot = z.infer<typeof businessHoursSnapshotSchema>;
