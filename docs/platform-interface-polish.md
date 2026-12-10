# Afyadawa shared interface polish

Brand source: `src/lib/brand.ts`, `public/brand/afyadawa_logo.png`, `public/brand/app-icon.svg`, `src/styles.css` and the existing workspace styles. Existing blue actions, navy navigation, red capsule mark and logo files are preserved.

Applied skills: Unslop (hierarchy, restrained surfaces and readable controls), Hallmark (app-screen accessibility and browser audit), Astryx (divide/reveal/resize/swap responsive layout guidance, retaining the existing React/Tailwind stack), Hairline Adopt (existing capsule mark as source), Hairline Create (bounded capsule opening interaction using the unchanged engine and bench).

The shared `platform-polish.css` styles are scoped to existing pharmacy/supplier/admin workspaces, authentication and the public landing page. Workspace routes, component trees, handlers, permissions and transactional data paths are retained. The existing viewport-bounded POS layout is retained. Desktop keeps its sidebar and fluid content; phone uses the existing navigation drawer and product/cart layout. Forms use readable input text and touch targets; table figures use tabular numbers. Focus and reduced-motion rules apply across the platform.

The capsule is an optional public footer link to `/brand/hairline-afyadawa-capsule.html?theme=light`. It is an illustration, not a replacement for the official logo. Two rounded halves, a central join and two dots retain the mark's identity. Hover/touch opens it slightly; leaving closes it. The tour visits left, right, then leaves. Motion sleeps when settled/offscreen and respects reduced motion. Build from `artifacts/brand-interaction/afyadawa-capsule.js` with the Hairline skill's build tool; do not edit generated HTML or the engine/bench.

Verification: 74 focused tests passed (72 workflow checks plus 2 visitor-help checks); TypeScript, focused ESLint and the final local production build passed. Browser checks cover 1440×900, 390×844 and 320×740 authentication, registration, reset navigation and real shipment tracking. No horizontal overflow, readable focus, touch target checks and rendered maps are checked without saving records. The Hairline validator and eight-state browser look pass. Hallmark's authentication render audit reports zero failures/reflex findings after fixes.

Limits: the existing signed-in browser is unavailable to automation, so this run does not visually certify every authenticated page or claim a new backend transaction test. Existing operational component tests cover POS, purchasing, returns, statements and delivery behavior. No database records, stock, refunds or permissions were changed, and no test/demo rows were inserted.

Unslop reference credit: Damir Sokolovsky, https://heydamir.design/unslop, CC BY 4.0.

Fresh-context finish review: ship for captured public/auth polish; authenticated workspace rendering remains unverified. The final 320px browser assertion confirms visitor help begins at y=16 and does not intersect Continue. All checks used read-only public data and local UI state.

## Tenant overview and authenticated checks — 10 December 2026

The supplied dark dashboard reference now guides the business overview hierarchy: four headline figures, sales chart and payment distribution, followed by stock, purchasing and activity panels. `business-overview.css` is scoped to `BusinessDashboard` and `DailyWorkspaceDashboard`; it does not theme the platform admin overview. Afyadawa's blue actions, navy navigation and original capsule/logo remain. All figures and charts use existing authorized data, with no invented trends or sample records. Expiry figures retain their semantic contrast and reporting date fields use the overview theme.

Delivery rows retain one set of links, permission checks and handlers. On phones the same rows become labelled cards with visible status and actions; desktop retains the table. POS retains its viewport-bounded product browser and visible total/charge controls. Customer statement filters and print controls wrap on phones, with the ledger scrolling within its own section.

Identical concurrent `has_business_permission` reads for the same session and arguments share only the pending response; completed permission decisions are not cached. Independent business/branch permission reads and wholesale financial reads run in parallel. An experimental request cap was removed after tracing showed it delayed analytics behind background refreshes. Existing mutation request IDs and the three-second role refresh remain. The local built server reads the runtime production guard dynamically while retaining localhost/development database restrictions. Vite ignores generated artifact directories so screenshots cannot reload a live form.

Authenticated browser checks use temporary ordinary tenant staff identities and their own explicit access profiles, not platform admin impersonation. They exercise transient POS add-twice/remove, real customer selection and print invocation, and opening/cancelling delivery status dialogs. They do not charge, save purchase orders, receive stock or issue refunds. The separate native delivery test uses a rolled-back transaction and checks normal staff, denied staff, pharmacy/public tracking, failed attempts, retries, receiving, returns/refunds and return to sender. Its operational fixture cleanup was independently checked after the interrupted process closed.

Current captures and machine-readable browser results are under `artifacts/signed-in-layouts/`. Loading-state captures are not evidence that financial or purchasing records have finished loading. The local server runs at `http://127.0.0.1:5173` against the existing development backend; no production deployment is part of this work.

Resume verification — 10 December 2026: the local Vite server returned HTTP 200.
The two newly added refresh tests now use the same five-second initial render wait
as the existing scope tests. All 31 focused browser-client, daily-dashboard service
and dashboard scope/refresh tests passed. A fresh supplier Overview browser run
completed on desktop and phone with no loading timeout or horizontal overflow;
temporary identities and their access records were removed by verified cleanup.
The harness deliberately blocks dashboard AI server-function requests, so its
Insights fetch alert does not verify live AI availability. Background reads remain
slow; this check confirms completed rendering, not a performance target.
Logs: `resumed-finance-tests.log` and `resumed-supplier-check.log` in the same
artifact directory.
