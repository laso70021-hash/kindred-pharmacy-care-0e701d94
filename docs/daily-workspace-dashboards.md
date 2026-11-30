# Daily business, supplier and team dashboards

The workspace Overview now uses one role-aware daily content layout inspired by the supplied reference. The existing sidebar, logo, modules and role-switching controls are retained. No reference account identity or sample metric was copied into production. Test screenshots use isolated fixtures only.

## Reporting day

The default is the current owner-configured business day, not the previous 30 days or all time. Previous/next/date/Today controls select exactly one reporting day. Boundaries are inclusive start and exclusive end, resolved from the authenticated server clock and versioned operating-time history. The pinned Temporal polyfill resolves DST gaps/overlaps to match PostgreSQL; tests and read-only SQL checks confirm 23/25-hour DST days, later overlap resolution, historical cutoffs and transition-day continuity. Hourly charts sort actual timestamps, including overnight sales, and display non-cumulative bucket amounts.

Pharmacy sales come from daily `sales` rows (refunded bills excluded). Receipts come separately from daily `sale_payments.paid_at`; gross receipt figures do not deduct refunds and need not equal sales issued that day. Product bars use recorded sale-item amounts before invoice-level adjustments. Total Customers counts each recorded order once, including anonymous walk-ins and repeat named customers, as requested.

Supplier sales use confirmed/post-confirmation orders by `reviewed_at` and are attributed to the confirming `reviewed_by` user. These are explicitly confirmed orders, not a bank payments ledger. The order's branch belongs to the buyer, so it is never incorrectly used to filter a supplier warehouse. Supplier sales require organization-wide supplier permissions; warehouse selection still filters inventory.

## Roles and security

Daily reads validate the authenticated user and call existing server permission helpers before loading sales or team aggregates. A claimed owner role in browser state cannot bypass a denied server finance permission: personal sales/payment filters remain applied. Existing RLS and tenant/branch predicates remain authoritative; no schema, policies, roles or customer records were changed.

Owners/authorized managers/finance users see only their permitted sales scope and team comparisons. Cashiers and other users without team-finance permission see their own sales only. Pharmacists get permitted dispensing/queue metrics. Inventory users get current stock snapshots, not financial panels. Riders get only their assigned delivery records; day metrics explicitly use assignment/update timestamps because immutable completion timestamps are not available. Names, quick actions and billing links are permission-gated. Changing business/role/access revision resets the dashboard component so stale tenant detail state is not reused.

Stock, expiry, pending queues and active delivery counts are explicitly current snapshots; the historical date selector does not pretend to reconstruct historical stock. Profit remains unavailable where immutable cost-at-sale snapshots are absent. No fabricated online-sales channel, day/night shift allocation or historical cost is inferred.

## Header actions

The trial badge counts down from the actual trial expiry using synchronized server time. Only the owner or an authorized manager gets the payment link, scoped to the selected business. Staff never get a billing action. The Overview's duplicate trial banner is suppressed; expired/read-only notices remain.

Confirmed off-shift state shows Start Shift, which opens the existing validated start form (opening cash, branch, handover and owner-set planned duration). A current open shift shows End Shift, opening the existing counted-cash reconciliation modal. No clock, login, role view, day rollover or dashboard render starts or ends a shift. Stale/error states never masquerade as confirmed off-shift or live on-shift badges.

## Verification

Automated checks cover periods/cutovers/DST, customer grouping, role visibility, server permission denial, forged browser-role claims, own-user filters, changed sessions, supplier branch semantics, date navigation, trial/payment visibility and manual shift state. Isolated Chromium checks rendered owner, supplier, cashier and inventory views at 1435px and mobile at 390px with zero page errors and no horizontal document overflow. Screenshots were inspected. These fixture checks do not claim an authenticated end-to-end production session was exercised. Existing live customer configuration was not changed for demonstration.
