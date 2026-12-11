# Enterprise Elite — development implementation

The Admin dashboard now contains **Enterprise Elite**. Select an individual pharmacy, supplier or other business, enable its services, configure capacity and pricing, then save. Existing plans remain the fallback. Configuration is disabled by default and is stored separately from operational business data.

## Admin controls

- Additive services: custom template imports, manual product/stock pricing, existing OCR import matching, supplier demand forecasting, AI email reports and delivery management. Supplier market forecasting cannot be assigned to retail/pharmacy architecture.
- Optional branch/staff capacity and Covlo monthly token overrides. Empty limits inherit the existing plan; zero AI tokens blocks new admissions. Existing role/branch permissions and subscription expiry still apply.
- Agreed service price, billing period, optional service end date and internal notes. This records an agreement; it does not collect payment, modify subscription history or extend subscription dates.
- Default retail/wholesale markup and permission to override prices. Stock Code can be an existing SKU or a legacy reference.
- Admin-only configuration writes, optimistic revisions, idempotent request keys and before/after audit records. Business readers cannot access internal notes.

## Business workflows

Bulk Import now has an Import template selector. Assigned businesses default to the exact five-column product or stock template. Uploading a recognized template from the generic importer as an administrator/assigned business switches to its exact profile and carries the file across. Source editing, downloads and validated preview use the uploaded template's exact column names/order, without generic SKU/UOM/price fields being added. Unassigned businesses can review a selected template locally; the server-controlled custom service is still required to validate/save it. Standard import modules remain available separately.

Only an assigned active service reveals the Enterprise Elite inventory workspace. The supplier/pharmacy operational architecture remains unchanged. Other Business uses retail inventory/POS and hides clinical navigation.

The supplied product template is preserved: **Product Name, Barcode, Category, Min Stock, Type**. It creates/updates catalogue identity without adding stock. Type currently accepts Stockable; categories must already exist in the business. New catalogue records use the existing schema's initial zero price and must be priced when receiving stock. Existing prices, supplier and barcode associations are retained when omitted from the template.

The stock template is preserved: **Code, Product Name, Buy Price, Sell Price, Quantity**. Optional Wholesale Price, Batch No and Expiry Date columns can also be reviewed/edited. Batch and expiry may be supplied as shared defaults when valid for all relevant rows. Purchase cost and quantity are required; blanks are not zero. An omitted selling/wholesale price is calculated from the Admin's explicitly configured markup.

Imports load XLSX/CSV locally, preserve blank values, offer editable source rows and display a resolved preview. The user confirms before a transactional save. A failure rolls back the entire import. Identical imports and duplicate product/batch rows are rejected. Request retries return the original result instead of adding stock again.

Legacy references are mapped within one business, using exact eligible product identities. Explicit SKUs resolve ambiguous same-name products. Products belonging exclusively to another branch are rejected; an explicit stock transfer remains the way to move existing stock. No automatic product merge or deletion is performed.

Manual selection carries the selected product's stable ID, including legacy products with blank SKUs. A missing SKU is assigned only when an authorized receipt is saved for that specific product. Existing sales retain the same product ID. Strength/unit and an existing SKU or short ID distinguish same-name dropdown choices.

The manual form uses a contained modal with a scrolling body and visible actions. Retail/wholesale percentages calculate from cost and price, and editing an allowed percentage recalculates the price. Internal calculation precision is retained; displayed percentages are shortened for readability. Total cost and branch availability are read-only.

## Registration

Account choices: Pharmacy Owner, Wholesale Supplier, Other Business. Business categories: Cosmetics, Medicine, Other. Account type/category are stored in business settings; the established two operational architectures, approval functions and global roles are preserved. Registrants cannot assign their own Enterprise entitlements.

## Backend and verification

Native migrations 0106–0126 were applied only to the required CloudHike project's marked development database. Original migration bytes/ledger are preserved. Database contracts were regenerated with `npm run types:cloudhike`; 0125–0126 change private implementation only and retain the public contracts.

Validation covers administrator/member/foreign tenant access, branches, effective plan limits, AI quota, retries, whole-import validation, existing product associations, registration and the ordinary branch-import regression suite. Browser checks use temporary development users and configuration, stub outgoing signup email, and clean up their own fixtures. They do not submit a real sale or payment.

Verified: 58 Enterprise SQL assertions, 18 ordinary branch/import assertions, 18 UI/logic tests, TypeScript, Vercel build, and real desktop/phone browser checks including both supplied XLSX files and all 3,317 stock rows. Outgoing email and model calls were not used for these checks.

This implementation has not been pushed to the production deployment pipeline. Production requires a fresh encrypted backup, ordered migrations applied atomically in one release transaction, preservation checks and a separate live release. Never restore the development database over production.

## Branchless business import setup

The initial Paman Supplier branchless report involved a development business that then had no branch rows or Enterprise configuration. Exact template upload/review remains available without a branch; validation and saving still require an active authorized branch and assigned custom-import service. An inline Add branch action reuses EntryForm and EntryService's existing tenant/role/plan transaction, defaults only the first branch to Main, and refreshes the workspace branch selection. Restricted staff receive assignment guidance. Creating a branch preserves the uploaded rows, while changing branches clears any validation/confirmation and ignores late validation responses for the previous branch.

The floating Register pharmacy shortcut was removed from the workspace route; business registration remains in Admin. No existing branches, products, stock, sales or business configuration were rewritten by this correction.

Validation: 31 import/Enterprise tests passed, including branchless file review, branch creation through the existing service, restricted staff guidance, and ignoring an old branch's validation response. A real local-browser check on Paman Supplier loaded the supplied Products XLSX and opened the authorized branch form without saving any records; temporary test users were cleaned up. The production-target build passed locally.

## Import results and large files

Validation explicitly says that nothing has been imported yet. Saving shows a focused success result with the saved count and import receipt, or a focused error while retaining the preview. Results are next to the save workflow, rather than above long source/preview tables. A refresh failure does not overwrite a confirmed save. Standard imports use the same feedback component. Failed save retries retain the original Enterprise request key.

Bounded import RPCs receive a transaction-local statement budget after native grant verification (120 seconds for Enterprise preview; 300 seconds for Enterprise and standard commits). Other operations retain their existing timeouts. SQL keeps the whole import transactional.

The 3,317-row product preview initially took about 91 seconds. Tenant-scoped name/barcode lookup maps reduce it to about 5–7 seconds. Row accumulation, canonical identity matching and the import identity resolver avoid repeated normalization work. A server-generated canonical identity column derives only from the established name/strength/unit rules; the original compatibility, SKU alias, tenant and branch checks remain intact. Migration 0121's expression index was superseded by the stored lookup in 0122, with subsequent forward migrations keeping incoming normalization constant. No applied migration was edited.

Regression coverage includes visible failure/success and stable retry arguments, the authorized native timeout boundary, 58 Enterprise SQL checks and 18 ordinary branch/import preservation checks. Headless browser save-response fixtures exercise both outcomes without writing operational records; separate real SQL saves run only in rolled-back transactions. `scripts/test-enterprise-large-import.mjs` provides an isolated 3,317-row transactional save/retry regression.

The large regression passed: 3,317 new catalogue products saved, the same request returned the same receipt, a new request for the repeated file was rejected, and no opening stock was created. Total elapsed time including preview and retries was about 254 seconds. The entire fixture transaction was then rolled back and fixture absence verified. Large saves display an explicit importing message and receive a bounded browser timeout slightly longer than the database budget, so an interrupted response produces a visible unconfirmed-result error rather than indefinite loading.

## Shared validation context for future custom customers

The follow-up Validate & preview failure was captured on the real application endpoint as SQLSTATE 57014. The native adapter reproduced it on a 3,317-row Stock preview: per-row catalogue/name searches exhausted the statement budget. Product category/barcode checks also needed to use a bounded validation context rather than table queries for each row.

Migrations 0125–0126 build tenant-owned product/name/barcode/SKU/external-code, category-count and batch-membership dictionaries once per validation call. Every row retains exact code/name matching, identity ambiguity, active authorized branch, existing batch, duplicate-file-row, required-field and price rules. The context is local to the call and is rebuilt for commit validation; no customer identifier or email is hardcoded. The normal entry/import architecture and exact five-column templates remain intact.

`scripts/test-enterprise-validation.mjs` exercises the real native application adapter as ordinary non-admin pharmacy and supplier owners. Both validate 3,317 Products with populated barcodes/categories and 3,317 Stock rows using external codes. Stock preview took about 7.7 seconds for pharmacy and 9.1 seconds for supplier. Unknown categories/products, duplicate rows and stock assigned to another branch return normal row errors. Preview does not save an import or change stock. All test businesses and records are rolled back.

The opt-in `AFYADAWA_ENTERPRISE_VALIDATE_LARGE=1` browser check additionally uploads the supplied Stock XLSX and validates all 3,317 rows through the actual authenticated HTTP endpoint. It asserts HTTP 200, no transport/database error, normal row results and no save. Temporary test accounts are removed while the existing business configuration is retained.

Workspace failures now carry a safe correlation reference through the service layer to import feedback. Server diagnostics record operation/code/schema identifiers without row payloads, credentials or raw SQL messages. Validation timeouts have an actionable message; unexpected transport/database failures do not claim that an uncertain result definitely saved nothing. Tests cover safe error redaction and reference handling.

## Agreement assignment without an activation checkbox

Admin now edits only custom services, service end date, capacity overrides and agreed pricing/billing period. Saving a nonempty agreement assigns it automatically. Clearing all these fields returns to the standard plan; zero price or zero AI capacity remain explicit assignments. Hidden legacy import/pricing settings and notes remain in the draft and saved payload.

Migration 0127 derives assignment in the existing admin-only save function. Client-provided active flags cannot override it. Existing configurations are not mass-reactivated; the new rule applies on the next explicit administrator save. The original request payload, retry receipts, revision checks, capacity guards and supplier-only forecasting rule are retained. Service expiry and ordinary subscription/tenant/branch restrictions continue to apply. The migration was applied to the existing CloudHike development database only.

Verification: six focused component/domain tests and 37 rolled-back configuration checks covering pharmacy/supplier, administrator permissions, stale revisions, idempotent retries, expiry, zero overrides and tenant isolation passed. These checks execute no import. The user-requested live UI test on Paman Supplier with stock_import_completed_TEST_ONLY.xlsx remains pending: both browser-control and native UI kernels fail to initialize (kernel assets path error). Opening the production URL was queued through the app tool; no live UI interaction, stock upload, import or deletion was completed. No production deployment was performed for this change.

The local production-preview build and TypeScript no-emit check passed. The component regression also verifies that existing code mode, markups, price-override permissions and internal notes survive editing the visible agreement fields.

## Enterprise plan includes core imports and pricing

Migration 0128 resolves custom product/stock imports and retail/wholesale pricing automatically for the Enterprise plan. The effective configuration is computed at read/validation time and does not insert or rewrite administrator agreements. Active additional services and settings are retained; after an add-on expires, the business keeps only the services included in its current plan. Downgrading removes inherited services, while explicitly purchased current add-ons remain available. Subscription currency, tenant, branch, permissions, import fingerprints and transactional commit checks remain enforced. Admin displays included services as checked and read-only while price, end date and capacity remain editable.

Development verification: seven component/domain tests and 24 rolled-back database checks across pharmacy/supplier cover included services without manual feature assignment, custom settings, revision preservation, cross-tenant denial, plan changes and expired subscriptions. No test stock import was committed by these checks.

## Inventory-study stock-import review

The reference in artifacts/inventory-study separates product catalogue, current stock, batch details, valuation/price history, adjustments, transfers and counts. Its workflows.js documents branch-scoped stock imports, row validation, duplicate-file checks, reviewed totals and import history. The study is a UI reference, not a connected backend; no sample stock or totals were copied into production.

The review found that the strict five-column Stock template depended on a separate product-catalogue import. Migrations 0129–0131 remove that prerequisite for genuinely new products. Preview identifies new products without writing anything. Confirmed stock imports create the missing catalogue records, set supplied prices, map external codes and receive batches in one existing native transaction. New products use the entry service's base unit/default minimum; category/barcode/supplier data is not invented. Existing same-name records in another branch, conflicting codes, ambiguous identities and duplicate batches remain errors. Existing sales and product references are retained.

The preview preserves Code, Product Name, Buy Price, Sell Price and Quantity columns and marks New product beside the name. New catalogue counts are displayed before the review checkbox. Batch identity validation now matches the entry service's case-insensitive rule. Permission checks for creating missing products are cached per validation request; normal tenant, role, subscription and branch checks remain in the server.

The ordinary-owner native-adapter regression creates isolated pharmacy/supplier fixtures, verifies read-only preview, combined catalogue/stock saves, safe retries, duplicate detection, branch/tenant boundaries and injected mid-commit failure. All fixture transactions roll back. Production imports must still be tested and executed through the live UI.

The 3,317-row regression exposed a 300-second timeout in the old per-product catalogue path. Migration 0132 introduces immutable, tenant-unique source catalogue codes for reviewed stock imports. New catalogue insertion remains inside enterprise_commit_import with server-owned import context, products.create/receiving permissions, existing identity triggers, audit/history and the batch transaction. Normal catalogue entry keeps its existing canonical duplicate guard. Source-coded entries retain their distinct Codes rather than being silently merged by name. Matching names require the explicit keep-distinct-Codes checkbox; without it the duplicate identity is still blocked in preview. The user confirmed that Codes 2939 and 2940 are separate products and must keep their separate quantities/prices.

Before this release, a new encrypted production backup was read-back verified (306 tables, 59,923 records). The 0129–0132 migration rehearsal preserved existing values in 192 operational/auth/configuration tables; the new source-code column starts NULL for existing rows.

The follow-up 3,317-row test isolated repeated form/permission checks in the per-row receipt path as another timeout source. Migration 0133 validates the locked import once, writes batches with the same quantities/dates/costs, stock-in movements and batch audit events as the entry service, and retains table/history triggers and the single transaction. Ordinary receiving shares its batch advisory lock. Migration 0134 aligns preview with the receipt rule that product + branch + normalized batch is unique regardless of expiry.

Migration 0135 keeps each newly created product's source Code as its visible SKU as well as its immutable source catalogue code. Existing matches/aliases are unchanged, so the two confirmed distinct items remain recognizable as 2939 and 2940 in catalogue and stock workflows.

Final verification before live release: 34 focused UI/domain tests and TypeScript passed. The ordinary-owner native-adapter suite passed 57 checks across pharmacy and supplier, including injected receipt failure with no partial catalogue/batches, idempotent retries, repeated files, branch/tenant denial and distinct source codes with separate prices/quantities. The isolated 3,317-product-plus-stock fixture preview took 17.2 seconds and commit 194.9 seconds within the unchanged 300-second budget; all fixture data was rolled back. Final production rehearsal of 0129–0135 preserved existing table values.

Live completion: production deployment dpl_5EgosCqpPXxPvHaW5ZQTHbXQoZ3c (commit b524390) reached READY after the 0129–0135 preservation-verified release. The original stock_import_completed_TEST_ONLY.xlsx was uploaded, validated and saved through the live Paman Pharmacy UI, branch Il. Batch stock_import_completed_TEST_ONLY uses expiry 2028-11-12; the user explicitly confirmed keeping Codes 2939 and 2940 as separate products. The UI reported Import successful, 3,317 saved rows, reference 47f0853d-6117-46ad-8b14-15f722c8348f. Current stock UI subsequently displayed 3,317 products, selling value TZS 660,759,900 and buying value TZS 504,517,400. Read-only verification found 3,317 products, 3,317 batches, 3,317 stock-in movements and total quantity 108,978. Code 2939 retained quantity 38/cost 8,100/sell 10,600; Code 2940 retained quantity 36/cost 5,600/sell 7,300. No production stock was imported by SQL or a backend test script. No test data was deleted; the user will remove it.

Ignored local evidence: tmp/paman-stock-import-success.png, tmp/paman-current-stock-after-import.png, tmp/paman-stock-import-success.local.txt, tmp/live-stock-import-status.local.json and tmp/paman-stock-distinct-codes-verified.local.json. The original XLSX was not modified.

## Reviewed inventory deletion

The previous browser deletion path kept stocked products and attempted direct product-table mutations for the rest, which the native query service intentionally disallows. Deletion now uses the authenticated transactional delete_inventory_products RPC. The contained confirmation dialog first previews eligible/protected counts and offers a separate, default-off option to remove unused opening stock from reviewed imports. Changing that scope clears the typed confirmation.

Migrations 0136–0137 verify business-wide deletion/stock-adjustment permissions, tenant and branch scope, original import receipts, batch snapshots, quantities, costs and initial movements. Operational foreign-key dependants, consumed/modified stock, other-branch stock and product images/merges remain protected. Eligible products, batches, movements and source identifiers are archived privately before removal; audit and inventory history remain. An injected failure rolls back the entire deletion. Request keys make retries idempotent, and fully removed unused imports can be imported again without weakening active-file fingerprint checks.

Development verification covers pharmacy and supplier, catalogue-only deletion, read-only previews, future FK-backed history, tenant/branch restrictions, injected failure, retries, archives and reimport after removal. Ten focused UI/runtime tests pass. An encrypted production backup was read-back verified (306 tables, 86,792 records); the migration rehearsal preserved existing values across 192 operational/auth/configuration tables. Production verification must use preview only: the user will delete test stock themselves.

Release verification: all 54 native-adapter checks (including denial for a branch-limited manager) and TypeScript passed. Preview deployment dpl_G5ZZSjXWdwiNPkNrWfzp9hYVgTZu and production deployment dpl_8pieEt44CTFZaZcsNYj27ruKxxCd reached READY for commit 43ba345. Production migrations committed with existing values preserved across 192 tables (60,565 rows at release). The live Paman Pharmacy Current stock UI selected all 3,317 products and showed 0 eligible / 3,317 protected with the stock-removal option off, then 3,317 eligible / 0 protected with the option on. Confirmation remained empty and final deletion disabled. The dialog was cancelled and the selection cleared. Read-only verification afterwards still found 3,317 products, 3,317 batches, 3,317 movements, quantity 108,978 and zero cleanup jobs. No production data was deleted. Ignored preview evidence: tmp/paman-delete-preview-openreview.local.json, tmp/paman-delete-preview-optin.local.json, tmp/paman-delete-preview-live.png and tmp/paman-deletion-preservation.local.json.

## Confirmation guidance and complete deletion/reimport lifecycle

Import field clarification: the supplied stock workbook's first sheet contains exactly Code, Product Name, Buy Price, Sell Price and Quantity, with 3,317 data rows. Repeated Batch No / Expiry Date errors meant the shared import fields were empty, not that the five columns were ignored. The stock importer now checks missing shared details before its server request, shows one actionable message, focuses the missing field and retains the loaded source rows. The five-column template remains unchanged. A component regression fills batch and then expiry separately, verifies the remaining prerequisite stays visible, and verifies every original source column/value reaches preview unchanged. No dates are invented and no workbook or stock data is changed by this check.

The user clarified that the final button was gray. The dialog now explains the remaining step beside the button, provides a visible Review unused imported stock action, shows Checking eligibility while a review is pending, and offers a retry after a failed review. Whitespace around DELETE is accepted; changing stock-removal scope still clears confirmation. Sold, transferred, reserved and otherwise used stock remains protected by the same database rules.

Inventory changes now invalidate every cached query for the affected business, including current stock, POS choices, dashboard totals, valuation, reports and import history. Inactive report views are marked stale before reopening, and another business's cache is unaffected. Eleven focused UI/runtime tests and TypeScript pass.

The full 3,317-row development lifecycle test exposed a reimport timeout at the existing product/SKU lookup. Migration 0138 adds non-unique lookup indexes for SKU and the existing stock/identifier reference checks; it does not merge identities or change data. The production backup was read-back verified (307 tables, 87,115 records), and its preservation-verified release retained existing values across 193 tables. A separate large review exposed repeated expansion of the source spreadsheet while proving import provenance. Migrations 0139–0140 analyze temporary selection/origin tables and materialize source receipt rows once. Original business/branch/code, creation time, batch, expiry, quantity and cost matching remain intact, as do archives, history, fingerprint and retry rules.

The full native-adapter lifecycle passed with 3,317 rows: current stock/buying value and current report rows became zero after deletion; the pre-deletion valuation remained available; reimport restored exactly 3,317 products/batches and quantity 16,585 (the isolated fixture uses five units per product); a repeated import was rejected without increasing stock. All fixture records rolled back. The indexed initial import took 50.3 seconds and reimport 47.2 seconds, within the existing transaction budget. Two UI tests also verify that a confirmed import clears its request key so a later identical file starts a new request, while an uncertain save retains its original key for retry.

Live UI verification on Paman Pharmacy followed Review unused imported stock, received 3,317 eligible / 0 protected, typed DELETE and observed the final delete button enabled. It was cancelled without clicking deletion, and the selection was cleared. Products/batches/movements remain 3,317 each, total quantity 108,978 and cleanup jobs zero. Migrations 0139–0140 preserved all existing values across 193 tables (60,910 records at release). Final production deployment dpl_97ZQ6tvkFt8YF5nesJ1248GULKp1 reached READY for 7c8f28c, including the request-key UI fix. The final TypeScript check and all 54 native deletion boundary/rollback/retry checks passed, alongside 13 focused UI/runtime tests and the full 3,317-row lifecycle. Final read-only production reconciliation confirmed the original stock counts and zero cleanup jobs. No production import or deletion was performed during this fix.
