# Swahivo Pharmacy AI — Inventory Manager UI Specification

> **Type:** Screen-by-screen UI and interaction contract, NOT an image mockup or proof of implementation.  
> **Scope:** Authorized branch inventory and physical stock operations.  
> **Design authority:** Approved Swahivo Platform Admin screenshots define common design tokens, dashboard shell, navigation spacing, and component language. The approved Inventory Manager overview screenshot defines this role’s layout and menu; the Admin design does **not** grant admin permissions to this user.  
> **Data:** All listed counts, rows, charts and notices must be populated by authorized CloudHike queries. No hardcoded business statistics or fabricated production records.

## Role-specific shell

- **Navigation:** fixed 248–260px navy sidebar with logo at top, scrollable menu, anchored role/shift/subscription panel when applicable. Menu order below is the page contract, not an invitation to add extra links.
- **Top bar:** fixed 64–72px; breadcrumb, authorized pharmacy/company or branch selector, role badge, notifications and actual signed-in identity. Supplier and customer portals use their appropriate account/marketplace selector.
- **Main canvas:** only this area scrolls; light-gray page background, white rounded cards with subtle shadows, blue active state, status chips, 24px+ desktop padding. Mobile uses an accessible nav drawer and stacked cards.
- **Cross-page controls:** preserve search/filter state in URL where useful; every View All opens a full **server-paginated** route. All actions have proper loading, success, failure and permission-denied states.
- **Clinical privacy:** apply data minimization and role-scoped RLS throughout. Medicine or prescription clinical actions are held for licensed approval when required.

## Sidebar map and individual page canvas
### 01. Dashboard

**Page intent:** Stock health overview. The sidebar highlights **Dashboard**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Total SKU, value, low/expiring/out, receipts and count tasks. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Branch, date, category. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Open alert, receive, count. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_batches, stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Stock valuation uses documented costing method. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 02. Products & Catalogue

**Page intent:** Maintain medicine item records. The sidebar highlights **Products & Catalogue**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Product table, barcode tools, import button. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: SKU, generic, brand, form, strength, pack, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Add/edit, import, merge candidate review. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** products, medicines, aliases. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Preserve medicine master vs branch stock separation. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 03. Stock Management

**Page intent:** Inspect inventory quantities and locations. The sidebar highlights **Stock Management**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Batch grid, location filters, reserved/quarantine. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Medicine, lot, location, on-hand, reserved, sellable. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Move request, adjust with approval. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_batches, inventory_balances. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No direct writable quantity field. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 04. Stock Movements

**Page intent:** Trace every inventory event. The sidebar highlights **Stock Movements**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Chronological ledger with source transaction. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Movement ID, type, batch, qty, actor, reference. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Drill down, export. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Append-only ledger. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 05. Stock Take (Count)

**Page intent:** Run count sessions and reconcile. The sidebar highlights **Stock Take (Count)**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Session header, scanner, expected/actual/variance. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Product, shelf, expected, counted, variance, reviewer. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Create, count, submit, approve by role. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** stock_counts, stock_count_lines, adjustments. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No AI automatic final stock adjustment. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 06. Expiry Management

**Page intent:** Find expiry losses early. The sidebar highlights **Expiry Management**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: 12/6/3/1-month tabs, batch list, risk cards. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Medicine, lot, expiry, qty, risk value. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Quarantine, transfer request, return request. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_batches, expiry_alerts, stock_losses. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No sale of expired stock. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 07. Batch & Serial

**Page intent:** Maintain trackability. The sidebar highlights **Batch & Serial**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Batch directory, lot detail, receipt provenance. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Batch, product, supplier, receive date, expiry, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, flag recall, update permitted metadata. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_batches, receipts. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Lot history immutable for provenance. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 08. Transfers (Between Branches)

**Page intent:** Manage two-sided stock transfers. The sidebar highlights **Transfers (Between Branches)**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Request/dispatch/receive status tabs. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Transfer, origin, destination, batch, qty, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Create, dispatch, verify receipt. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** stock_transfers, transfer_lines, movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Do not count stock at both branches simultaneously. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 09. Suppliers & Receiving

**Page intent:** Receive supplier orders physically. The sidebar highlights **Suppliers & Receiving**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: PO matched lines, goods received notes, variance. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: PO, supplier, ordered, received, rejected, batch. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Receive, record discrepancy, quarantine. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** purchase_orders, goods_receipts, batches. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** PO does not increase stock until receipt. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 10. Reports & Analytics

**Page intent:** Review stock, shrinkage, turnover. The sidebar highlights **Reports & Analytics**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Value, expiry exposure, count accuracy, demand charts. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Metric, branch, category, period. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Filter, drill down, export. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** reporting_views, stock_movements. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Reconcile all reports to stock ledger. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 11. Alerts & Notifications

**Page intent:** Act on safety and supply events. The sidebar highlights **Alerts & Notifications**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Low stock, recall, expiry, delayed PO. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Severity, medicine, batch, due, acknowledged. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Open, acknowledge, create request. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** alerts, notifications. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Escalation rules apply. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 12. Settings

**Page intent:** Manage allowed inventory configuration. The sidebar highlights **Settings**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Reorder thresholds, shelf codes, scanner config. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Setting, value, modified at. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Save within permission. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** inventory_settings, branch_settings. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Config changes audited. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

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
