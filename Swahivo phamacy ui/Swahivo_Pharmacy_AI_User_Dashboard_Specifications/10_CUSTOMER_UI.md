# Swahivo Pharmacy AI — Customer UI Specification

> **Type:** Screen-by-screen UI and interaction contract, NOT an image mockup or proof of implementation.  
> **Scope:** Own orders, prescriptions and saved pharmacies.  
> **Design authority:** Approved Swahivo Platform Admin screenshots define common design tokens, dashboard shell, navigation spacing, and component language. The approved Customer overview screenshot defines this role’s layout and menu; the Admin design does **not** grant admin permissions to this user.  
> **Data:** All listed counts, rows, charts and notices must be populated by authorized CloudHike queries. No hardcoded business statistics or fabricated production records.

## Role-specific shell

- **Navigation:** fixed 248–260px navy sidebar with logo at top, scrollable menu, anchored role/shift/subscription panel when applicable. Menu order below is the page contract, not an invitation to add extra links.
- **Top bar:** fixed 64–72px; breadcrumb, authorized pharmacy/company or branch selector, role badge, notifications and actual signed-in identity. Supplier and customer portals use their appropriate account/marketplace selector.
- **Main canvas:** only this area scrolls; light-gray page background, white rounded cards with subtle shadows, blue active state, status chips, 24px+ desktop padding. Mobile uses an accessible nav drawer and stacked cards.
- **Cross-page controls:** preserve search/filter state in URL where useful; every View All opens a full **server-paginated** route. All actions have proper loading, success, failure and permission-denied states.
- **Clinical privacy:** apply data minimization and role-scoped RLS throughout. Medicine or prescription clinical actions are held for licensed approval when required.

## Sidebar map and individual page canvas
### 01. Dashboard

**Page intent:** Shopping and care coordination summary. The sidebar highlights **Dashboard**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Active orders, saved pharmacies, Rx status, delivery updates. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Date, own orders. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Find medicine, upload Rx. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** orders, prescriptions, saved_pharmacies. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Only own records; not an endorsement of self-medication. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 02. Find Medicines

**Page intent:** Search eligible items and verified availability. The sidebar highlights **Find Medicines**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Search bar, category chips, pharmacy results, stock badges. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Medicine, form, strength, pharmacy, stock, price. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View, request quote, order if eligible. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** products, pharmacies, branch_inventory. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Do not display restricted medicine as freely purchasable. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 03. Upload Prescription

**Page intent:** Submit document for professional verification. The sidebar highlights **Upload Prescription**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Secure upload, preview, consent, review status. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Document, upload date, pharmacy, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Upload, replace draft, submit. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** prescriptions, private_storage. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Only verified professional can approve dispensing. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 04. My Orders

**Page intent:** Track own purchases and fulfillment. The sidebar highlights **My Orders**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Tabs and order history cards. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Order, pharmacy, items, total, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Track, cancel when allowed, view receipt. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** orders, payments. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Payment and fulfillment statuses distinct. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 05. Delivery Tracking

**Page intent:** View delivery timeline. The sidebar highlights **Delivery Tracking**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Map when consented, pickup/dropoff, rider status. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Order, last event, estimated arrival, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Refresh, contact support. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** delivery_events, delivery_locations. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Never fabricate active GPS or ETA. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 06. Saved Pharmacies

**Page intent:** Manage preferred pharmacy list. The sidebar highlights **Saved Pharmacies**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Favorites cards and locations. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Pharmacy, region, hours, verified status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Save/remove, open page. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** saved_pharmacies, pharmacies. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No fake ratings. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 07. AI Assistant

**Page intent:** Ask informational questions. The sidebar highlights **AI Assistant**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Chat box, source cards, pharmacy locator. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Question, sources, related pharmacy. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Ask, open verified source. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** ai_conversations, medicine_reference. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No autonomous diagnosis/prescribing. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 08. Messages

**Page intent:** Communicate with assigned pharmacy. The sidebar highlights **Messages**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Inbox, threads, order context. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Thread, pharmacy, last message. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Reply, upload permitted attachment. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** messages. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Protected patient data. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 09. Payments

**Page intent:** Review own payment history. The sidebar highlights **Payments**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Method tabs, invoices, refunds. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Payment, order, date, amount, status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** View receipt, report issue. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** payments, refunds. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** No fictional confirmations. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

**Acceptance check:** Navigate to this menu and refresh directly; query five controlled, relationally valid **staging** fixtures where feasible; test search, filter, pagination, primary action, cancellation, unauthorized action, cross-tenant restriction, and the downstream screen affected by the write. Record the observed CloudHike row IDs and test results; never claim success based on static UI only.

### 10. Profile & Settings

**Page intent:** Manage account and privacy choices. The sidebar highlights **Profile & Settings**, retains the role shell, and updates the breadcrumb and page title without changing the global navigation.

**Visual composition:** Title and one-sentence summary at upper left; contextual primary action at upper right. Below: Address book, contacts, privacy, notifications. Use the approved Admin design language for cards, filter row, tables, colored badges and pagination, but tailor panel structure to this workflow. Show skeletons during loading and an instructional empty-state when no authorized records exist.

**Table/detail contract:** Responsive main list with applicable columns or detail properties: Field, value, consent status. A row opens a proper record detail, side drawer or dedicated route; support search, status/date filters, page size and View All where appropriate. On narrow screens, convert dense rows to cards with equivalent information and actions.

**Buttons and flow:** Update, request export/deletion. Actions must open fully implemented forms, validation steps and confirmations; mutation results must refresh relevant lists/KPIs. A cancelled form must not write records; an approval or irreversible action must record its actor and reason when relevant.

**Real CloudHike sources:** profiles, addresses, consents. Reuse actual table names if they differ; check existing schema, joins, views, RLS and server mutations before creating new structures. Scope all queries to the current authorized tenant/branch/user and keep database state canonical.

**Permission/safety rule:** Sensitive data protection and retention. Any prohibited action must be hidden **and** blocked server-side. On an authorization failure, show a clear denial rather than an empty fake success.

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
