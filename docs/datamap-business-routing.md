# DataMap business document routing

Smart Doc's document view classifies PDFs, spreadsheets, CSV, Word documents and images using the existing authenticated, server-side AI provider. The existing inventory datasheet remains available separately. Documents encountered in an inventory upload that belong elsewhere receive a destination recommendation instead of a failed-upload result.

## Review and saving

1. Choose the actual business branch and upload a document. The original is stored in the private `datamap-originals` bucket. A server verifies its SHA-256 before extraction can be persisted.
2. Each extracted section retains source references. Destination mappings are checked against an allowlisted snapshot of the actual database columns, queried at analysis time. Missing facts remain null; conflicting section totals are flagged instead of summed.
3. Review classification, fields, dates, currency and reporting basis. Corrections require a reason and preserve before/after versions. Concurrent stale edits are rejected.
4. Explicitly confirm saving a separate historical record. This action writes only the document archive and audit history. It does not create sales, inventory receipts, orders, expenses or staff records. Recommended operational modules retain their own existing confirmation workflows.
5. Export authorized extraction data as CSV or download the private original. Archived evidence is also available from Reports Overview, separately from financial totals.

## Reconciliation

Exact file fingerprints detect repeat archives within a business and branch. Date intersections identify overlapping reports. After explicit scope confirmation, TZS reports with an explicitly stated net-sales-excluding-tax basis can be compared with the canonical `reporting_source` and the existing financial dashboard calculation. Unknown bases are preserved without guessing conversions. Recorded employee totals and transaction counts come from those actual transactions. The insight action uses this authenticated comparison, clearly separating uploaded claims from verified figures.

Supplier wholesale records without reliable warehouse attribution require authorized organization-wide comparison. Buyer branch IDs are never used as supplier warehouse IDs.

## Inventory CSV recognition

Import validation canonicalizes unit casing and common abbreviations (for example `BOX`, `Outer`, `BOT`, and `Pc`) without changing quantities or package sizes. Explicit non-empty source categories remain source facts; missing category references are shown as planned additions rather than forced AI reclassification. On confirmed import, `20261203150012_import_product_category_normalization.sql` creates these tenant-scoped categories through the existing permission-checked category API within the same transaction as the products. Failed imports roll back both; ambiguous or inactive categories still need review. `scripts/verify-product-import.mjs <csv-path>` verifies this against a disposable local database without importing demonstration stock into production.

## Permissions and integrity

Caller-JWT authorization checks document permissions, tenant/branch scope and current AI entitlement. RLS remains enabled, originals remain private, and the browser cannot invoke original-verification privileges. Historical report reads additionally enforce finance/valuation permissions where appropriate. The private original-proof table intentionally has no browser RLS policies or browser grants. Authenticated security-definer RPCs intentionally expose guarded workflows; each validates ownership, document action and scope internally.

`20261203144138_datamap_business_document_routing.sql` is the production-applied migration. Keep it immutable; subsequent database changes need forward migrations. Other pending local stock workflow migrations are separate.

## Verification

- `npx tsc --noEmit`
- `npx vitest run src/test/datamap-business.test.ts src/test/datamap-business-ui.test.tsx`
- Existing Smart Doc, inventory upload and Smart Import regression suites.
- `node scripts/verify-datamap-business.mjs` runs 12 real PostgreSQL/RLS checks in a disposable local copy of the inspected schema and removes it afterward. It requires the existing local stock database and ignored schema snapshot. No test records are written to production.

Component tests use isolated provider fixtures; the application has no fixture mode or fabricated report metrics. Automated checks do not substitute for an authenticated, real-provider document upload acceptance run.
