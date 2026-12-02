# Smart Import

Smart Import is a separate, lazy-loaded workspace under Bulk Imports. Templates and other modules remain available. The supplied prototype's editable grid and styling were adapted to the current application; its Express server, independent model credentials, shared supplier state and replacement database were not installed.

## Internal APIs

The four operations use authenticated TanStack server-function APIs:

- `parseSmartImport`: authorizes and analyzes each extracted document section through the existing audited Covlo document function. Originals are read with the existing bounded PDF/image/Office reader. Multiple files and scanned pages are queued into one review sheet.
- `autofillSmartImport`: reloads the authorized catalogue and references, fills verified identity fields and source-supported descriptions, and uses the existing Covlo category matcher. Protected financial/receipt fields remain unchanged, including blanks. Name copies require an explicit current or remembered task rule. Internal store barcodes and first-word SKUs use collision checks across the entire queue.
- `validateSmartImport`: enforces the 21-field allowlist, tenant/branch access, required verified values, duplicates, numeric/date validity and batch evidence. It never rounds quantity or turns missing values into zero. Branch code is obtained from the verified database branch rather than accepted from the browser.
- `commitSmartImport`: requires explicit approval, validates again against current inventory and permissions, checks receipt authorization, and calls `import_business_rows`. A stable content fingerprint uses the existing database idempotency mechanism. Invalid selected rows block the transaction; users explicitly exclude rows rather than having the server silently discard them.

Data queries and mappings live in `pharmacy-service.server.ts`. No service-role client is used. No migrations, AI provider change, keys in browser code, or automatic inventory inserts were introduced.

## Review behavior

The table shows all 21 official columns, 100 rows at a time. Completed cells are highlighted, validation failures display their reasons, and original values/correction evidence are shown in the history panel. Boolean inputs retain an explicit Unknown choice. Edits invalidate review approval. Late validation responses cannot replace newer edits, and results are discarded after scope changes or unmount.

Camera access starts only after a user action. Users can capture several pages before accepting the queue; tracks are stopped when closing or completing capture. Photo upload remains available when live camera access is denied. HTTPS or localhost is required.

## Deliberate compatibility constraints

- Existing products are detected by the current inventory validation and can be excluded. Smart Import does not bypass duplicate checks to update existing stock. Existing batch/stock workflows remain authoritative.
- Missing cost, selling price, quantity and prescription status need verified input before commit. Unknown supplier/strength facts are not fabricated. Physical stock receipt requires real batch and expiry information.
- File uploads support the formats and limits of the existing document reader, including legacy Word, spreadsheet variants and scanned PDFs. Google Sheets can currently be imported by downloading the sheet as Excel/CSV and uploading it; no public-sharing requirement is imposed on business documents.
- Review drafts recover from browser session storage, scoped to account, business and branch. Closing the tab ends this recovery scope. Originals use the existing private Covlo review records. Recovered drafts require fresh review and server validation; Start over and successful import clear the recovery copy. This does not implement automatic undo of posted inventory.

## Verified completion and incomplete receipts

Auto Fix summarizes document-supported form, strength, unit and pack text in descriptions rather than repeating the name alone. Inventory values take precedence. Missing generic identities can be resolved against NLM RxNorm exact active concepts, with exact full-name openFDA label matches as an availability fallback. Lookups send only the product name, have a bounded timeout, and record the reference URL and retrieval date. Ambiguous concepts, unknown brands, formulations and combination brands remain for review. These references do not establish local prescription classification, manufacturer, batch, expiry or pricing.

### TMDA reference catalogue

Smart Import and Bulk Imports consult a shared, read-only TMDA catalogue after authorized inventory matching and before international reference completion. Smart Doc exposes its searchable medicine library. This reference store is separate from tenant inventory: synchronization never creates products, batches or stock movements and requires no database schema changes.

`npm run tmda:sync` (Node 24) reads every exposed page of TMDA's public registered-medicines endpoint and the linked SmPC/TPAR index, then atomically updates `src/data/tmda-medicines.json`. The application bundles this public snapshot server-side and attempts a live refresh after 24 hours. A failed refresh keeps the last successful reference with a visible stale-source notice; it does not manufacture missing facts. Source-reported totals, actual retrieved counts and pagination discrepancies are preserved separately. Linked publications are references, not claims that every PDF has been transcribed or that the index covers all approved medicines.

Completion reads the whole product row and uses exact names, source-supported brand suffixes and compatible strengths/forms to search TMDA. Verified evidence fills blank cells automatically. Ambiguous catalogue variants and AI category proposals appear as lighter suggestions inside the cells and remain outside the import payload. Every unresolved blank has a column-specific explanation, including unavailable pack sizes and batch expiry dates. Stock, price and batch details are never guessed from medicine references.

Document and user values, including zero, are preserved. Changing product identity invalidates only dependent fills owned by the completion process; explicit edits remain protected. Ownership survives browser-session draft recovery. Automatic revalidation completes the latest row after edits using authenticated inventory access and TMDA, without an extra model call. Original values, evidence sources and changes remain available in correction history. A conflicting inventory identity cannot seed automatic descriptive facts. Registration validity dates are never batch expiry dates, and missing matches do not establish that a medicine is unregistered. Final user review and import approval remain required.

`outer` is a valid inventory unit; normalization changes wording only, never quantity or package conversion.

Users explicitly select either opening stock receipt (the default) or catalogue-only creation. Catalogue-only validation and commit omit stock receipt fields from the posting payload, preserve them in the preview, and retain the source quantity/batch/expiry in product notes. Prices still need verified values. This does not claim physical stock is zero and does not create a batch.

Unknown prescription flags remain blocking until reviewed. An explicit user action can apply a temporary prescription restriction to unknown selected items. This sets the stricter flag, records the policy in correction history and product notes, and never labels the legal classification as verified. No automatic false/OTC fallback is used.

Keep development local until reviewed. No production inventory needs to be written for regression testing.

## Online task memory and transformations

This is application functionality, independent of a Codex session. Authenticated task APIs use the existing server-side model configuration. No uploaded example, medicine list, business ID or correction value is embedded as product logic.

Task memory is stored as structured user-owned records in a reserved `covlo_threads`/`covlo_messages` conversation. The existing RLS policies bind user, pharmacy and branch; each API also verifies current import access and subscription. No new table or migration is required. The reserved conversation is excluded from ordinary chat lists. Users can opt out of replay or forget individual rules. Memory holds instructions and reviewed transformations, not old prices, stock levels or facts copied between businesses.

The planner receives current row samples and authorized memories and returns a strict, bounded operation schema. It can copy existing cells, trim text, or apply approved fill directions to descriptive columns. It cannot output arbitrary factual cell values or automatically change prices, expiry, stock, batches, identifiers, strengths or prescription flags. Current instructions can suppress remembered columns. Unknown identities still require verified inventory, reference information or confirmed user input. No dummy name fallback is supplied.

After a successful user-approved import, reviewed task rules are remembered if learning is enabled. Users can also explicitly remember a reviewed task before importing. Model suggestions alone do not become memory. All model planning uses existing AI admission, token accounting and audit finalization.

Manual Fill Up / Fill Down covers any official column. It fills only blank/whitespace cells from the nearest nonempty neighbor in the chosen direction, does not cross files or excluded rows, shows provenance and a confirmation preview, and supports Undo without overwriting subsequent edits. Manual copying of protected receipt/financial fields requires explicit preview approval and is never saved as automatic memory. The normal validation and final import confirmation still apply.

Regression tests use in-memory fixtures and mocked authenticated/model/database boundaries. Do not create test records in the live database or post sample inventory.

Expiry cells use a calendar input. Fully specified year-first dates such as `YYYY/M/D` normalize to `YYYY-MM-DD` with the original recorded in correction history. Ambiguous day/month order, partial dates and invalid calendar days are not guessed. Format normalization does not bypass expired-stock checks or change the calendar day.


## Configured missing-cell defaults

Smart Import applies the requested business defaults only to empty or whitespace cells, preserving all supplied values including zero. Empty brand and generic cells copy the complete product name as aliases (not verified clinical identities). Batch labels use the authorized branch code plus the last two digits of the current year, such as `MAIN-26`. Missing expiry defaults to the Nairobi import calendar date plus three years, clamping leap days to the last valid day of February. The grid displays MM/DD/YYYY; API/database dates remain ISO calendar dates. Explicit MM/DD/YYYY input is normalized in Smart Import only. Generated batch labels and expiry defaults are labelled for package verification before stock receipt.

A missing supplier cell uses the authenticated business name. If an existing supplier has that name, the normal supplier reference is retained. Otherwise the preview keeps the name as a business stock-source alias, and the existing transactional product import retains it in product notes with no external supplier link. No supplier record is silently created. Other unknown supplier names continue to fail reference validation. All inserts still require the existing review and final confirmation.
