# Swahivo Pharmacy AI — Accountant UI Specification

> **Type:** Screen-by-screen UI and interaction contract, NOT an image mockup or proof of implementation.  
> **Scope:** Authorized business finance and settlement records.  
> **Design authority:** Approved Swahivo Platform Admin screenshots define common design tokens, dashboard shell, navigation spacing, and component language. The approved Accountant overview screenshot defines this role’s layout and menu; the Admin design does **not** grant admin permissions to this user.  
> **Data:** All listed counts, rows, charts and notices must be populated by authorized CloudHike queries. No hardcoded business statistics or fabricated production records.

## Role-specific shell

- **Navigation:** fixed 248–260px navy sidebar with logo at top, scrollable menu, anchored role/shift/subscription panel when applicable. Menu order below is the page contract, not an invitation to add extra links.
- **Top bar:** fixed 64–72px; breadcrumb, authorized pharmacy/company or branch selector, role badge, notifications and actual signed-in identity. Supplier and customer portals use their appropriate account/marketplace selector.
- **Main canvas:** only this area scrolls; light-gray page background, white rounded cards with subtle shadows, blue active state, status chips, 24px+ desktop padding. Mobile uses an accessible nav drawer and stacked cards.
- **Cross-page controls:** preserve search/filter state in URL where useful; every View All opens a full **server-paginated** route. All actions have proper loading, success, failure and permission-denied states.
- **Clinical privacy:** apply data minimization and role-scoped RLS throughout. Medicine or prescription clinical actions are held for licensed approval when required.

## Sidebar map and individual page canvas
### 01. Dashboard

**Page intent:** Financial health. The sidebar highlights **Dashboard**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Revenue, COGS, expenses, receivables, payables, charts. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Period, branch, account. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View ledger, reconcile. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** financial_entries, sales, expenses. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Accrual versus payment timing correctly separated. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 02. Transactions

**Page intent:** Inspect double-entry/ledger events. The sidebar highlights **Transactions**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Chronological ledger and filters. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Journal, date, account, debit, credit, source. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View supporting record, export. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** financial_entries, journal_lines. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No editable posted totals. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 03. Sales & Receipts

**Page intent:** Reconcile revenue and customer payments. The sidebar highlights **Sales & Receipts**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Sales detail, payment method reconciliation. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Sale, invoice, gross, tax, refunds, settled. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, allocate, investigate. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, payments, refunds. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Revenue not identical to cash receipts. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 04. Purchases & Payables

**Page intent:** Track supplier obligations. The sidebar highlights **Purchases & Payables**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: PO/receipt/invoice reconciliation and aging. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Supplier, invoice, received, due, outstanding. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Match, approve payment if permitted. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** purchase_orders, goods_receipts, supplier_invoices. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Receipt and invoice amount differences flagged. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 05. Expenses

**Page intent:** Manage operating expenditure. The sidebar highlights **Expenses**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: New Expense button, approvals, category chart. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Expense, category, branch, amount, paid, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** New, submit, approve if delegated. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** expenses, expense_approvals. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Expense vs cash payout separated. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 06. Supplier Payments

**Page intent:** Settle supplier invoices safely. The sidebar highlights **Supplier Payments**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Payment queue, statements, allocation panel. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Payee, invoice, due, amount, verified, method. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Record verified payment, allocate. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** supplier_payments, payable_allocations. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No duplicate allocation. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 07. Customer Payments

**Page intent:** Reconcile permitted receivables. The sidebar highlights **Customer Payments**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Receivables, partial payments, aging. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Customer, invoice, due, received, balance. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Allocate payment, issue statement. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** receivables, payment_allocations. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Respect clinical/customer privacy. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 08. Bank & Cash

**Page intent:** Review drawer and bank movement. The sidebar highlights **Bank & Cash**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Account balances, import/reconciliation status. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Account, date, reference, amount, matched. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Import, match, reconcile. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** cash_movements, bank_transactions. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Never imply gateway confirmation without provider evidence. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 09. Reconciliation

**Page intent:** Resolve mismatches. The sidebar highlights **Reconciliation**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Matching workspace with difference and exceptions. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Source, expected, observed, variance, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Review, resolve with journal. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** reconciliations, journal_lines. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Journal correction requires approval and audit. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 10. Financial Reports

**Page intent:** Produce P&L, balance, cash flow. The sidebar highlights **Financial Reports**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Report selector, table, chart, export. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Account, period, debit, credit, balance. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Generate, export, drill down. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** financial_entries, report_definitions. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Use consistent currency and valuation policy. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 11. Tax & Compliance

**Page intent:** Prepare tax information. The sidebar highlights **Tax & Compliance**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Applicable tax schedules, liabilities, supporting documents. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Tax type, period, collected, due, filed. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Prepare draft, export, record filing. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** tax_entries, invoices. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Never claim government filing without real integration. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 12. Budgets & Targets

**Page intent:** Track planned vs actual. The sidebar highlights **Budgets & Targets**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Budget editor, variance chart and alerts. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Category, period, budget, actual, variance. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Create budget, review. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** budgets, financial_entries. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No auto-post to general ledger. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 13. Settings

**Page intent:** Configure allowed finance preferences. The sidebar highlights **Settings**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Report templates, account display, notifications. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Setting, value. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Save with audit. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** finance_settings. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No unapproved tax/ledger policy changes. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

## Inter-dashboard integration

Use the same canonical CloudHike records as other roles. A sale recorded at POS updates authorized owner/manager/accountant reporting and inventory movements; prescription verification propagates to permitted dispenser workflow; purchase order acceptance travels between pharmacy and supplier; delivery events reach riders and authorized customers. Do not create shadow copies of transactions merely for dashboard cards.

## Explicit implementation guardrails

1. Do not substitute the Platform Admin sidebar for this role’s menu.
2. Do not generate new unrelated primary sidebar entries.
3. Do not clone each dashboard into an independent backend application.
4. Do not use client-provided role or tenant IDs as proof of authority.
5. Do not expose AI-provider or CloudHike secret keys in browser bundles.
6. Do not label simulated payments, GPS tracking, integrations, healthcare compliance or clinical signoff as real.
7. Preserve original reference proportions and component styling while permitting responsive adaptations.
8. Never delete production records when a subscription expires; allow approved renewal and historical export paths.

## Definition of done

The dashboard is complete only when every sidebar route opens a distinct page, every permitted action persists to the authorized CloudHike backend, lists reconcile with detail pages, RLS denies unauthorized access, subscriptions/permissions are enforced server-side, and end-to-end tests pass on actual staging records. Record blockers honestly.
