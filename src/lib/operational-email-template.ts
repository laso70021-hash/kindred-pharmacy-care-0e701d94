import { BRAND } from "./brand";

export interface OperationalEmailInput {
  businessId: string;
  business: string;
  frequency: "daily" | "weekly" | "monthly";
  period: { start: string; end: string };
  sales?: { count: number; total: number } | undefined;
  expenses?: { count: number; total: number } | undefined;
  orders?: { count: number; total: number } | undefined;
  stock?: { currentUnits: number; expiredUnits: number; expiringWithin30Days: number } | undefined;
  insights: string;
  test?: boolean;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const timezone = "Africa/Dar_es_Salaam";
const number = (value: number) => value.toLocaleString("en-TZ");
const money = (value: number | undefined) =>
  value == null ? "N/A — unavailable" : `TZS ${value.toLocaleString("en-TZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function metricTable(rows: [string, string][], amountLabel: string) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th align="left" style="padding:8px 10px;background:#e8f0fa;color:#102b55;font-size:12px">Metric</th><th align="right" style="padding:8px 10px;background:#e8f0fa;color:#102b55;font-size:12px">${amountLabel}</th></tr></thead><tbody>${rows.map(([label, value]) => `<tr><td style="padding:8px 10px;border-bottom:1px solid #dce5f1;color:#26364b">${escape(label)}</td><td align="right" style="padding:8px 10px;border-bottom:1px solid #dce5f1;color:#152238;font-weight:700">${escape(value)}</td></tr>`).join("")}</tbody></table>`;
}

function panel(title: string, content: string, width = "50%") {
  return `<td class="report-column" width="${width}" valign="top" style="width:${width};padding:0 7px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border:1px solid #cfdaea;border-radius:12px;overflow:hidden;background:#fff"><tr><td style="padding:12px 15px;background:#1f4d89;color:#fff;font-size:16px;font-weight:700">${title}</td></tr><tr><td style="padding:10px">${content}</td></tr></table></td>`;
}

export function operationalReportEmail(input: OperationalEmailInput) {
  const titles = {
    daily: "Daily Operational Report",
    weekly: "Weekly Business Review",
    monthly: "Monthly Performance Report",
  } as const;
  const title = titles[input.frequency];
  const reportDate = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());
  const formatPeriodDate = (value: Date) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "numeric", month: "short", year: "numeric" }).format(value);
  const startDate = new Date(input.period.start);
  const inclusiveEnd = new Date(new Date(input.period.end).getTime() - 1);
  const startLabel = formatPeriodDate(startDate);
  const endLabel = formatPeriodDate(inclusiveEnd);
  const shortPeriod = startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
  const periodLabel = `${shortPeriod} (EAT; end date inclusive)`;
  const moneyRows: [string, string][] = [
    ["Total Sales Revenue", money(input.sales?.total)],
    ["Sales Transactions", input.sales ? number(input.sales.count) : "N/A — unavailable"],
    ["Total Expenses", money(input.expenses?.total)],
    ["Expense Transactions", input.expenses ? number(input.expenses.count) : "N/A — unavailable"],
    ["Total Order Value", money(input.orders?.total)],
    ["Total Orders", input.orders ? number(input.orders.count) : "N/A — unavailable"],
    ["Average Medicine Price (AMP)", "N/A — verified medicine quantities unavailable"],
  ];
  const stockRows: [string, string][] = [
    ["Current Stock", input.stock ? `${number(input.stock.currentUnits)} units` : "N/A — unavailable"],
    ["Expired Stock", input.stock ? `${number(input.stock.expiredUnits)} units` : "N/A — unavailable"],
    ["Stock Expiring Within 30 Days", input.stock ? `${number(input.stock.expiringWithin30Days)} units` : "N/A — unavailable"],
  ];
  const availability = [
    ["Sales and transaction summary", input.sales !== undefined],
    ["Expense summary", input.expenses !== undefined],
    ["Supplier order summary", input.orders !== undefined],
    ["Current stock and expiry summary", input.stock !== undefined],
  ] as const;
  const insightLines = input.insights.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const insightsHtml = insightLines.length
    ? insightLines.map((line) => `<tr><td valign="top" style="width:24px;padding:4px 8px 4px 2px;color:#2163c5;font-size:18px">•</td><td style="padding:5px 0;color:#182943;font-size:13px;line-height:1.55">${escape(line.replace(/^[-*•]\s*/, ""))}</td></tr>`).join("")
    : `<tr><td style="padding:8px;color:#52627a;font-size:13px">No narrative insights were available for this period.</td></tr>`;
  const recommendations = [
    ["Verify stock and expiry records", input.stock ? "Review the reported counts against current branch records and physical stock." : "Select inventory in report settings and confirm the recorded stock before acting."],
    ["Reconcile sales and expenses", "Check totals against receipts, payment records and expense documentation."],
    ["Review supplier orders", input.orders ? "Match reported order totals to supplier confirmations and receipts." : "Include orders in report settings to receive an order summary."],
    ["Follow up on missing figures", "N/A means the information was not included or was unavailable; it does not mean zero."],
  ];
  const url = new URL("/pharmacy", BRAND.website);
  url.searchParams.set("id", input.businessId);
  const preferences = new URL(url);
  preferences.hash = "settings";
  const generated = new Date(input.period.end).getUTCFullYear();
  const logoUrl = new URL(BRAND.logoUrl, BRAND.website).href;
  const reliabilityHtml = availability.map(([label, included]) => `<tr><td style="padding:6px 0;color:#26364b"><span style="display:inline-block;width:20px;color:${included ? "#16835b" : "#8b98aa"};font-weight:bold">${included ? "✓" : "–"}</span>${escape(label)}</td></tr>`).join("");
  const recommendationHtml = recommendations.map(([heading, detail]) => `<tr><td valign="top" style="width:22px;padding:4px 7px 7px 0;color:#2163c5;font-size:17px">□</td><td style="padding:4px 0 7px;color:#172943;font-size:12px;line-height:1.45"><strong>${escape(heading)}</strong><br>${escape(detail)}</td></tr>`).join("");
  const footer = "Automatically generated from the business records available for the selected period. AI-generated insights are suggestions; verify them against the source records before acting. Current inventory is a generation-time snapshot, not a historical closing balance.";
  const text = [
    input.test ? "TEST REPORT — synthetic QA figures; not actual business activity." : "",
    `AfyaDawa · ${title}`,
    `Business: ${input.business}`,
    `Report date: ${reportDate} (EAT)`,
    `Report period: ${periodLabel}`,
    "Currency: Tanzanian Shilling (TZS)",
    "1. Financial Performance",
    ...moneyRows.map(([label, value]) => `${label}: ${value}`),
    "2. Inventory Overview",
    ...stockRows.map(([label, value]) => `${label}: ${value}`),
    "3. Business Insights",
    ...insightLines,
    "4. Data Reliability",
    ...availability.map(([label, included]) => `${included ? "Included" : "Not included"}: ${label}`),
    "5. Recommended Actions",
    ...recommendations.map(([heading, detail]) => `${heading}: ${detail}`),
    `Access your business dashboard: ${url.href}`,
    `Manage report preferences: ${preferences.href}`,
    footer,
    `© ${generated} AfyaDawa. All rights reserved.`,
  ].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f2f6fb;font-family:Arial,Helvetica,sans-serif;color:#17253c;line-height:1.5"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f2f6fb" style="width:100%;background:#f2f6fb"><tr><td align="center" style="padding:18px 10px"><table role="presentation" width="720" cellspacing="0" cellpadding="0" style="width:100%;max-width:720px;background:#fff;border:1px solid #e0e8f2;border-radius:16px;overflow:hidden"><tr><td style="padding:22px 26px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td valign="middle"><img src="${escape(logoUrl)}" alt="${escape(BRAND.name)} Pharmacy Management System" width="230" style="display:block;width:230px;max-width:100%;height:auto;border:0"></td><td align="right" valign="middle" style="padding-left:12px"><table role="presentation" cellspacing="0" cellpadding="0" style="background:#edf3fb;border-radius:10px"><tr><td style="padding:9px 12px;color:#1c4a86;font-size:17px">▦</td><td style="padding:8px 13px 8px 0"><strong style="display:block;color:#102b55;font-size:13px">${escape(input.frequency[0]!.toUpperCase() + input.frequency.slice(1))} Report</strong><span style="font-size:11px;color:#435672">${escape(reportDate)} EAT</span></td></tr></table></td></tr></table></td></tr><tr><td style="padding:0 18px 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background-color:#174987;background-image:linear-gradient(115deg,#142f63,#1d5aaa);border-radius:15px;color:#fff"><tr><td style="padding:22px 24px"><div style="margin-bottom:8px;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#d5e6ff">${escape(input.frequency)} report</div><h1 style="margin:0;font-size:26px;line-height:1.2;color:#fff">${escape(title)}</h1><h2 style="margin:6px 0 8px;font-size:18px;line-height:1.3;color:#fff">${escape(input.business)}</h2><p style="margin:0;color:#e9f2ff;font-size:13px">A summary of your business operations, performance and key insights for ${escape(shortPeriod)}.</p></td><td align="center" valign="middle" style="width:100px;padding:14px 18px 14px 0"><span style="display:inline-block;width:66px;height:66px;line-height:66px;border-radius:50%;background:#dcecff;color:#1752a2;font-size:37px;font-weight:bold;text-align:center">✚</span></td></tr></table></td></tr><tr><td style="padding:0 18px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background:#f2f6fb;border-radius:12px"><tr><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Business</span><br><strong style="font-size:12px;color:#132c50">${escape(input.business)}</strong></td><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Report Date</span><br><strong style="font-size:12px;color:#132c50">${escape(reportDate)}</strong></td><td style="padding:12px 13px;border-right:1px solid #cfdaea"><span style="font-size:10px;color:#5b6d87">Report Period</span><br><strong style="font-size:12px;color:#132c50">${escape(periodLabel)}</strong></td><td style="padding:12px 13px"><span style="font-size:10px;color:#5b6d87">Report Type</span><br><strong style="font-size:12px;color:#132c50">${escape(input.frequency[0]!.toUpperCase() + input.frequency.slice(1))} Operational</strong></td></tr></table></td></tr><tr><td style="padding:2px 18px 0"><p style="margin:6px 4px 14px;color:#26364b;font-size:14px"><strong>Dear Business Owner,</strong><br>Here is your ${escape(input.frequency)} report for <strong>${escape(input.business)}</strong>, with recorded metrics and recommended review actions.</p></td></tr>${input.test ? `<tr><td style="padding:0 25px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:10px 12px;border:1px solid #f0d47d;border-radius:8px;background:#fff8dc;color:#6c5200;font-weight:bold;font-size:12px">TEST REPORT — synthetic QA figures; not actual business activity.</td></tr></table></td></tr>` : ""}<tr><td style="padding:0 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${panel("1. Financial Performance", metricTable(moneyRows, "Amount (TZS)"), "53%")}${panel("2. Inventory Overview", metricTable(stockRows, "Count"), "47%")}</tr></table></td></tr><tr><td style="padding:0 25px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #cbdcf1;border-radius:12px;overflow:hidden;background:#eef5fd"><tr><td style="padding:12px 16px;background:#1f4d89;color:#fff;font-size:16px;font-weight:bold">3. Business Insights</td></tr><tr><td style="padding:10px 16px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${insightsHtml}</table></td></tr></table></td></tr><tr><td style="padding:0 18px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${panel("4. Data Reliability", `<p style="margin:0 0 6px;color:#435672;font-size:12px">Included in this email:</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${reliabilityHtml}</table><p style="margin:8px 0 0;color:#64748b;font-size:11px">N/A indicates a figure was unavailable or not selected; it is not a recorded zero.</p>`, "50%")}${panel("5. Recommended Actions", `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${recommendationHtml}</table>`, "50%")}</tr></table></td></tr><tr><td style="padding:0 25px 20px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eaf2fc;border-radius:12px"><tr><td style="padding:15px;color:#12376d;font-size:18px">▣</td><td style="padding:14px 6px"><strong style="font-size:15px;color:#12376d">Access Your Business Dashboard</strong><br><span style="font-size:12px;color:#435672">View the live records and full details for your business.</span></td><td align="right" style="padding:12px 15px"><a href="${escape(url.href)}" style="display:inline-block;padding:11px 15px;background:#155bff;color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:bold">Open Dashboard&nbsp; ›</a></td></tr></table></td></tr><tr><td style="padding:15px 25px;border-top:1px solid #d9e2ee;color:#566780;font-size:11px;line-height:1.6"><strong style="color:#233c62">AfyaDawa Pharmacy System</strong><br>${escape(footer)}<br><a href="${escape(preferences.href)}" style="color:#155bff">Manage report preferences</a> · <a href="mailto:${escape(BRAND.supportEmail)}" style="color:#155bff">Contact support</a><br>© ${generated} AfyaDawa. All rights reserved.</td></tr></table></td></tr></table></body></html>`;
  return { subject: `${input.test ? "[TEST] " : ""}${title} — ${input.business} | AfyaDawa`, text, html };
}
