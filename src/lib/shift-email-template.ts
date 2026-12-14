import { BRAND } from "./brand";
import type { Shift, ShiftSummary } from "./shifts";
import { hours, workedSeconds } from "./shifts";

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function rowsTable(rows: [string, string][]) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th align="left" style="padding:8px 10px;background:#e8f0fa;color:#102b55;font-size:12px">Metric</th><th align="right" style="padding:8px 10px;background:#e8f0fa;color:#102b55;font-size:12px">Recorded Value</th></tr></thead><tbody>${rows.map(([label, value]) => `<tr><td style="padding:8px 10px;border-bottom:1px solid #dce5f1;color:#26364b">${escape(label)}</td><td align="right" style="padding:8px 10px;border-bottom:1px solid #dce5f1;color:#152238;font-weight:700">${escape(value)}</td></tr>`).join("")}</tbody></table>`;
}

function panel(title: string, content: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border:1px solid #cfdaea;border-radius:12px;overflow:hidden;background:#fff"><tr><td style="padding:12px 15px;background:#1f4d89;color:#fff;font-size:16px;font-weight:700">${title}</td></tr><tr><td style="padding:10px">${content}</td></tr></table>`;
}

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
  const { shift, summary: totals, timezone } = input;
  const money = (value: number | null | undefined) =>
    value == null ? "Not recorded" : `TZS ${Number(value).toLocaleString("en-TZ", { maximumFractionDigits: 2 })}`;
  const date = (value: string | null) =>
    value
      ? new Date(value).toLocaleString("en-GB", { timeZone: timezone, dateStyle: "medium", timeStyle: "short" })
      : "Not recorded";
  const url = new URL("/pharmacy", input.origin);
  url.searchParams.set("id", shift.pharmacy_id);
  url.hash = `shifts/${encodeURIComponent(shift.id)}`;
  const salesRows: [string, string][] = [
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
  ];
  const shiftRows: [string, string][] = [
    ["Started", date(shift.started_at)],
    ["Closed", date(shift.ended_at)],
    ["Timezone", timezone],
    ["Recorded worked hours (subject to review)", hours(workedSeconds(shift))],
    ["Planned hours", String(shift.scheduled_minutes / 60)],
    ["Opening cash", money(totals.opening_cash ?? shift.opening_cash)],
    ["Paid out", money(totals.paid_outs ?? 0)],
    ["Cash drops", money(totals.drops ?? 0)],
    ["Expected cash", money(totals.expected_cash ?? shift.expected_cash)],
    ["Counted cash", money(shift.counted_cash)],
    ["Cash difference", money(shift.cash_difference)],
    ["Status", shift.status === "transferred" ? "Handed over" : "Shift closed"],
    ["Review", shift.review_status || "None"],
    ...(shift.review_note ? [["Review note", shift.review_note] as [string, string]] : []),
  ];
  const reportDate = date(shift.ended_at);
  const business = escape(input.business);
  const branch = escape(input.branch || "Historical branch not assigned");
  const employee = escape(input.employee || "Unresolved employee — review required");
  const logoUrl = new URL(BRAND.logoUrl, BRAND.website).href;
  const text = [
    input.label,
    `Business: ${input.business}`,
    `Branch: ${input.branch || "Historical branch not assigned"}`,
    `Employee: ${input.employee || "Unresolved employee — review required"}`,
    `Report date: ${reportDate} (${timezone})`,
    "1. Sales Performance",
    ...salesRows.map(([label, value]) => `${label}: ${value}`),
    "2. Shift & Cash Reconciliation",
    ...shiftRows.map(([label, value]) => `${label}: ${value}`),
    totals.sales_count === 0 ? "No sales were recorded for this shift." : "",
    "Data reliability: Shift and sales figures reflect the closed shift record. Missing cash counts are shown as Not recorded; reports may change after an authorized review or correction.",
    `View shift details on AfyaDawa: ${url.href}`,
    "Sign in with your authorized business account to review the full record.",
  ].filter(Boolean).join("\n\n");
  const noSales = totals.sales_count === 0 ? `<p style="margin:12px 4px;color:#52627a;font-size:13px">No sales were recorded for this shift.</p>` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f2f6fb;font-family:Arial,Helvetica,sans-serif;color:#17253c;line-height:1.5"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f2f6fb" style="width:100%;background:#f2f6fb"><tr><td align="center" style="padding:18px 10px"><table role="presentation" width="720" cellspacing="0" cellpadding="0" style="width:100%;max-width:720px;background:#fff;border:1px solid #e0e8f2;border-radius:16px;overflow:hidden"><tr><td style="padding:22px 26px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td><img src="${escape(logoUrl)}" alt="${escape(BRAND.name)} Pharmacy Management System" width="230" style="display:block;width:230px;max-width:100%;height:auto;border:0"></td><td align="right" style="padding-left:12px"><table role="presentation" cellspacing="0" cellpadding="0" style="background:#edf3fb;border-radius:10px"><tr><td style="padding:9px 12px;color:#1c4a86;font-size:17px">▦</td><td style="padding:8px 13px 8px 0"><strong style="display:block;color:#102b55;font-size:13px">Shift Report</strong><span style="font-size:11px;color:#435672">${escape(reportDate)} (${escape(timezone)})</span></td></tr></table></td></tr></table></td></tr><tr><td style="padding:0 18px 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#174987;background-image:linear-gradient(115deg,#142f63,#1d5aaa);border-radius:15px;color:#fff"><tr><td style="padding:23px 25px"><div style="margin-bottom:8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#d5e6ff">Sales and cash reconciliation</div><h1 style="margin:0;font-size:25px;line-height:1.25;color:#fff">${escape(input.label)}</h1><h2 style="margin:6px 0 0;font-size:18px;color:#fff">${business}</h2></td><td align="center" valign="middle" style="width:90px;padding:14px 18px 14px 0"><span style="display:inline-block;width:62px;height:62px;line-height:62px;border-radius:50%;background:#dcecff;color:#1752a2;font-size:34px;font-weight:bold;text-align:center">✚</span></td></tr></table></td></tr><tr><td style="padding:0 18px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background:#f2f6fb;border-radius:12px"><tr><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Business</span><br><strong style="font-size:12px;color:#132c50">${business}</strong></td><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Branch</span><br><strong style="font-size:12px;color:#132c50">${branch}</strong></td><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Employee</span><br><strong style="font-size:12px;color:#132c50">${employee}</strong></td><td style="padding:12px 13px"><span style="font-size:10px;color:#5b6d87">Status</span><br><strong style="font-size:12px;color:#132c50">${escape(shift.status === "transferred" ? "Handed over" : "Shift closed")}</strong></td></tr></table></td></tr><tr><td style="padding:0 25px 12px"><p style="margin:0;color:#26364b;font-size:14px"><strong>Dear Business Owner,</strong><br>Your shift record is ready to review. Sales totals and cash reconciliation below reflect the closed shift and may change after an authorized review or correction.</p></td></tr><tr><td style="padding:0 18px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="50%" valign="top" style="width:50%;padding:0 7px 12px">${panel("1. Sales Performance", rowsTable(salesRows))}</td><td width="50%" valign="top" style="width:50%;padding:0 7px 12px">${panel("2. Shift &amp; Cash Reconciliation", rowsTable(shiftRows))}</td></tr></table></td></tr><tr><td style="padding:0 25px 16px">${noSales}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef5fd;border:1px solid #cfdaea;border-radius:10px"><tr><td style="padding:12px 15px;color:#344b68;font-size:12px;line-height:1.6"><strong style="color:#173d72">Data Reliability</strong><br>Shift and sales figures reflect the closed shift record. Missing cash counts are shown as “Not recorded”. This report may change after an authorized review or correction.</td></tr></table></td></tr><tr><td style="padding:0 25px 20px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eaf2fc;border-radius:12px"><tr><td style="padding:15px;color:#12376d;font-size:18px">▣</td><td style="padding:14px 6px"><strong style="font-size:15px;color:#12376d">Review the Full Shift Record</strong><br><span style="font-size:12px;color:#435672">Sign in to view receipts, cash movements and any review notes.</span></td><td align="right" style="padding:12px 15px"><a href="${escape(url.href)}" style="display:inline-block;padding:11px 15px;background:#155bff;color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:bold">View Shift Details&nbsp; ›</a></td></tr></table></td></tr><tr><td style="padding:15px 25px;border-top:1px solid #d9e2ee;color:#566780;font-size:11px;line-height:1.6"><strong style="color:#233c62">AfyaDawa Pharmacy System</strong><br>This report is delivered to authorized business recipients. Review the source shift record for corrections and details.<br><a href="mailto:${escape(BRAND.supportEmail)}" style="color:#155bff">Contact support</a> · <a href="${escape(BRAND.website)}" style="color:#155bff">afyadawa.co.tz</a></td></tr></table></td></tr></table></body></html>`;
  return { text, html, url: url.href };
}
