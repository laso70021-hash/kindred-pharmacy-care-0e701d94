# Swahivo Pharmacy AI — Pharmacy Manager UI Specification

> **Type:** Screen-by-screen UI and interaction contract, NOT an image mockup or proof of implementation.  
> **Scope:** Assigned pharmacy branch or explicitly delegated branches.  
> **Design authority:** Approved Swahivo Platform Admin screenshots define common design tokens, dashboard shell, navigation spacing, and component language. The approved Pharmacy Manager overview screenshot defines this role’s layout and menu; the Admin design does **not** grant admin permissions to this user.  
> **Data:** All listed counts, rows, charts and notices must be populated by authorized CloudHike queries. No hardcoded business statistics or fabricated production records.

## Role-specific shell

- **Navigation:** fixed 248–260px navy sidebar with logo at top, scrollable menu, anchored role/shift/subscription panel when applicable. Menu order below is the page contract, not an invitation to add extra links.
- **Top bar:** fixed 64–72px; breadcrumb, authorized pharmacy/company or branch selector, role badge, notifications and actual signed-in identity. Supplier and customer portals use their appropriate account/marketplace selector.
- **Main canvas:** only this area scrolls; light-gray page background, white rounded cards with subtle shadows, blue active state, status chips, 24px+ desktop padding. Mobile uses an accessible nav drawer and stacked cards.
- **Cross-page controls:** preserve search/filter state in URL where useful; every View All opens a full **server-paginated** route. All actions have proper loading, success, failure and permission-denied states.
- **Clinical privacy:** apply data minimization and role-scoped RLS throughout. Medicine or prescription clinical actions are held for licensed approval when required.

## Sidebar map and individual page canvas
### 01. Dashboard

**Page intent:** Daily branch performance. The sidebar highlights **Dashboard**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Sales, prescriptions, on-duty staff, stock health, tasks, charts. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Period, branch, operation. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Open pending task, drill down. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, prescriptions, shifts, stock_balances. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No unauthorized all-company or other-branch access. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 02. Sales & POS Overview

**Page intent:** Supervise selling activity. The sidebar highlights **Sales & POS Overview**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Sales chart, cashier roster, refunds requiring review. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Sale, cashier, shift, amount, payment, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View receipt, review refund. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** sales, payments, shifts, refunds. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Manager actions limited to delegated approval. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 03. Inventory & Stock

**Page intent:** Control branch stock operations. The sidebar highlights **Inventory & Stock**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Batch stock table, reorder alerts, adjustment approvals. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Medicine, batch, quantity, expiry, shelf, variance. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Receive, request transfer, approve adjustment. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_batches, stock_movements, stock_adjustments. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Audit all changes; quarantine expired lots. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 04. Purchases & Suppliers

**Page intent:** Manage procurement pipeline. The sidebar highlights **Purchases & Suppliers**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Request queue, supplier quotations, PO and delivery statuses. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Supplier, PO, requested, shipped, received, outstanding. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Create request, approve if delegated, receive. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** purchase_orders, goods_receipts, suppliers. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Supplier acceptance is not stock receipt. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 05. Prescriptions

**Page intent:** Monitor authorized prescription workflow. The sidebar highlights **Prescriptions**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Queues by status, pharmacist assignments, overdue work. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Rx ID, received, prescriber, review status, pharmacist. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Assign or escalate; view permitted metadata. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** prescriptions, pharmacist_verifications. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Manager may not perform clinical verification without credential. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 06. Dispensing

**Page intent:** Track fulfillment operations. The sidebar highlights **Dispensing**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Dispensing queue and completed activity. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Prescription, dispenser, pharmacist approval, batch, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Allocate staff, inspect exception. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** dispensing_records, prescriptions, inventory_batches. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Clinical gates remain required. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 07. Staff & Shifts

**Page intent:** Schedule duty and approve reconciliation. The sidebar highlights **Staff & Shifts**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Roster calendar, shift table, discrepancies. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Staff, shift, in/out, expected cash, counted cash, difference. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Schedule, approve, request explanation. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** staff_schedules, shifts, shift_reconciliations. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Never modify a completed sale to force a drawer match. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 08. Branches

**Page intent:** View manager-authorized locations. The sidebar highlights **Branches**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Branch selector, contacts and delegated status. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Branch, address, supervisor, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, switch authorized branch. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** branches, memberships. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No branch creation unless specifically granted. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 09. Customers

**Page intent:** Handle customer requests safely. The sidebar highlights **Customers**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Customer directory, service cases and order issues. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Customer, last order, case status, assigned employee. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, resolve, contact. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** customers, support_cases, orders. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Respect patient data minimization. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 10. Reports & Analytics

**Page intent:** Understand branch operations. The sidebar highlights **Reports & Analytics**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Sales, stockout, shrinkage, staffing, cash reports. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Metric, date, branch, trend. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Filter, export, drill down. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** reporting_views, sales, stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Derive trends from canonical records. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 11. Expenses

**Page intent:** Capture authorized branch costs. The sidebar highlights **Expenses**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: New Expense action, expense list and approval queue. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Expense, category, branch, amount, paid, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** New Expense, edit draft, submit. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** expenses, expense_approvals. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Cash drawer payout and accrual are distinct. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 12. Compliance & Safety

**Page intent:** Track inspections and regulated medicine issues. The sidebar highlights **Compliance & Safety**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Expiry, recall, unresolved professional checks. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Finding, severity, assigned, due, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Escalate, attach evidence, resolve authorized issue. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** compliance_issues, medicine_recalls, audit_logs. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Do not offer regulatory powers to ordinary managers. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 13. Settings

**Page intent:** Configure permitted local preferences. The sidebar highlights **Settings**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Opening hours, branch contact, receipt options. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Setting, current value, last modified. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Save allowed settings. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** branch_settings, audit_logs. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Cannot edit platform global configuration. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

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
