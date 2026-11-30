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

Current sale items do not snapshot historical cost, medicine classification or unit conversion. Current sales do not record a channel. Do not reconstruct these from today's product prices or invent classifications/channels. New records will preserve reliable attributes; historical AMP/profit/channel coverage must remain explicit and unavailable where unsupported. Supplier orders cannot be attributed to the buyer employee as a supplier salesperson.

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
