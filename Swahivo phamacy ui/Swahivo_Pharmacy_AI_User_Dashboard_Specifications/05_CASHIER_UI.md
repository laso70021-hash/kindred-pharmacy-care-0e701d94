# Swahivo Pharmacy AI — Cashier UI Specification

> **Type:** Screen-by-screen UI and interaction contract, NOT an image mockup or proof of implementation.  
> **Scope:** Assigned branch POS and own shift.  
> **Design authority:** Approved Swahivo Platform Admin screenshots define common design tokens, dashboard shell, navigation spacing, and component language. The approved Cashier overview screenshot defines this role’s layout and menu; the Admin design does **not** grant admin permissions to this user.  
> **Data:** All listed counts, rows, charts and notices must be populated by authorized CloudHike queries. No hardcoded business statistics or fabricated production records.

## Role-specific shell

- **Navigation:** fixed 248–260px navy sidebar with logo at top, scrollable menu, anchored role/shift/subscription panel when applicable. Menu order below is the page contract, not an invitation to add extra links.
- **Top bar:** fixed 64–72px; breadcrumb, authorized pharmacy/company or branch selector, role badge, notifications and actual signed-in identity. Supplier and customer portals use their appropriate account/marketplace selector.
- **Main canvas:** only this area scrolls; light-gray page background, white rounded cards with subtle shadows, blue active state, status chips, 24px+ desktop padding. Mobile uses an accessible nav drawer and stacked cards.
- **Cross-page controls:** preserve search/filter state in URL where useful; every View All opens a full **server-paginated** route. All actions have proper loading, success, failure and permission-denied states.
- **Clinical privacy:** apply data minimization and role-scoped RLS throughout. Medicine or prescription clinical actions are held for licensed approval when required.

## Sidebar map and individual page canvas
### 01. Dashboard

**Page intent:** Own shift overview. The sidebar highlights **Dashboard**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Sales, receipts, returns, cash drawer, quick POS. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Today, shift, payment method. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** New Sale, end shift. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, payments, shifts, cash_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Only own shifts and granted shared register scope. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 02. New Sale (POS)

**Page intent:** Complete permitted checkout quickly. The sidebar highlights **New Sale (POS)**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Search scanner, product tiles, cart, tender, customer, receipt. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: SKU, name, batch, stock, price, tax, line total. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Add, hold, apply allowed discount, pay, print. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, sale_items, payments, stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Prescription gate, idempotent checkout, payment validation. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 03. Sales History

**Page intent:** Find previous authorized sales. The sidebar highlights **Sales History**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Searchable date/shift list. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Receipt, time, amount, method, customer, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, reprint, request refund. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, receipts. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Cashier cannot see unrelated branch private sales. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 04. Receipts

**Page intent:** Issue and reprint sales documents. The sidebar highlights **Receipts**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Receipt search and print preview. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Number, sale, date, amount, template. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Open, print, download. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** receipts, sales. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Receipt IDs immutable and company-branded. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 05. Returns & Refunds

**Page intent:** Initiate controlled refunds. The sidebar highlights **Returns & Refunds**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Original sale lookup, reason, items, decision status. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Receipt, medicine, qty, refund amount, approval. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Request, review status. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** returns, refunds, stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Returned medicine quarantined until disposition. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 06. Customer Lookup

**Page intent:** Find permitted customer accounts. The sidebar highlights **Customer Lookup**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Name/phone search and order association. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Customer, contact, consent, account status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Select customer, create as authorized. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** customers, consents. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Do not display clinical history in cashiers UI. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 07. Payments

**Page intent:** Review own tender and exceptions. The sidebar highlights **Payments**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Payment summary, unsettled list, method tabs. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Reference, sale, method, amount, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Retry verified operation, flag discrepancy. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** payments, payment_attempts. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Manual entry never masquerades as gateway settlement. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 08. Price Check

**Page intent:** Look up actual price and stock. The sidebar highlights **Price Check**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Barcode scanner and result tile. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Medicine, pack, price, availability. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Scan, add to new cart. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** products, prices, inventory_balances. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Respect regulated item eligibility. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 09. My Shift

**Page intent:** Track opening float and reconciliation. The sidebar highlights **My Shift**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Open/close flow, drawer transactions, handover. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Shift, open time, float, cash sales, payouts, counted. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Start, close, submit cash count. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** shifts, cash_movements, shift_reconciliations. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Business-day boundary, no deleting sales. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 10. Reports (My Sales)

**Page intent:** Review own authorized performance. The sidebar highlights **Reports (My Sales)**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Daily totals, method split, hourly chart. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Period, transactions, amount, refunds. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Filter, export where permitted. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, shifts, reporting_views. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No cross-employee history by default. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 11. Notifications

**Page intent:** See POS and shift alerts. The sidebar highlights **Notifications**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Alerts list and acknowledgment. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Notice, priority, time. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Acknowledge, open related record. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** notifications. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Read scope limited by user and branch. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 12. Settings

**Page intent:** Configure own POS preferences. The sidebar highlights **Settings**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Printer status, keyboard shortcuts, profile. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Preference, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Save, test printer. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** preferences, device_settings. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No tenant security policy changes. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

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
