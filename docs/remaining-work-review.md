> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Completion review — 27 November 2026

## Existing architecture reviewed

The application uses TanStack Start and React Query. AuthProvider owns authentication hydration and the auth listener. Browser data access uses pharmacy-service.ts and caller-owned the retired backend clients. Business access profiles and branch-scoped permission RPCs are authoritative; workspace role previews do not grant permissions. Paid/trial eligibility is enforced in database write functions and mirrored in billing.ts and plan-access.server.ts. Product and batch RPCs redact unauthorized fields. Clinical dispensing and stock/sales operations remain in existing transactional SQL functions.

The pre-existing Covlo workspace and floating chat used caller-owned conversations and an OpenRouter business snapshot. They lacked an explicit business/scope check for resumed threads, clearly labelled record limits, streaming, attachments, voice, the supplied avatar and a deterministic revenue forecast. Existing reports already had daily/weekly/monthly scheduling, recipient eligibility, leases and recipient/period deduplication. Existing offline changes introduced a private device queue and a server idempotency function for sales, receiving and expenses.

## Work completed in this change

- Supplied hero photo and Covlo avatar are bundled locally.
- Signed-in account menu provides dashboard, profile updates, settings/password, subscription upgrade, app updates and sign-out.
- Own-profile updates accept only name/phone and derive identity from authentication.
- Pricing uses exact annual plan totals, labels the monthly equivalent, shows actual plan limits and describes approval/payment requirements.
- Live trial banners count days and switch to expired/read-only messaging; active paid accounts suppress trial messaging. Admin payment confirmation and trial extension reuse existing SQL functions.
- Covlo validates conversation owner, business and scope. Context reads explicit permissions before each data category and never uses the service role. Patient records are excluded.
- Context collection paginates to a stated bound; incomplete datasets are labelled. Revenue is not presented as profit. Branch queries do not read business-wide expenses/orders.
- Deterministic calculations and a 28-day revenue baseline provide a seven-day projection and uncertainty interval. Inventory risk and demand estimates exclude expired stock and require adequate history. Advanced forecasts remain plan-gated.
- Tool names and arguments are allowlisted. Tools retrieve authorized facts, perform arithmetic and find official DailyMed label references; they cannot execute SQL or mutate business records.
- Streaming, bounded output, provider errors, timeouts and explicit temporary-rejection retry are implemented. Usage is logged as model/token counts without message contents.
- Lovable applied payment-idempotency and Covlo-governance migrations to the verified external the retired backend project. Repeated identical payment reviews no longer extend the year or duplicate audit events. Thread/message business and branch fields are immutable, and revoked membership removes history access.
- Covlo server calls now admit usage through the service-only quota RPC and finalize confirmed provider token totals and allowlisted tool names in the server-owned audit ledger. Existing plans retain unlimited usage unless an administrator sets a monthly limit. Conservative reservations remain held for unknown provider outcomes until administrator review; the application does not release possibly consumed quota automatically.
- Dedicated chat supports a live chart, text/image attachments, supported browser dictation, English/Kiswahili and report downloads. AI is unavailable offline; offline operational transactions remain separate.

## Boundaries requiring backend or product inputs

The complete clinical-platform vision in the supplied specification exceeds the existing pharmacy schema. Doctor, nurse, dispenser and customer briefing text does not create those account roles, a patient record system or a MedPoint integration. No complete, licensed interactions/allergies engine or validated cash-flow model is available in this repository. Covlo must say when those inputs are unavailable; it must not invent clinical checks or missing business figures.

DailyMed references support verification of official medicine labels. They do not establish local regulatory approval, patient-specific drug matching or comprehensive interactions coverage. Professional review remains required.

User-owned chat history can be deleted by its owner, while usage/tool audit records are server-owned and not writable or deletable by the browser. Branch-revocation-aware history and quota admission are enforced by database policies and functions maintained independently in this repository. Clinical integrations described above remain future work requiring verified data/provider contracts; they are not claimed as implemented.

## Files and migrations

Account and billing changes are in `src/components/account/*`, `src/routes/_authenticated/account.tsx`, `src/lib/profile.functions.ts`, `src/lib/billing.ts`, `RegistrationsPanel.tsx` and the landing page. Covlo uses `src/lib/covlo*.ts`, `src/lib/openrouter.server.ts`, `CovloTab.tsx`, `CovloBubble.tsx`, `CovloComposer.tsx`, `CovloInsights.tsx` and the browser service adapters in `pharmacy-service.ts`. PWA/offline changes are in `vite.config.ts`, `src/components/pwa/*`, `src/lib/offline-*.ts`, auth/startup hooks and POS/inventory/expense integrations. Public branding assets and the package lockfile are included.

Lovable authored and applied `20261127092638_680ca616-cb8e-43a8-9900-09c936dcba04.sql` and `20261127092653_4e99786d-8d50-4ecc-bec9-52f58aa191e2.sql`; these and regenerated the retired backend types were merged without rewriting history. They were not edited locally. `cloudhike/tests/covlo-governance.sql` contains the completed rollback validation of payment conversion, immutable scope, revoked membership, forged audits and token reservation/reconciliation.

## Validation

The final full application suite passed 253 tests across 56 files; 41 environment-dependent tests in two files were skipped. Separately, the connected external database passed 16 offline sync/deletion checks, 40 branch-access checks and 23 new governance checks (79 total); all fixture data was rolled back. TypeScript passed against the regenerated database types, and the final hosted production build passed with 64 PWA precache entries. The public JavaScript bundle contained no OpenRouter/service-role key markers. The local Node production build and rendering were also verified.

The configured OpenRouter provider answered a synthetic connection check with the exact requested model, using 22 tokens and no business or patient data. Browser inspection verified the hero, annual pricing and production rendering. The local preview command now uses Nitro; on Windows, build with `npm run build:local` before `npm run preview`. Normal hosted builds retain their existing platform presets.

Browser inspection subsequently confirmed “Offline app ready.” Unsupported browsers and registration failures receive explicit status messages rather than an indefinite preparation message. Full installed-device/offline-browser transaction QA and signed-in browser flows were not performed; no user credentials were invented or reset. Transaction replay, identity isolation and rejection handling were validated in application/database tests.

The pre-existing untracked offline migration was left untouched. Lovable's backend changes were merged, and its incomplete rollback suite was replaced by the 23 passing checks above. Normal forward commits and a merge preserve the connected project's existing history.
