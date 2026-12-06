# CloudHike local backend and order workflows

Current backend: CloudHike.dev project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). This repository is independently maintained with any coding platform. Historical provider instructions do not authorize reconnecting the retired backend.

The local app at `http://127.0.0.1:8080` uses this project's **development** database, HTTP-only native application sessions and private CloudHike S3 storage. Production remains a read-only migration source; this work does not activate production cutover. Application and tests import the native CloudHike clients directly. Database contracts are generated from the current CloudHike schema. No provider SDK or import interception remains. Database, identity and S3 credentials stay server-side.

## Receiving

Delivered orders load buyer products by exact name, strength, dosage form, unit and packaging. Exact existing matches retain their retail prices. New identities require a positive selling price; setting prices requires product-edit and selling-price permissions. Stock, price and receipt records commit together. Identical retries do not duplicate stock; changed retries and unauthorized access fail. Conflicting medicine forms/packs are never merged by name alone. Inventory and POS show a shared `New` badge until 15 days after the latest usable stock receipt, then remove it automatically.

## Supplier-created orders

Suppliers select an existing customer branch and their available catalog products. Server prices apply. Creating an order sends it into the existing quoted/customer-approval state without moving stock or recording payment. Customer approval and payment proof precede supplier payment review, confirmation, picking, quality checks, dispatch, delivery and buyer receipt. Existing status/branch/role guards remain authoritative. Supplier fulfillment tools expose the existing packing, quality and dispatch requirements.

## Other migrated paths

Native account APIs support email/password sign-in, signup verification, single-use recovery/setup links, password changes and guarded account administration. Staff account creation uses verified-email invitations; no client-selected role or contact row grants membership. Public tracking exposes only the existing public tracking RPC. Scheduled report authority is scoped to a verified scheduler secret and server-only context. Private document links retain authorization, including buyer/supplier receipt access. Temporary image cleanup refuses attached images. Chat messages poll authorized records and presence uses expiring, permission-checked CloudHike heartbeats.

Dashboard profit uses historical retail or wholesale cost snapshots; missing snapshots remain identified as missing. AI insights run automatically through the existing server-side platform AI integration.

## Verification

- 57 targeted tests across 12 files passed: authentication adapters, grants, encrypted identities, password/Google validation, receiving prices, 15-day badges, dashboards, automatic insights, rider invitation UI and product-photo cleanup.
- 16 CloudHike database receiving/order checks passed with all operational fixtures rolled back.
- Procurement authorization/retry and supplier-handoff suites passed against CloudHike with fixtures rolled back.
- 22 native account/database checks passed with fake email delivery and rolled-back accounts, including business registration, recovery replay rejection, invalidation of older recovery links, password length validation, native upsert compatibility, owner/outsider staff access, owned-image attachment and prevention of existing-image overwrites. Staff changes use the existing guarded access RPC; photos use a scoped transactional RPC so their audit writes retain the proper server context.
- Record preflight checked 94 public tables for missing columns; source-only rows were imported while retaining existing development rows. 36 private files were copied and checksum-verified.
- Browser checks used the user's native CloudHike session. Receiving fields and supplier customer/catalog choices loaded. The 5 December dashboard showed TZS 700 gross profit and 7% margin; AI cards appeared automatically. No real order approval, payment, receipt or outbound email was submitted during verification.
- TypeScript and the local production build passed. The browser build contained no retired backend URLs.
- Anonymous public tracking and contact insertion were verified directly against CloudHike; the contact fixture was rolled back without sending email.

The full test run surfaced a failing inventory-document extraction test outside this change and did not finish; it is not represented as a full-suite pass. Google sign-in still requires this application's Google OAuth client configuration. Production cutover, external OAuth and actual email delivery need independent end-to-end verification before deployment.

The tracked environment template now contains blank fields. Rotate any credentials previously shared or committed in the old template; never copy working secrets into documentation.

## Admin overview reporting correction — 5 December 2026

A live, read-only CloudHike comparison found 865 POS sales totaling TZS 2,480,140 and eight wholesale orders. Those transactions already existed in CloudHike; duplicate imports were unnecessary.

Admin cards, sales/order charts and rankings now use the guarded `admin_dashboard_records` aggregate through `PharmacyService.getAdminOverviewRecords`. Actor/date-scoped query keys, refresh invalidation and explicit loading/error states prevent failed or incomplete raw-list requests from appearing as zero activity. Global cards remain unfiltered; charts and rankings follow the selected inclusive calendar dates. Migration `0041_admin_order_trend.sql` includes POS, purchase and wholesale records consistently in the order trend.

The live CloudHike report returned TZS 2,480,140 recorded POS sales, 873 total orders and 1,834 current low/expiring batch alerts. All-time order chart totals matched 873; today's sales matched TZS 10,000. Empty reporting windows and non-admin rejection were verified without business-data writes.

Fifteen targeted regression tests, TypeScript and the local production build passed. The localhost server returned HTTP 200 and served the updated card module. Browser automation was unavailable for this chat, so no new visual browser verification is claimed.

The reporting fix was separate from the 113 product and 17 stock-balance corrections, which automatic approval review initially blocked. After the user explicitly requested resuming that remaining task, those 130 corrections were applied to CloudHike development on 5 December 2026. A fresh read-only source check matched the reviewed values, and the verified backup and exact before-images were retained in ignored local files. Read-back verification found no remaining differences in the affected product and stock records. All 865 existing sales, 8 wholesale orders and 4 CloudHike-only stock movements were preserved, including the newer completed receipt. Trigger settings and row-security settings were verified unchanged. The post-correction admin report passed 12 checks and returned TZS 2,480,140 recorded sales, 873 total orders, 1,830 stock alerts and TZS 10,000 sales for 5 December. Production was not modified.

The document tile is also connected to the guarded report. Both live databases contained 27 saved document analyses (zero created today). It now uses the label `Documents analysed`, because those records do not identify every analysis as OCR. This count follows the selected dates.

## Trial/payment dashboard continuity — 5 December 2026

The workspace trial button now opens contained checkout over the existing dashboard. Submitting proof closes checkout and refreshes subscription records without navigating away or signing the user out. Account-page shortcuts cover both supplier and pharmacy workspaces, retain the selected business ID and remain visible after expiry.

An open workspace reacts to its trial/paid deadline without a reload. Expired modules remain visible in gray, with their controls disabled; renewal remains outside that disabled area. Server-side write restrictions remain authoritative. Confirmed paid activation restores controls; pending payment proof does not activate or end a trial. Automatic business insight generation stops for expired access.

CloudHike migration `0042_native_subscription_receipt_access.sql` validates uploaded receipts against the native private-file ledger and the authenticated uploader. The existing proof-submission function still leaves business status, current plan and trial deadline unchanged until administrative review.

Thirty-five targeted UI/billing tests and thirteen CloudHike database checks passed, along with TypeScript and the local build. Database fixtures and payment proof were rolled back; no real charge, receipt submission or outbound message was sent. The running local server returned HTTP 200 for the updated workspace code.


## Dashboard, supplier POS and sales repair — 5 December 2026

- Online workspace startup no longer waits for offline IndexedDB preparation or a redundant workspace prefetch. Offline cached access remains gated; blocked database opens terminate with a recoverable storage error and pending transactions are retained. Workspace query failures now show the actual load error instead of claiming membership is missing.
- Supplier POS and Sales navigation reuse the existing workspace and bounded POS workstation. Sales permissions follow the existing SQL access profile, warehouse and subscription checks; pharmacy dispensing permissions remain unavailable to suppliers. Supplier wholesale POS does not route products through the clinical dispensing queue.
- Supplier dashboard, Sales ledger and automatic server-side Covlo reporting combine warehouse POS sales with business-wide confirmed wholesale orders. Buyer receiving branches never filter supplier wholesale records. Actual payment rows and confirmed wholesale payments are included once, and all-time ledger reads do not call the bounded wholesale-cost report.
- Applied CloudHike development migrations 0043–0045: child lookup indexes and `dashboard_pos_records`, a read-only scoped report. The report verifies membership, branch permissions, actor-only sales without finance access and buying-price permissions before reading child rows; it restores the prior RLS definer flag on success and failure. Complete histories use this report because generic nested queries timed out even with pagination. Production was not changed.
- User explicitly approved the 130 product/stock corrections. Reconciliation verified the checksum-protected backup, found 388 of 389 source snapshot rows identical, and retained the newer native completed order/revision. No corrections remain pending; all four CloudHike-only receiving stock movements remain present. Final platform totals: 865 POS sales, TZS 2,480,140; 873 combined POS/purchase/wholesale orders. Supplier history: one POS sale TZS 22,750 and two confirmed wholesale orders TZS 66,250; selected dates and warehouse scope can reduce displayed totals.
- Verification: 51 targeted React/service/AI tests; seven supplier POS transaction checks and six report role/warehouse/cost checks with all fixtures rolled back; 27 native reporting checks across all three businesses; 12 administrator metric checks. A read-only database connection returned all 849 sales from the larger pharmacy without retry-ledger writes. Local build succeeded. Browser automation reported local browser access unavailable, so authenticated visual interaction remains unverified. Local auth and updated workspace/Sales modules returned HTTP 200 on port 8080.
- Final TypeScript validation (`tsc --noEmit`) passed after the native reporting integration; final local build and updated Supplier Sales module HTTP check passed.

## Prompt role updates — 5 December 2026
- Successful platform/business role, staff assignment, suspension and access-profile saves trigger an immediate authenticated role recheck in the current window and a storage-event wake-up in other tabs. Active sessions on other devices poll every three seconds; foreground/focus and reconnect also refresh. Notifications arriving during an in-flight check are retained for a follow-up check.
- CloudHike development migration 0046 adds the assigned profile revision to the role stamp and marks polling read-only. The signal contains no role authority; SQL remains authoritative and stale workspace caches are cleared only after verified role facts change.
- Nine targeted role/auth tests and four rollback CloudHike checks passed, including profile-change detection and RLS-state restoration. TypeScript passed; updated local auth module returned HTTP 200 on port 8080. Production was not changed.

## Recurring startup screen recovery — 5 December 2026
- The 12-second slow-start threshold could show a connection-failure alert while authentication was still pending. It now shows verification progress; real auth failures have a separate recoverable state and retry authentication directly without reloading or deleting saved transactions.
- Session/profile startup reads have deadlines. Profile or role failures no longer fall through to a fabricated successful profile. Verified INITIAL_SESSION events finish hydration, while older stalled initialization responses cannot override a newer auth event. Failed transport reads do not emit a false sign-out; confirmed expired sessions still redirect to sign-in. Protected route transport errors are preserved instead of being treated as missing sessions.
- Verification: 21 targeted startup/session/offline/role tests, TypeScript and local build passed; updated authentication and startup modules returned HTTP 200. Browser control remains unavailable, so the signed-in page was not visually verified. No database, credentials or offline outbox data was changed.

## Administrator population-card load delay — 5 December 2026
- Pharmacy/user cards previously derived counts from shell lists that were published only after all 14 platform datasets finished. Cards and the plan chart now consume the same guarded overview summary as sales totals; the shell publishes each remaining list independently as it arrives.
- CloudHike development migration 0047 adds global and selected-period pharmacy/user counts plus a compact plan population to the existing administrator-only read. The validated response retains these fields, and a versioned query key prevents reuse of earlier responses without population fields. Pending values display Loading rather than zero; failed reads display Unavailable. Global populations remain independent of date filtering.
- Eleven targeted UI/schema/metric tests and 21 direct CloudHike checks passed. Verified 3 tenant businesses and 16 users, matching database counts, with non-admin access denied and no business data writes. Updated local overview module returned HTTP 200. Existing visual design is preserved; production was not changed.
- Final TypeScript validation and local build passed for the population-card changes.

## Administrator business registry recovery — 5 December 2026
- The exact native registry query returned all three businesses, registered 11, 13 and 19 November, within the selected 6 November–5 December range. This was a failed/unfinished one-shot client load, not missing migrated business rows.
- getPharmacies now propagates backend and invalid-response failures. The registry has its own actor-scoped React Query cache, automatic retry, active-page refresh and manual retry; it no longer relies on the bulk list loader. Existing create/status actions update that cache and invalidate overview totals. Loading, failed reads, no registrations, date-filtered results and unmatched searches have separate states. Search now covers the advertised name, city and email fields.
- Eleven targeted registry/overview tests passed. The native adapter query returned three records with no error; the updated local administration module returned HTTP 200. No business data or database schema was changed. The existing table layout and date-filtering rule are preserved.
- Final TypeScript validation and local build passed for the registry recovery changes.

## Sales page in both business architectures — 5 December 2026
- Pharmacy navigation now has Sales in Main near POS, separately from Sales Reports. Supplier Sales uses the same shared BusinessSalesTab; the previous SupplierSalesTab name remains a compatibility export. Existing sales-reports module links now open the ledger, while pharmacy report generation remains available through the separate reports module.
- The ledger uses the existing authenticated DailyDashboardService and CloudHike report RPC: pharmacy POS sales, or supplier POS plus confirmed wholesale sales, with location/date filters and actual payment rows. Supplier visibility follows authorized POS or wholesale-read capability, without requiring unrelated buying-price access; native actor, tenant, branch and finance checks remain authoritative. No roles were granted and no database schema was changed.
- Sales location initialization ignores unrelated cached inventory-query failures when inventory was not requested, and uncached branch read failures now surface a retryable error. The shared Sales screen includes loading and retry states and reloads its branch query when needed.
- Thirty-two targeted Sales/component/service/scope/access tests passed. Live CloudHike records were rechecked: 849 and 15 pharmacy POS sales, one supplier POS sale and TZS 66,250 in confirmed wholesale orders. Both updated local workspace navigation and Sales modules returned HTTP 200. TypeScript validation passed.
- Final local build passed for the shared Sales page and navigation changes.

## Optional POS prescription queue — 5 December 2026
- User explicitly chose checkout without the prescription queue. Rx-flagged pharmacy items now offer a per-sale Use prescription queue option, off by default. Selecting it reveals the existing photo and queue actions and routes the sale through the existing review path. Clearing, completing, changing branches or resuming a held cart starts with the option off. Supplier checkout remains outside the pharmacy review queue; product Rx classification is not changed.
- POS stock, tenant/branch, active-shift, subscription and payment checks remain in their existing paths. The native checkout sync adapter now awaits the RPC promise instead of calling an unsupported abortSignal method; its confirmation deadline retains uncertain operations for safe same-ID retry.
- Fifteen targeted checkout/outbox tests and six CloudHike transaction checks passed. The database checks exercised direct checkout of an Rx-flagged item, atomic payment/stock changes, unchanged prescription count/classification and idempotent retry; every fixture was rolled back. TypeScript passed and the updated local POS module returned HTTP 200. No production records or schema were changed.
- Final local build passed for the optional prescription workflow and checkout adapter changes.

## POS sound feedback — 5 December 2026
- POS actions had no connected sound handler. Shared pharmacy/supplier POS now plays short local Web Audio cues for product additions/removals, stock/checkout errors, held or queued sales, and confirmed payments. Only a synced sale receives the success cue; review/rejection receives an error cue. Sound feedback runs outside React state updater callbacks to avoid duplicate playback during strict rendering.
- Audio is created/resumed from a user gesture, including preparation before asynchronous checkout confirmation. Header controls provide POS sounds on/off and Test sound. The device preference is retained in local storage; audio closes on mute and unmount, and unsupported/blocked audio never interrupts checkout. No downloaded audio, microphone permission, network audio or database changes are required.
- Seventeen targeted sound/POS tests passed, covering suspended-context resume, delayed confirmation, pending/error distinction, remembered mute, cart sounds and header controls. TypeScript and local build passed; the updated local POS module returned HTTP 200 with both sound controls. Actual speaker output could not be listened to through the available browser tools.

## Supplied POS audio and actionable shift lock — 5 December 2026
- Copied the supplied charge.mp3 and product to cart.mp3 unchanged into public/sounds/pos. The audio player uses the cart clip on successful additions and the charge clip only after confirmed sales; queued or rejected operations retain distinct feedback. Test sound plays both clips, mute remains remembered, and unavailable clips fall back to local tones. Both files return HTTP 200 audio/mpeg locally and are present in the generated service-worker precache.
- POS now checks the caller’s shift against the selected POS branch. The locked checkout footer opens existing shift controls in a contained modal instead of leaving a disabled dead end. Starting/resuming a matching shift refreshes the footer without clearing the cart or payment fields. Other employees’ shifts and shifts in other branches do not authorize checkout; existing server shift, payment, role and stock checks remain intact. No shift or sale is created automatically.
- TypeScript and the local production build passed. Browser speaker output could not be verified because browser access is unavailable in this chat. No database migration or business transaction was performed.
- All 21 targeted POS/audio tests passed, including cart retention across shift activation, paused/other-branch shift actions, MP3 decoding/caching, mute, and confirmed/pending/rejected sound selection.

## Authorized removal of WO-261203-DC20F — 5 December 2026
- The user explicitly requested removal of all database data for this exact order. The existing CloudHike development workspace marker was verified before any writes; production was not changed.
- A serializable rollback rehearsal verified the exact graph and stock reversal. The same operation then committed: one order, nine items, nine allocations, seven events, one read marker, 28 notifications, nine cost snapshots, 18 stock movements, nine untouched received batches and nine products created solely by this receipt were removed. All nine products had no later sales or other movements.
- Nine supplier batch units were restored to reverse the original deductions. Fingerprints of all sales, sale items, sale payments, other orders, other products and unrelated batches remained unchanged. A comprehensive public/private table scan found no remaining order/product/batch references; an independent post-commit read confirmed removal and restored supplier quantities.
- Verified ignored backup: tmp/order-DC20F-removal-apply.json.local, SHA256 11fb7c2d0b8d8c417bc1569d64194e139722d202a856938c317943dbfbc200f2. Rehearsal and apply backups matched. Original migration history is unchanged. Unrelated INFACARE records and other orders were outside this request.

## Verified performance work — 6 December 2026
- Applied native migration 0048_inventory_permission_plans.sql with the existing development-only runner and exact-byte ledger. Inventory permissions are evaluated once per branch with the original guards/masks retained. Three alternating execution-plan samples reduced median products/batches execution from 7,326/12,030 ms to 155/113 ms for equivalent 1,000-row pages. Native adapter reads pass with default_transaction_read_only enabled across both pharmacies and the supplier, including concurrent scoped requests.
- Scope-keyed batch sharing, stock-row grouping, lazy workspace modules, bounded POS rows, on-demand admin lists, private-link batching and AVIF/WebP landing photos preserve existing business/transaction paths. Monitoring is same-origin and coarse; trace export and real-user p75 validation remain infrastructure/device work.
- Full serial regression: 580 passed / 41 environment skips. Focused monitoring/grid/admin follow-up: 8 passed. Final TypeScript, local build and targeted new-module lint passed. Repository-wide formatting/lint and eight moderate dependency advisories remain documented. cross-spawn was patched to 7.1.1; the final dependency audit has no high/critical findings.
- Added a native-migration -text Git attribute because this checkout uses core.autocrlf=true. Applied migration bytes were not edited; Git filtered/raw hashes now match for the new file. Nothing was pushed or deployed. Full measurements, modified modules, verification limits and outstanding work: docs/performance-optimization-2026-12-06.md.
