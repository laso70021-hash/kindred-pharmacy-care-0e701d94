# Application performance optimization — 6 December 2026

## Scope and verification limits

This pass preserves the existing pharmacy/supplier architecture, navigation, permissions, offline transaction model and visual design. Work was performed locally against the existing CloudHike **development** project. Production was not changed, and no Git push or deployment was performed. No demonstration records were inserted into application data.

The inspection covered the public homepage, authentication/reset/setup routes, account/billing, administration, pharmacy/supplier workspaces, delivery tracking, native authentication/workspace/storage endpoints, AI server functions and scheduled reports. The application is TanStack Start/React with React Query, a native CloudHike HTTP-only session adapter, Postgres, private S3-compatible storage and an offline transaction outbox. The subsequent native-backend cleanup on 6 December removed compatibility aliases and switched application/tests to direct CloudHike imports.

Measurements below are local development measurements, not a production SLA or a Core Web Vitals certification. In-app browser automation reported **“Local browser access is unavailable for this chat.”** Physical Android/iOS, browser rendering, throttled networks and production traffic therefore remain unverified.

## Baseline

- Largest inspected tenant: **2,360 products and 2,357 batches**; public schema: **94 tables and 203 indexes**. Database size was approximately **31.8 MB**.
- Recorded private-storage links: **36 objects / 4,469,372 bytes**. This is linked-object metadata, not a complete bucket/orphan-object inventory.
- Postgres reports **300 maximum connections**. Existing pools remain bounded to three operational and two authentication connections per server instance, with prepared statements disabled. They are reused across Vite server reloads.
- Ninety public indexes had zero recorded scans; no statistics-reset timestamp was available. Zero scans are insufficient evidence to remove an index, particularly constraint/write-supporting indexes. None was dropped.
- The baseline stock-row calculation took **307.33 ms** on the actual tenant dataset. The initial emitted workspace chunk was **692,046 bytes**.
- The three original landing photographs totaled **5,490,590 bytes** as PNGs.

## Completed changes

### 1. Repeated inventory authorization work

**Status: Completed and verified.** Affects pharmacy/supplier inventory, POS and consumers of `workspace_products` / `workspace_batches`.

The old functions repeated expensive authorization checks for individual inventory rows. Migration `cloudhike/migrations/0048_inventory_permission_plans.sql` resolves the same checks once per relevant branch, preserves entry guards and price masking, and restores the existing server-owned definer flag on success and failure. Both read functions are marked STABLE and their native metadata is updated, allowing the adapter to execute them without a mutation-retry ledger write. No policy or grant was relaxed.

Three alternating `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` runs compared the retained original implementations with the new functions, using the same authorized tenant and 1,000-row page:

- Products: median **7,326.13 ms → 154.68 ms**, **97.89% less database execution time**.
- Batches: median **12,029.79 ms → 112.75 ms**, **99.06% less database execution time**.

These numbers exclude network latency and do not promise the same reduction in end-to-end API response time. Output-equivalence tests compared owner inventory, catalogue and branch-limited staff records; organization, other-branch and anonymous requests remained denied. Native adapter reads also succeeded in a read-only transaction across both pharmacies and the supplier, with tenant IDs checked on every returned row. The migration was applied with the existing development-target checks and hash ledger. Existing transaction paths were not changed.

**Files:** migration above; `scripts/test-inventory-performance.mjs`, `scripts/verify-inventory-performance.mjs`. **Risk:** first-page/evaluated-scope evidence is not an exhaustive audit of every future role configuration or large production dataset.

### 2. Duplicate batch reads and repeated stock mapping

**Status: Completed and verified.** Affects inventory consumers through `useInventoryScope`.

Product mapping previously fetched batches while the hook independently fetched the same batches again. The hook now supplies the shared actor/tenant/role/revision/branch-keyed React Query request to the service. Batch freshness is 15 seconds and branch freshness 30 seconds; existing mutation invalidation remains in force. A stable empty catalogue avoids rebuilding the offline projection on unrelated renders. Service mapping groups batches and reservations by product rather than filtering all rows repeatedly.

**Files:** `src/hooks/useInventoryScope.ts`, `src/lib/pharmacy-service.ts`. A regression test verifies one batch request for product mapping and batch display. No historical end-to-end latency baseline was captured for this individual change, so no percentage is claimed. SQL still determines transaction-time stock and prices; a cached display never authorizes a sale.

### 3. Quadratic inventory table calculation

**Status: Completed and verified.** The stock table filtered the whole batch array for every product. `canvasRows` now groups batches once, while preserving the existing stock, expiry, margin and sorting semantics.

**Measurement:** trimmed mean of 12 executions on the same isolated calculation input derived from the tenant product/batch rows: **307.33 ms → 2.59 ms**, **99.16% less calculation time**. This is a Node calculation benchmark, not browser INP.

**File:** `src/lib/product-canvas.ts`; pricing, offline-inventory and scope regression tests passed. **Risk:** browser layout/image costs are outside this benchmark.

### 4. Workspace loading and POS product rendering

**Status: Completed and verified for compilation, DOM behavior and checkout tests; visual/device behavior not verified.**

Noncritical workspace features now use lazy imports inside a Suspense boundary. The existing workspace header, branch/role navigation and permission gates stay in place, with an accessible skeleton while a module loads. POS catalogues above 80 products use variable-height virtual rows inside the existing bounded product browser. Small catalogues retain the direct grid. Search filtering is deferred without delaying the input itself. Checkout and cash controls remain outside the product scroll area.

A 10,000-item isolated test verifies fewer than 80 mounted product buttons and scrolls to another window. Checkout regression tests cover cart retention, own-shift enforcement and confirmed/pending/rejected sound behavior. No synthetic catalogue was persisted.

**Files:** `src/components/workspace/PharmacyWorkspace.tsx`, `PosTab.tsx`, `VirtualProductGrid.tsx`, `src/components/common/ModuleSkeleton.tsx`. The emitted workspace route chunk is materially smaller; final bundle measurements are listed below. This alone does not measure the complete initial dependency graph. Existing full-data/offline catalogue retrieval and other tables were not converted into a different pagination architecture.

### 5. Administration over-fetching

**Status: Completed and verified for dependency selection, actor isolation and compilation.**

Administration requested all 13 operational lists on entry, even when their pages were closed. It now requests only lists needed by the selected section: three on the overview, one for ordinary record sections, and sales/purchases/expenses for financial reports. The existing overview RPC continues to supply authoritative totals. Overlapping reads reuse only the same actor/list promise; results are not retained as an additional stale cache, and obsolete section/user results cannot overwrite current state.

**Files:** `src/components/dashboard/AdminDashboard.tsx`, `src/lib/admin-list-needs.ts`, `src/test/admin-list-performance.test.ts`. The dependency/request-count behavior is verified in tests; a browser network before/after latency measurement is unavailable. Existing business registry, billing and mutation behavior is preserved. **Risk:** opened record pages can still retrieve complete lists; very large tenants require further measured server-pagination work without replacing financial totals with partial pages.

### 6. Landing photographs and asset caching

**Status: Completed and verified for encoding, generated output, markup and production-preview HTTP headers.**

The original photos are retained. AVIF sources use WebP fallbacks; dimensions are preserved, the hero remains eager, and lower-page photos use lazy/asynchronous decoding. The image boxes/classes remain in the same layout. A reproducible encoder lives at `scripts/optimize-static-images.py` (Pillow and pillow-avif-plugin are development tools).

- PNG originals: **5,490,590 bytes**.
- WebP alternatives: **436,224 bytes**, **92.06% smaller**.
- AVIF alternatives: **319,807 bytes**, **94.18% smaller**.

`vite.config.ts` precaches the optimized formats, excludes the superseded heavy PNGs from precaching, keeps authenticated APIs out of runtime asset caching, and configures immutable one-year caching for hashed assets. A local production preview returned HTTP 200 with `image/avif` / `image/webp`, the expected image cache policy, and `public, max-age=31536000, immutable` for the workspace asset. Both optimized formats appear in the generated service worker.

**Files:** `src/components/landing/LandingPage.tsx`, `public/brand/*.avif`, `public/brand/*.webp`, `vite.config.ts`, encoder script. **Risk:** visual parity and real LCP are not browser-verified. Hosting-edge Brotli/Gzip was not measured and is not duplicated in the application.

### 7. Private storage signing fan-out

**Status: Completed and verified with authorization-focused unit tests.**

Bulk URL signing previously performed per-file permission and link queries. It now shares identical permission checks only within the current bulk request, still validates each path and path-specific exception, and loads permitted file links in one query. Signed URLs remain short-lived and private. There is no cross-request or cross-actor authorization cache.

**File:** `src/lib/cloudhike-storage.server.ts`. Tests cover same-business reuse, separate tenant checks, revoked permissions on the next request, missing access and traversal rejection. For two authorized files the test observes two permission RPCs and one link lookup. No live historical signing-latency baseline was captured; no percentage latency improvement is claimed.

### 8. Monitoring and tracing

**Status: Implemented but not verified with real production traffic; trace exporting requires infrastructure configuration.**

The app samples 10% of page visits by default and uses the [web-vitals library](https://github.com/GoogleChrome/web-vitals) for LCP, INP, CLS, TTFB and FCP. API duration/error samples and a same-origin static-resource cache-hit ratio are included. Web Vitals are attributed to the document entry route; API samples use the current SPA route. Soft navigations are not separately certified as new Web Vitals visits. Only coarse allowlisted routes, numbers and ephemeral metric IDs are accepted; no business/user IDs, patient/product records, URLs with query strings, credentials or error bodies are sent. The same-origin collector rejects unknown fields, oversized bodies and cross-origin submissions and has a bounded per-process intake rate.

Server responses expose `Server-Timing`. Optional structured logs include coarse HTTP status/response-start duration, process RSS and process CPU deltas. Database execution and scheduled AI-report batches have timing/error instrumentation and OpenTelemetry API spans. Existing AI streaming, scheduler lease, recipient/period uniqueness and uncertain-outcome protections remain intact.

**Files:** `src/lib/performance.ts`, `performance-browser.ts`, `performance.server.ts`, `src/routes/api/performance.ts`, `src/routes/__root.tsx`, `src/server.ts`, `src/lib/cloudhike-browser-client.ts`, `cloudhike-query.server.ts`, `report-processor.server.ts`, `.env.example`.

`VITE_PERFORMANCE_SAMPLE_RATE` controls sampling; `PERFORMANCE_LOG_ENABLED=1` enables server operation/resource logs. Configure an OpenTelemetry SDK/context manager/exporter in the hosting runtime to obtain distributed traces; API instrumentation alone does not export traces. Production log retention, p75 aggregation by metric ID, fleet-wide intake protection and dashboards require hosting/collector configuration. No paid infrastructure was provisioned and no model generation was triggered to test monitoring.

### 9. Development/dependency reliability

**Status: Completed and verified for the targeted changes; repository-wide lint remains failed and requires further correction.**

ESLint now excludes generated deployment/output directories and the generated route tree. The initial repository lint audit reported **28,907 errors and 19 warnings**, predominantly existing formatting violations. Those files were not mass-reformatted. New performance modules are separately linted.

The existing `cross-spawn` override was updated **7.1.0 → 7.1.1**, the patch for the [reviewed Windows command-injection advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f). The dependency audit changed from **4 high / 7 moderate** findings to **0 high / 8 moderate**. This is not a claim that the dependency tree is vulnerability-free; remaining moderate findings need separate compatibility review. No forced major upgrades were applied.

**Files:** `eslint.config.js`, `package.json`, `package-lock.json`, `.gitattributes`. New runtime dependencies are web-vitals, the OpenTelemetry API and TanStack virtualization; the fourth installed package is the virtualizer's core dependency. Existing features were not removed to reduce bundle size.

## Final validation and bundle measurements

- Full serial regression run: **580 passed, 41 skipped**, 133 passing test files and two skipped disposable-database suites. Command: `node node_modules/vitest/vitest.mjs run --maxWorkers=1 --testTimeout=20000`. The 20-second deadline is a test-harness allowance on this Windows host, not an interaction-performance target.
- Focused follow-up: **8 passed**, including document-route metric attribution, actor-scoped read reuse, collector privacy and large-grid scrolling. These overlap the full suite; they are not eight additional independent workflows.
- Final TypeScript check: passed (`tsc --noEmit`). Final local production build: passed.
- Targeted ESLint on the new performance modules/tests and build/lint configuration: passed. Repository-wide lint remains failed as documented above.
- CloudHike rollback checks: six role/warehouse/report checks and six POS/payment/stock checks passed. The inventory migration comparison additionally preserved tested result sets/denials, with all fixtures rolled back.
- Concurrent native read-only verification passed for both inventory RPCs in both pharmacies and the supplier; every returned row matched the requested tenant. This is a bounded concurrent-read check, not sustained load testing.
- Production-preview static asset MIME/cache checks passed. Image alternatives decode at original dimensions; original EXIF orientation is unchanged.
- `.gitattributes` now disables line-ending conversion for native CloudHike migrations. Filtered and unfiltered Git object hashes match for migration 0048, protecting the existing exact-byte migration ledger without changing an applied migration.
- No production deployment, Git push, external model generation or business-data fixture commit was performed.

The initial emitted JavaScript asset total was **4,550,348 bytes**. The final emitted JavaScript asset total is **4,639,929 bytes** (1.97% higher), while the workspace route chunk is **54,970 bytes** / **16,855 bytes gzip**, down from 692,046 / 181,553 bytes for that chunk. Smaller feature entry chunks do not imply a smaller total codebase or a proven complete first-load byte reduction: splitting relocates shared code, and monitoring/virtualization add code. No whole-page loading-speed percentage is claimed.

A development HTTP smoke check returned 200 for `/` and `/auth`, and 401/no-store for unauthenticated `/api/cloudhike-auth`. A cold Vite homepage request took 6,283 ms and the auth page 41 ms; these are not production benchmarks and are not evidence that the 800 ms TTFB target has been met. Server timing headers were present. The temporary production-preview process was stopped; the existing local development server remains the normal entry point.

## Workload-dependent and outstanding items

- **Not applicable to the measured workload:** new Redis infrastructure, sharding, extra load balancers or increasing pool sizes. No evidence justified adding them to a roughly 32 MB database. Metadata caching remains schema-only; no tenant data or live role decisions are globally cached.
- **Existing behavior retained:** server-side inventory pages remain capped at 1,000 records, the offline catalogue still loads the complete authorized scope, independent reads run concurrently, transaction retries keep their existing idempotency keys, model calls remain server-side with existing deadlines/streaming, and mutations remain transactional. Optimistic financial stock/payment changes were not introduced.
- **No change needed:** the app uses system fonts rather than an additional remote-font request chain. Public pages already use SSR; authenticated workspaces deliberately retain client hydration/offline access behavior.
- **Requires infrastructure configuration:** deploy server functions near CloudHike, confirm production connection budgets across instances, verify CDN compression, configure trace/log export and retention, and validate scheduler/worker timeout budgets for long AI reports. Production cutover and external scheduling were not executed.
- **Implemented but not verified:** real-user p75 LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 and TTFB ≤800 ms; physical Android/iOS, low-powered devices, slow/interrupted browser networks and sustained multi-user production load. Automated bounds/rollback checks are not a substitute for these tests.
- Further large-scale pagination for complete admin/catalogue lists remains future application work. A finite boundary test suite cannot certify universally zero unauthorized access; no tested tenant/branch/price boundary was weakened.
- Remaining moderate dependency findings and the repository-wide formatting/lint backlog prevent a blanket production-readiness claim.

## Evidence and repeatable checks

- `scripts/audit-performance.mjs`: asset sizes, actual-data stock calculation and native RPC samples.
- `scripts/test-inventory-performance.mjs`: current-vs-migration output/denial comparison inside a rolled-back development transaction.
- `scripts/verify-inventory-performance.mjs`: native adapter reads across all three businesses using a read-only connection.
- `scripts/optimize-static-images.py`: regenerate the image alternatives without changing originals.
- SQL execution plans, image sizes, HTTP/cache results and audit outputs are in ignored `tmp/performance-*.local` / `tmp/performance-*.txt` evidence files. They are intentionally not published with private source rows.
- Measurement guidance: [Google web-vitals](https://github.com/GoogleChrome/web-vitals) and [OpenTelemetry JavaScript instrumentation](https://opentelemetry.io/docs/languages/js/instrumentation/). Dependency patch: [reviewed cross-spawn advisory](https://github.com/advisories/GHSA-w3gc-668g-rf8f).
