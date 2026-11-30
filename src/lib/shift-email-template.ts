import { BRAND } from "./brand";
import type { Shift, ShiftSummary } from "./shifts";
import { hours, workedSeconds } from "./shifts";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function shiftReportEmail(input: {
  shift: Shift;
  summary: Partial<ShiftSummary>;
  business: string;
  employee?: string;
  branch?: string;
  label: string;
  timezone: string;
  origin: string;
}) {
  const { shift: s, summary: totals, timezone } = input;
  const money = (n: number | null | undefined) =>
    n == null
      ? "Not recorded"
      : `TZS ${Number(n).toLocaleString("en-TZ", { maximumFractionDigits: 2 })}`;
  const date = (v: string | null) =>
    v
      ? new Date(v).toLocaleString("en-GB", {
          timeZone: timezone,
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "Not recorded";
  const url = new URL("/pharmacy", input.origin);
  url.searchParams.set("id", s.pharmacy_id);
  url.hash = `shifts/${encodeURIComponent(s.id)}`;
  const rows: [string, string][] = [
    ["Business", input.business],
    ["Branch", input.branch || "Historical branch not assigned"],
    ["Employee", input.employee || "Unresolved employee — review required"],
    ["Started", date(s.started_at)],
    ["Closed", date(s.ended_at)],
    ["Timezone", timezone],
    ["Recorded worked hours (subject to review)", hours(workedSeconds(s))],
    ["Planned hours", String(s.scheduled_minutes / 60)],
    ["Cash sales", money(totals.cash ?? 0)],
    ["Mobile payments", money(totals.mobile ?? 0)],
    ["Card payments", money(totals.card ?? 0)],
    ["Bank payments", money(totals.bank ?? 0)],
    ["Other payments", money(totals.other ?? 0)],
    ["Gross sales", money(totals.gross ?? 0)],
    ["Discounts", money(totals.discounts ?? 0)],
    ["Total shift sales", money(totals.net ?? 0)],
    ["Transactions", String(totals.sales_count ?? 0)],
    ["Refunds", money(totals.refunds ?? 0)],
    ["Opening cash", money(totals.opening_cash ?? s.opening_cash)],
    ["Paid out", money(totals.paid_outs ?? 0)],
    ["Cash drops", money(totals.drops ?? 0)],
    ["Expected cash", money(totals.expected_cash ?? s.expected_cash)],
    ["Counted cash", money(s.counted_cash)],
    ["Cash difference", money(s.cash_difference)],
    ["Status", s.status === "transferred" ? "Handed over" : "Shift closed"],
    ["Review", s.review_status || "none"],
    ...(s.review_note ? [["Review note", s.review_note] as [string, string]] : []),
  ];
  const text = [
    input.label,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    totals.sales_count === 0 ? "No sales were recorded for this shift." : "",
    `View on Afyadawa: ${url.href}`,
    "Sign in with your authorized business account to view the report.",
  ]
    .filter(Boolean)
    .join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a"><div style="max-width:600px;margin:24px auto;padding:24px;background:white;border-radius:16px"><img src="${escape(new URL(BRAND.logoUrl, BRAND.website).href)}" alt="Afyadawa" width="200" style="display:block;max-width:100%;height:auto;margin-bottom:24px" /><h1 style="font-size:24px">${escape(input.label)}</h1><p>${escape(input.business)}</p><table role="presentation" style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#475569">${escape(k)}</td><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;text-align:right;${k === "Total shift sales" ? "font-size:22px;color:#059669;font-weight:bold" : ""}">${escape(v)}</td></tr>`).join("")}</table>${totals.sales_count === 0 ? "<p>No sales were recorded for this shift.</p>" : ""}<p style="margin:28px 0"><a href="${escape(url.href)}" style="background:#155bff;color:white;padding:14px 20px;border-radius:8px;text-decoration:none;display:inline-block">View on Afyadawa</a></p><p style="font-size:12px;color:#64748b">Sign in with your authorized business account to view the report. Reports remain subject to review and corrections.</p></div></body></html>`;
  return { text, html, url: url.href };
}
