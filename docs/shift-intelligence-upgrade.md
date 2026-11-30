# Shift Manager and Sales Intelligence upgrade

Implementation in progress. This is a repository implementation record, not a completion claim.

## Scope and references

The three user request attachments are byte-identical (SHA-256 `0f96e929ac58bf277e719b35a381364d6606d59c87351d97f1b39fa7b6677332`). The nine-page Sales & Ranking PDF contains Home, Revenue, Ranking and seven Revenue theme references. Reference renders are local QA artifacts under `tmp/pdfs/sales-ranking-reference/`.

Extend existing attendance, roster, blind reconciliation, opening hours, notification, email delivery, documents, access roles and subscription modules. Preserve cashier blind closing. Financial report access requires server authorization and branch scope; card preferences cannot grant permissions. Keep existing subscription prices.

## Delivery checklist

- [x] Inspect repository architecture, live schema, existing permissions, financial source records and reference layouts.
- [ ] Operational settings, per-employee policies and mandatory-shift enforcement.
- [ ] Safe expiry suggestions and verification; separate unique internal batch references.
- [ ] Audited proforma defaults applied to new documents only.
- [ ] Persisted user card ordering, visibility and report theme preferences.
- [ ] Configurable sales targets and authorized progress calculations.
- [ ] Authorized reporting source, historical attribution and explicit data-coverage rules.
- [ ] Shared deterministic server calculation engine and financial accuracy tests.
- [ ] Three report views, seven PDF-derived themes, interactive filters and hierarchy.
- [ ] Shift Manager, inbox, employee reporting and reports centre using existing modules.
- [ ] PDF (exactly three analytical pages), Excel, CSV, print and secure sharing.
- [ ] Notification/email settings, recipients, deduplication and delivery verification.
- [ ] Configurable plan entitlements and AI tools using the same report calculations.
- [ ] Dashboard, landing and pricing integration after functionality is verified.
- [ ] Security, financial, responsive and visual QA; production deployment.

## Important existing-data limits

Historical sale items can lack reporting snapshots. Historical costs and channels remain unavailable when not recorded; current buying/selling prices must not replace transaction values. Medicine classification prefers the sale snapshot, then explicit linked-product classification, then recognized medicine categories. Current catalogue fallback is identified in coverage notes, and unknown/non-medicine lines are excluded from AMP. Supplier orders cannot be attributed to the buyer employee as a supplier salesperson.

## Verification and delivery record

Applied migrations so far:

- `20261130100457_shift_intelligence_foundation.sql`: permission catalogue, plan feature flags, operational settings API, targets, user preferences, generated-report metadata.
- `20261130100944_shift_operational_enforcement.sql`: guarded settings writes, POS active/break/overnight/duration checks, opening-cash policy, transaction-time reporting snapshots.
- `20261130101238_reporting_sources_and_metadata.sql`: authenticated branch-filtered source RPCs, report context and idempotent metadata creation/retrieval.

`scripts/verify-shift-intelligence.sql` exercises these in a rolled-back transaction. `scripts/verify-blind-close.sql` still passes its existing close/declaration/security regression checks. No real customer transactions, shifts, declarations or email deliveries are test fixtures. Frontend integration, full report engine, settings coverage and complete delivery QA remain in progress; the checklist above is not a completion claim.


## Reports release — 30 November 2026

Reports Center now uses horizontal filters and opens an isolated report canvas beside workspace navigation. Home, Revenue and Ranking preserve the 996 × 576 reference page ratio. Interactive branch/employee/actual-shift/product/channel/category filters share one deterministic calculation engine. Rankings include actual attendance with zero sales, exclude roster-only assignments, and show profile images when available.

The Report actions menu offers return, archive and an authenticated three-page PDF download. PDF dependencies load on demand. Export reauthorizes via `get_intelligence_report_export` and records the existing server audit event before rendering. Downloads contain no executable JavaScript. The archive lists only caller-created metadata under RLS; reopening and exporting recheck current scope and entitlements. Metadata saves the original cutoff, filters and theme; it is not an immutable financial snapshot, and later corrections to existing records may be reflected. No browser financial archive is stored.

Validation includes browser generation/archive/download, PDF page count/dimensions and visual inspection, deterministic engine/chart/workflow tests, TypeScript and production build. Rolled-back database checks cover cashier archive isolation, reopen/export denial, branch denial and trigger execute grants. Internal snapshot triggers no longer have public RPC execute grants. The dependency update removes reported high/critical findings; moderate findings remain in existing build tools. Broader checklist items above remain separately scoped and are not implied complete by this release.


## Average medicine price correction

AMP consistently means net sales of classified medicines divided by recorded medicine quantity sold. It is weighted from sale lines for each employee, branch, selected filter and Top 3 cohort. Recorded selling units can include tablets, bottles and strips; AMP is an operational average per sold unit, not a normalized clinical-dose price. Physical-dose conversions remain separate in the product-unit metric. Unknown/non-medicine items do not make classified medicine totals unavailable. Zero eligible medicine quantity still returns N/A.

`20261130160600_resolve_medicine_reporting_relationships.sql` resolves historical classifications through same-tenant product/category joins without rewriting old sale rows. Sale-time classifications retain priority. Future sale snapshots capture a category-derived classification when the product reporting field is unknown. Existing tenant/branch/finance checks, private helper grants, and historical cost restrictions remain enforced. Verified the selected branch for 26–30 November: medicine net sales 755,255 / recorded quantity 1,238 = AMP TZS 610.06; browser report, employee rows and Top 3 now display calculated values.
