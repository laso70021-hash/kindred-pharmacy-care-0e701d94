export interface OperationalEmailInput {
  businessId: string;
  business: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  period: { start: string; end: string };
  sales?: { count: number; total: number } | undefined;
  expenses?: { count: number; total: number } | undefined;
  orders?: { count: number; total: number } | undefined;
  stock?: { currentUnits: number; expiredUnits: number; expiringWithin30Days: number } | undefined;
  insights: string;
  test?: boolean;
}
const escape = (value: string) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function operationalReportEmail(input: OperationalEmailInput) {
  const titles = { daily: 'Daily Operational Report', weekly: 'Weekly Business Review', monthly: 'Monthly Performance Report' };
  const accents = { daily: '#155bff', weekly: '#087f78', monthly: '#7040b0' };
  const title = titles[input.frequency];
  const accent = accents[input.frequency];
  const date = (value: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Dar_es_Salaam', dateStyle: 'long', timeStyle: 'short' }).format(new Date(value));
  const money = (value: number | undefined) => value == null ? 'N/A — unavailable' : `TZS ${value.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const count = (value: number | undefined) => value == null ? 'N/A — unavailable' : value.toLocaleString('en-TZ');
  const financial = [
    ['Total Sales Revenue', money(input.sales?.total)], ['Sales Transactions', count(input.sales?.count)],
    ['Total Expenses', money(input.expenses?.total)], ['Expense Transactions', count(input.expenses?.count)],
    ['Total Order Value', money(input.orders?.total)], ['Total Orders', count(input.orders?.count)],
    ['Average Medicine Price (AMP)', 'N/A — verified medicine quantities unavailable'],
  ];
  const inventory = [
    ['Current Stock', `${count(input.stock?.currentUnits)}${input.stock ? ' units' : ''}`],
    ['Expired Stock', `${count(input.stock?.expiredUnits)}${input.stock ? ' units' : ''}`],
    ['Stock Expiring Within 30 Days', `${count(input.stock?.expiringWithin30Days)}${input.stock ? ' units' : ''}`],
  ];
  const unavailable = ['Product-level inventory and stock valuation.', 'Detailed sales, expenses and order records.', 'Opening and closing cash balances.', 'Payment method breakdown.', 'Supplier and customer activity.', 'Employee shifts and performance records.', 'Historical inventory movements.'];
  const actions = [
    ['High Priority — Verify Operational Records', 'Confirm whether recorded zero activity reflects actual business operations or incomplete data entry.'],
    ['Inventory Management', 'Update product records, stock quantities, batch numbers, verified manufacturer expiry dates and inventory values.'],
    ['Financial Management', 'Record all sales, expenses, orders and payments accurately to support daily reconciliation.'],
    ['Staff & Shift Management', 'Record attendance and cash declarations where Shift Manager is enabled. Authorized management should review reconciliation.'],
  ];
  const url = new URL('https://www.afyadawa.co.tz/pharmacy');
  url.searchParams.set('id', input.businessId);
  const preferences = new URL(url); preferences.hash = 'settings';
  const period = `${date(input.period.start)} – ${date(input.period.end)} (EAT; end exclusive)`;
  const stockNote = !input.stock || input.stock.currentUnits === 0
    ? 'Requires verification. No product-level inventory information is included. Recorded zero stock is not confirmation that the business has no physical inventory.'
    : 'Recorded stock is current at generation time, not a historical closing balance. Product-level quantities and valuation require dashboard review.';
  const table = (rows: string[][], second: string) => `<table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left;padding:12px;background:#eef2f8">Metric</th><th style="text-align:right;padding:12px;background:#eef2f8">${second}</th></tr></thead><tbody>${rows.map(([key, value]) => `<tr><td style="padding:12px;border-bottom:1px solid #e2e8f0">${escape(key!)}</td><td style="padding:12px;border-bottom:1px solid #e2e8f0;text-align:right">${escape(value!)}</td></tr>`).join('')}</tbody></table>`;
  const section = (heading: string, body: string) => `<section style="margin-top:28px"><h2 style="font-size:18px;color:${accent}">${heading}</h2>${body}</section>`;
  const footer = 'This automatically generated report is based on available business records. AI insights support business decisions and must be verified against operational records. You receive this email as an authorized recipient; manage reporting preferences in your account.';
  const text = [input.test ? 'TEST REPORT — synthetic QA figures; not actual business activity.' : '', 'AfyaDawa · Business Intelligence & Operational Reporting', title, 'Dear Business Owner,', `Your ${input.frequency} operational report for ${input.business} is ready.`, `Business: ${input.business}`, `Reporting period: ${period}`, 'Currency: Tanzanian Shilling (TZS)', `Report frequency: ${input.frequency}`, '01. Financial Performance', ...financial.map(r => r.join(': ')), '02. Inventory Overview', ...inventory.map(r => r.join(': ')), stockNote, '03. AI Business Insights', input.insights, '04. Data Availability', 'Not included in this summary:', ...unavailable, '05. Recommended Actions', ...actions.map(r => r.join(': ')), `View Business Dashboard: ${url.href}`, `Manage reporting preferences: ${preferences.href}`, 'Thank you for choosing AfyaDawa.', footer, `© ${new Date(input.period.end).getUTCFullYear()} AfyaDawa. All rights reserved.`].filter(Boolean).join('\n\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#172033;line-height:1.6"><div style="max-width:680px;margin:24px auto;background:#fff;border-radius:14px;overflow:hidden"><header style="padding:28px;background:${accent};color:white"><img src="https://www.afyadawa.co.tz/brand/afyadawa_logo.png" alt="Afyadawa" width="200" style="display:block;max-width:100%;height:auto;background:#fff;padding:8px;border-radius:8px" /><div>Business Intelligence &amp; Operational Reporting</div></header><main style="padding:28px">${input.test ? '<p style="padding:12px;background:#fff4cf;font-weight:bold">TEST REPORT — synthetic QA figures; not actual business activity.</p>' : ''}<h1 style="font-size:25px">${title}</h1><p>Dear Business Owner,</p><p>Your ${input.frequency} operational report for <strong>${escape(input.business)}</strong> is ready. Below is a summary of business performance, inventory status and recommended actions.</p><p><strong>Business:</strong> ${escape(input.business)}<br><strong>Reporting period:</strong> ${escape(period)}<br><strong>Currency:</strong> Tanzanian Shilling (TZS)<br><strong>Report frequency:</strong> ${input.frequency}</p>${section('01. Financial Performance', table(financial, 'Recorded Value'))}${section('02. Inventory Overview', table(inventory, 'Recorded Quantity') + `<p><strong>Inventory status:</strong> ${escape(stockNote)}</p>`)}${section('03. AI Business Insights', input.insights.split(/\n+/).filter(Boolean).map(p => `<p>${escape(p)}</p>`).join(''))}${section('04. Data Availability', '<p>The following detail is not included in this summary:</p><ul>' + unavailable.map(v => `<li>${escape(v)}</li>`).join('') + '</ul>')}${section('05. Recommended Actions', actions.map(([heading, body]) => `<p><strong>${escape(heading!)}</strong><br>${escape(body!)}</p>`).join(''))}${section('Access Your Business Dashboard', `<p>Sign in with your authorized business account to review records and detailed reports.</p><a href="${escape(url.href)}" style="display:inline-block;padding:14px 22px;border-radius:8px;background:${accent};color:white;text-decoration:none;font-weight:bold">View Business Dashboard</a>`)}<p>Thank you for choosing AfyaDawa.<br><strong>AfyaDawa Business Intelligence</strong><br>AI-Powered Pharmacy &amp; Business Management</p></main><footer style="padding:24px;background:#eef2f8;font-size:12px;color:#526078"><p>${footer}</p><a href="${escape(preferences.href)}">Manage reporting preferences</a><p>© ${new Date(input.period.end).getUTCFullYear()} AfyaDawa. All rights reserved.</p></footer></div></body></html>`;
  return { subject: `${input.test ? '[TEST] ' : ''}${title} — ${input.business} | AfyaDawa`, text, html };
}
