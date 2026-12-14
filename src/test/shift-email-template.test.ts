import { expect, it } from "vitest";
import { shiftReportEmail } from "@/lib/shift-email-template";
import type { Shift } from "@/lib/shifts";
const shift = {
  id: "shift-1",
  pharmacy_id: "business-1",
  status: "ended",
  break_seconds: 0,
  break_started_at: null,
  scheduled_minutes: 480,
  started_at: "2026-11-28T05:00:00Z",
  ended_at: "2026-11-28T13:00:00Z",
  counted_cash: 350000,
  cash_difference: 0,
} as Shift;
it("renders escaped report details, local times, payment amounts and an authenticated business link", () => {
  const report = shiftReportEmail({
    shift,
    summary: { net: 500000, cash: 350000, mobile: 120000, card: 30000, sales_count: 7 },
    business: "<script>alert(1)</script>",
    employee: "Ahmed",
    branch: "HQ",
    label: "Shift closing report",
    timezone: "Africa/Dar_es_Salaam",
    origin: "https://www.afyadawa.co.tz",
  });
  expect(report.html).not.toContain("<script>");
  expect(report.html).toContain('src="https://www.afyadawa.co.tz/brand/afyadawa_logo.png?v=d4cd1cb320696024"');
  expect(report.html).toContain("&#60;script&#62;");
  expect(report.html).toContain("1. Sales Performance");
  expect(report.html).toContain("2. Shift &amp; Cash Reconciliation");
  expect(report.html).toContain("Review the Full Shift Record");
  expect(report.text).toContain("08:00");
  expect(report.text).toContain("16:00");
  expect(report.text).toContain("TZS 500,000");
  expect(report.text).toContain("Cash difference: TZS 0");
  expect(report.url).toBe("https://www.afyadawa.co.tz/pharmacy?id=business-1#shifts/shift-1");
});
it("clearly identifies a zero-sales shift and missing cash count without fabricating amounts", () => {
  const report = shiftReportEmail({
    shift: { ...shift, counted_cash: null, cash_difference: null },
    summary: { sales_count: 0, net: 0 },
    business: "Fixture",
    label: "Shift closing report",
    timezone: "UTC",
    origin: "https://www.afyadawa.co.tz",
  });
  expect(report.text).toContain("No sales were recorded");
  expect(report.text).toContain("Counted cash: Not recorded");
  expect(report.html).toContain("Cash difference");
});
