# Swahivo Pharmacy AI — Master UI Design System

## Visual authority and precedence

The approved Platform Super Admin screenshot is the reference for shared shell, cards, typography, spacing, filters, dense record tables, status badges and actions. The separately approved overview image of each role is the reference for its role-specific menus and content priorities. Where existing project pages depart from these references without explicit approval, repair them with minimal code changes. Do **not** make all users administrators.

## Application shells

- Fixed full-height left navy sidebar (`#061738` with secondary `#102A50`); logo region at top; middle sidebar navigation scrolls internally; contextual role/status card anchored at bottom.
- Fixed top white header with breadcrumb, authorized branch/account selector, current role, real notification count and user menu.
- Only right main canvas scrolls (`min-h-0 flex-1 overflow-y-auto`); on mobile move sidebar into a keyboard-accessible drawer and let panels reflow.
- Main canvas `#F8FAFC`, white cards `#FFFFFF`, bright-blue primary `#0866FF`, dark text `#0B1535`, secondary `#64748B`, borders `#E2E8F0`; green `#16A34A`, amber `#F59E0B`, red `#DC2626` for meaningful state.
- Typography: clean Inter-like sans serif, headings 24–28px, table/action labels 13–15px, metadata 12px; 8px spacing scale; compact desktop charts and dense tables but readable on mobile.
- Avoid unapproved Voice Rx / Clinical AI global sidebar/header buttons; locate approved AI features inside relevant role workflows.

## Shared components, not duplicated business logic

Use a unified AppShell, RoleSidebar, Topbar, Breadcrumbs, BranchSwitcher, PermissionGuard, SubscriptionGuard, FilterToolbar, DateRangePicker, StatCard, DataTable, StatusBadge, DetailDrawer, ConfirmationDialog, FileUploader, AuditTimeline and notification center. Configure them by role and permissions; all data operations use a single canonical set of domain services.

## Standard canvas pattern

1. Breadcrumb and page title with contextual subtitle.
2. Primary action and limited secondary tools (Filter, Export, View All), placed consistently.
3. Real KPI/alert cards if useful; never add empty decorative metrics.
4. Filter/search row including relevant branch/date/status filters.
5. Primary content table, timeline, kanban, POS workspace, document viewer or map depending on function.
6. Contextual details drawer or route; save/submit/approve flows with validation and confirmation.
7. Server-side page counts, pagination and accurate empty/error/loading states.
8. Audit actor, timestamp, source and impact on downstream screens.

## Exact interaction rules

- Sidebar click must route to a **distinct working** page, not just swap the title.
- View All means all **authorized** records through server pagination, not five decorative rows.
- New/Add buttons open real forms; Save writes to the correct table via secure mutation; Cancel writes nothing; approved changes invalidate query caches for affected roles.
- Do not show action controls the user cannot use; backend/RLS must enforce the same decision.
- Dates come from branch timezone/operating-day definition; amounts use decimal-safe money, configured currency and correct tax/refund logic.
- Sensitive medicines, prescriptions and patient information use appropriate clinical access controls and audit trails.
- Offline and GPS data must show freshness/permission state and fail safely; never invent a live route or stock value.

## Security, AI and subscription

- CloudHike Auth is the identity root. Authorize by trusted memberships, professional credentials and explicit capabilities; enforce tenant/branch boundaries through RLS and trusted backend calls.
- Gemini is called only from authenticated server-side actions with secrets stored server-side; AI outputs are traceable suggestions, never automatic prescription, stock, money or order decisions.
- Subscription state and feature entitlements are checked on every protected server mutation; after expiry preserve permitted renewal, support, historical access and legally required records.
- No fictional production claims, no mocked payment settlement, no demo identifiers presented as real licenses.

## Test requirements

Build five **staging-only** fixtures for each applicable domain (businesses, users, medicines, batches, purchase orders, sales, shifts, prescriptions, deliveries). Use valid foreign keys, statuses and expiration dates. Verify a cross-role end-to-end workflow and negative cross-tenant tests; do not seed fake data into production. Each page needs route, search, filter, save, permission, reload, integration and responsive checks.
