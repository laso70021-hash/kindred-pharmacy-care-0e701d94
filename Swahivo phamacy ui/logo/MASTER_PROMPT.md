# SWAHIVO — Reports, Inventory Management, User Invitations & Multi-Pharmacy Operations

**MANDATORY IMPLEMENTATION PROMPT — EXISTING SaaS APPLICATION**

## ROLE AND MISSION
You are the lead full-stack engineer and CloudHike security architect responsible for upgrading the EXISTING SWAHIVO multi-tenant pharmacy SaaS. Inspect the existing repository, schema, roles, routes, components, UI reference assets, authentication, RLS policies, APIs, and actual user workflows before changing code. Deliver functioning application features, not a prototype or a collection of navigational cards.

**Crucial interpretation of the attached DukaDawa screenshots:** Treat the screenshots as a specification of **report types** and **inventory module functionality**. **DO NOT CLONE THEIR LAYOUT, BRAND, SIDEBAR, COLORS, TYPOGRAPHY OR PAGE STRUCTURE.** Retain the existing approved SWAHIVO branding and dashboard design. Incorporate the functional modules into the already-existing SWAHIVO screens, navigation and data model. Avoid duplicate screens. The supplied first screenshot shows 10 report types; the second shows 7 inventory workflows.

## STACK AND NON-NEGOTIABLE REQUIREMENTS
- Existing Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui and Lucide React (reuse installed libraries and existing patterns).
- **Existing CloudHike PostgreSQL, native application authentication, private CloudHike storage, RLS and secure server APIs. All backend changes must use the existing CloudHike project.**
- Use existing schema, product and batch records, business/pharmacy organization model, subscriptions and authorization logic. Inspect before adding any tables. Make additive, reversible migrations; back up production data. Do not reset or re-seed production.
- Every UI action must execute a real authorized workflow and return an accurate loading, success, or failure state. No mock production numbers, inert cards, fake reports, simulated “database transaction logged” messages or duplicate data sources.
- No global “Switch Role.” Account roles are issued through permissions/memberships. **Pharmacy selector** means choosing a pharmacy the user is authorized to work in; it does NOT change the account's identity or grant a role.
- Review and enforce CloudHike Postgres RLS and minimal `GRANT` permissions for exposed tables. Use the CloudHike server database or storage credentials only on a trusted server and never in frontend bundles; never authorize using user-editable metadata. Use scoped membership checks for all read and write operations.
- All product, prescription, sales and patient data access must be limited to authenticated, authorized users, with relevant audit trails. Export endpoints must enforce the same scope as on-screen queries.

## MODULE A — REPORTS (10 TYPES EXACTLY AS SHOWN IN FIRST REFERENCE)
Build the following report destinations in SWAHIVO's **existing Reports module**. Each report must have a proper destination, not just a display card. Use the screenshots only to extract the requested types:

| Report | Source and real functionality |
| --- | --- |
| 1. Sales Report | Completed walk-in/POS sales and related transactions; transaction detail, tax/discount/refund rules, tender breakdown and totals; recognize reversals correctly. |
| 2. Tracked Sales Report | Sales linked to orders/customers, delivery, invoices, or other existing tracked-sale records. Inspect the actual schema and define “tracked” from its real source; do not invent a fictitious tracked-sales table. |
| 3. Product Sales Report | Product/variant-level quantities, units, sold value, cost of goods actually sold, gross margin, and links to source sales lines. |
| 4. Dormant Stock Report | Products or batches with no or low movement over a configurable period (e.g., 30/60/90 days) using real movement history; flag never-sold stock separately if appropriate. |
| 5. Top Selling Report | Ranked top products by volume, revenue or gross profit, with branch and time filters, and transparent ranking basis. |
| 6. Stock Balance Report | Opening stock + recorded inward movements − recorded outward movements, current sellable/on-hold/expired stock as applicable, batch quantities and stock value. |
| 7. Stock In & Out Report | Receive, sale, dispensing, return, transfer and adjustment ledger with date, source document, operator, quantities, and before/after balances where captured. |
| 8. Product with Batch Movement | Batch-level traceability, supplier, batch/lot, expiry, incoming, outgoing, transfers, disposal/adjustments, current balance, and document links. |
| 9. Expenses Report | Recorded expenses with categories, currency, amount, payment method, approver and business/branch; totals and period comparisons. |
| 10. Shift Management Report | Employee scheduled coverage, actual clock-in/out, break and extension intervals, shift transfer chain, POS receipts, cash reconciliation and scoped activity history. |

**Every report page must provide:**
1. A functioning **calendar** for From/To dates, with Today, Yesterday, Last 7 Days, Last 30 Days, This Month, Last Month and Custom Range shortcuts; correct timezone display, inclusive period boundaries, validation and clear/reset.
2. Selectors for current pharmacy and eligible branch; authorized Owners/Managers can choose “All permitted pharmacies” for consolidated reporting without leaking another tenant's records. Where useful, staff, product, status, supplier, category and batch filters.
3. Source-backed KPI totals, sortable/searchable and paginated detail, exportable CSV and print/PDF, appropriate bar/line/pie charts and click-through drill-down to transaction/batch/shift entries.
4. Accurate empty/loading/error states; no hardcoded example rows, default fabricated charts or fake timestamps. If no source records exist, show “No records for this period.”
5. Permissions verified at query/API/RLS level, not just hidden tabs. Sensitive clinical/financial fields remain role-gated.
6. Server-calculated finance: **COGS from products actually sold**, never from full unsold inventory value; profit and refunds consistent with the ledger; currency = TZS unless configured differently.
7. For consolidated reports, include only the authenticated user's permitted pharmacies; prevent double counting of inter-branch transfers and grouped totals.

## MODULE B — INVENTORY MANAGEMENT (7 WORKFLOWS EXACTLY AS SECOND REFERENCE)
Integrate these into SWAHIVO Inventory Management; preserve the existing SWAHIVO product-canvas layout and existing stock-management functionality. The screenshots identify features only.

1. **View Products** — Working product table using pharmacy-owned catalogues, SKU, strength, units, categories, prices, per-branch quantities, batch/expiry status and the user-approved product management canvas. Functional Add New, Search, Filter, Edit, Download and pagination; new items persist to correct pharmacy catalogue and inventory structures without creating fictitious stock.
2. **Receive Stock** — Inbound stock against approved purchase order or authorized manual receipt; capture supplier, product, unit, batch number, expiry, quantity, buying cost and supporting document; validate inputs; create stock movements and update balances transactionally.
3. **Manage Transfers** — Request, approve (if required), dispatch, receive/reject transfers between authorized branches/pharmacies. Track in-transit quantities, both ends of the transfer, handover timestamps and reconciliation; prohibit receiving more than dispatched or double receiving. Honor business ownership and cross-pharmacy transfer permissions.
4. **Stock Taking** — Create a count session, select branch and scope, freeze or snapshot expected quantities according to existing policy, record physical counts, calculate variances, require authorization, and post audited adjustments only on approval.
5. **Track Losses and Adjustments** — Log expired, damaged, lost, returned, recalled and corrected stock with batch, reason, actor, approval and before/after quantities; do not silently delete stock or omit audit history.
6. **Make Orders** — Supplier purchase order creation, status progression, quantities, commercial terms and approvals; receiving against real orders updates inventory once and only once. Preserve supplier portal integration if it exists.
7. **Pre Order Book** — A tracked preorder/backorder register with customer/requestor, requested items, quantities, expected availability, lifecycle statuses, fulfillment link and history. Do not confuse customer preorder records with purchase orders; map to existing schema if present.

For every inventory mutation, ensure pharmacy/branch membership, roles, server-side validation, transaction consistency, audit history and refetch/refresh persistence. Avoid negative stock unless the app's explicitly approved controlled workflow permits it. Enforce FEFO where relevant to dispensing and POS.

## MODULE C — ADD USERS AND SECURE FIRST LOGIN
The **Dashboard → Users / Staff & Roles → Add New** process must be fully operational:

**Step 1 — Add user form:** Owner or authorized Manager opens the real Add New User dialog/page. Enter legal/display name, email, phone, optional username, requested role, one or more specific pharmacies/branches, and configurable, policy-approved permissions. Validate identifiers and avoid duplicate active memberships. Roles include the existing SWAHIVO roles (do not replace the project's role model with an oversimplified 3-role mock-up).

**Step 2 — Invite and assign:** Store a pending invitation and requested memberships/roles in the existing authorized model (or safe migrations). Only an authorized inviter can issue it; managers cannot assign a role or permission level beyond their own delegation. Maintain inviter, expiry, invitation status and audit trail.

**Step 3 — Send email, never plaintext password:** If the invited email has no native CloudHike account, use the native server-side CloudHike invitation workflow with a configured allowlisted callback URL and branded invite email. Email directs invitee to SWAHIVO's acceptance flow to **Set Password**, not to an email containing a password. If the user already has an account, use a membership invitation and approval flow rather than trying to create a duplicate Auth identity.

**Step 4 — Secure acceptance:** Resolve the invite via native CloudHike single-use email-token verification; validate ownership of the invited email, non-expired/non-revoked state, membership authority and configured redirect. Allow a new user to choose/confirm their password and complete their profile. Activate relevant pending memberships **only after verified acceptance**. Existing users accept membership without replacing their own login credentials. Include Resend, Cancel/Revoke, Expired, Already Accepted and duplicate handling.

**Step 5 — First login and normal login:** Authenticate using native CloudHike authentication. Derive role and pharmacy scope from the server-authoritative memberships/permissions rather than client-chosen values or mutable `user_metadata`. Redirect to the correct existing role dashboard. The new user sees only assigned pharmacies and features; no “Switch Role” UI or fake role selector.

**Step 6 — Lifecycle:** Owner/authorized Manager can review invites, activate/deactivate membership, update allowed permissions, remove a pharmacy assignment and view last login/activities where available. Deactivation must block protected business actions immediately in server checks/RLS; review session revocation needs for sensitive changes. Avoid sending a confirmation claiming email delivery unless the provider has acknowledged success; surface failures/retry options.

**Minimum permissions examples** (must align with existing complete role catalog): Owner = full authority for owned pharmacies subject to platform policies; Pharmacist = authorized clinical/dispensing/inventory/report tasks; Cashier = assigned POS and basic related operations; Manager = delegated branch/pharmacy management; all other existing SWAHIVO roles keep their own scoped permissions. A person can hold memberships in multiple pharmacies, potentially with different permissions per pharmacy, without “Switch Role.”

## MODULE D — ADD ADDITIONAL PHARMACIES & MANAGE MULTIPLE PHARMACIES
Use **Settings → My Pharmacies → Add New Pharmacy** or adapt the existing equivalent route; do not duplicate screens if the project already has a business/branch management module.

**Create/add pharmacy workflow:**
1. Authorized Owner or delegated business admin selects Add New Pharmacy.
2. Enter pharmacy legal/trading name, address, region/country, contacts, regulatory/license information if required, operating hours, timezone and location.
3. Configure pharmacy-specific shelves, selling units, business settings, tax/commercial preferences, stock rules and default branch if applicable.
4. Save through a real authorized transaction with field validation and the application's subscription/branch entitlement checks. Record who created the pharmacy; create settings and branch records consistently. Do not invent regulatory license approval.
5. Add employees to the pharmacy individually or through the secure invitation workflow; assign their pharmacy/branch-specific roles and permissions.

**Pharmacy selector:**
- Show the selector in the existing SWAHIVO top navigation for users assigned to multiple pharmacies. On changing selection, update the authenticated user's **active-pharmacy context** and refetch permitted stock, sales, orders, customers, dashboard metrics and settings.
- A user may select only pharmacies with active, authorized membership. Changing the selector must never grant extra permissions or impersonate another account.
- If a user has only one pharmacy, show it without a meaningless switching control.
- Preserve selected scope across refresh and session changes safely; validate every request server-side rather than trusting an unverified localStorage ID.
- Distinguish **adding an independent pharmacy/business** from **adding another branch of the same pharmacy** based on the existing schema and approved subscription entitlements. Do not assume they are interchangeable.
- Separate operational records for every pharmacy/branch, and preserve tenant boundaries even with shared user memberships.

**Cross-pharmacy reporting:** Owners or specifically authorized delegates may switch between **Single Pharmacy / All Authorized Pharmacies** in the Reports and Overview modules. Aggregate across only their entitled memberships; show grouping/compare by pharmacy; do not merge ownership or expose private records to other tenants. Add time and branch filters, proper transaction/transfer logic, and exports with identical permission boundaries.

## MODULE E — SHIFT MANAGEMENT INTEGRATION
Preserve the existing planned SWAHIVO shift system. Integrate the Shift Management Report with employee activity events, cashier sales and cash reconciliation. Support **Start Shift, Take Break, Resume Shift, Extend Shift, End Shift, Transfer Shift**. For handover, write one server-generated timestamp for outgoing end and incoming coverage start within an atomic transaction; record incoming employee acceptance and **actual attendance** separately. Show both coverage elapsed time and actual paid working time; avoid claiming an employee was physically present before acceptance. Resume timers accurately after refresh. Owner and authorized Manager can inspect each employee's report.

## UI / NAVIGATION RULES
- **Do not clone the screenshot UI**. Preserve existing SWAHIVO design, sidebar, logo, spacing, theme and other pages.
- Add only the specifically requested report types and inventory workflows, mapped to existing routes. Use proper deep links, breadcrumbs and active states; create dedicated pages/tabs in the existing canvas as appropriate.
- No static cards that only show a title; report tiles and inventory actions must navigate/open functional views.
- Make date-picker a real calendar, not a styled input that does nothing.
- Hide unauthorized destinations *and* block unauthorized API/data access.
- Support desktop/tablet/mobile, accessible forms, actionable errors, skeleton/loading/empty states, and export of the actual filtered dataset.

## IMPLEMENTATION PHASES — DO NOT SKIP TESTS
**Phase 0 — Evidence audit:** Enumerate existing relevant routes/pages, APIs/actions, tables/RPCs, RLS policies, user-role mappings, pharmacies/branches, stock transactions and email setup. Produce a "Existing / Missing / Broken / Proposed Fix / Test" matrix. Inspect current app before planning migrations.

**Phase 1 — Reports:** Implement all 10 working reports with real queries, calendar filters, tables, aggregates, charts and exports. Verify COGS and transfer math. Test with authorized and unauthorized users.

**Phase 2 — Inventory:** Implement and test all 7 workflows with proper transactions, statuses, batch movements and reconciliation. Ensure the existing product canvas connects to stock data.

**Phase 3 — Users:** Implement Add New, invitations, branded email, set-password flow, existing-user memberships, role permissions and secure first login; test expiration, reuse and unauthorized invites.

**Phase 4 — Multi-pharmacy:** Implement Add New Pharmacy, setup, membership management, pharmacy selector, isolated operational data and authorized multi-pharmacy reports. Verify the switch updates every dependent view.

**Phase 5 — Shifts and integration:** Connect shift coverage, attendance, activity and reconciliation reports; integrate with permitted staff/branch scope.

**Phase 6 — Regression and release checks:** Run automated frontend, backend, transaction and RLS tests; verify browser navigation, direct URLs, post-refresh persistence, exports, pagination, error states and cross-tenant denial. Use controlled staging/test fixtures only, never fabricated production records.

## MANDATORY TEST MATRIX
- Report filter (single pharmacy, all permitted, month boundary, date range) returns the correct real records; unauthorized cross-pharmacy queries return none/deny.
- All 10 report routes open and provide correct data-backed summaries, detail, drill-down and export.
- Receiving +100 units updates correct branch/batch exactly once; concurrent retries and failed transactions do not duplicate stock.
- Transfer branch A → B reconciles dispatch, in-transit, receipt and quantities without double counting.
- Stock take cannot update inventory without authorized approval and audit trail.
- Invited new user receives a working invitation link, sets a password, signs in, sees only assigned pharmacy and role-specific pages; expired/revoked links fail.
- Existing user can accept a second-pharmacy membership without a duplicate native CloudHike authentication identity.
- User assigned to A/B sees A and B; a user assigned only to A cannot access B by changing URL, query parameters or request bodies.
- Pharmacy selector refreshes POS, inventory, staff and report scope; switch is NOT role change.
- Shift transfer uses identical server handover timestamp for coverage boundaries and distinguishes attendance from coverage.
- Every changed page has no fake success banners, no hardcoded production KPIs and no broken buttons.

## REQUIRED COMPLETION REPORT
For EACH phase return: (a) inspected source files and affected components; (b) files and migrations changed; (c) endpoints/queries/RPCs and RLS policies used; (d) exact test commands run and results; (e) screenshots/browser verification where available; (f) remaining issues with blockers. Do not say "fully implemented" without evidence.

**FINAL DIRECTIVE:** MODIFY THE EXISTING SWAHIVO APP IN PLACE, KEEP ITS DESIGN, USE CLOUDHIKE, IMPLEMENT THE TEN REPORT TYPES AND SEVEN INVENTORY WORKFLOWS, SECURE INVITED-USER FIRST LOGIN, AND ENABLE REAL MULTI-PHARMACY MANAGEMENT. DO NOT COPY DUKADAWA'S UI OR CREATE A SECOND APPLICATION.


