# Completion review — 27 November 2026

## Existing architecture reviewed

The application uses TanStack Start and React Query. AuthProvider owns authentication hydration and the auth listener. Browser data access uses pharmacy-service.ts and caller-owned Supabase clients. Business access profiles and branch-scoped permission RPCs are authoritative; workspace role previews do not grant permissions. Paid/trial eligibility is enforced in database write functions and mirrored in billing.ts and plan-access.server.ts. Product and batch RPCs redact unauthorized fields. Clinical dispensing and stock/sales operations remain in existing transactional SQL functions.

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
- Dedicated chat supports a live chart, text/image attachments, supported browser dictation, English/Kiswahili and report downloads. AI is unavailable offline; offline operational transactions remain separate.

## Boundaries requiring backend or product inputs

The complete clinical-platform vision in the supplied specification exceeds the existing pharmacy schema. Doctor, nurse, dispenser and customer briefing text does not create those account roles, a patient record system or a MedPoint integration. No complete, licensed interactions/allergies engine or validated cash-flow model is available in this repository. Covlo must say when those inputs are unavailable; it must not invent clinical checks or missing business figures.

DailyMed references support verification of official medicine labels. They do not establish local regulatory approval, patient-specific drug matching or comprehensive interactions coverage. Professional review remains required.

Existing user-owned chat history is editable/deletable under existing RLS. It is not an immutable AI audit/usage ledger. Persistent quotas, non-deletable tool audit events, branch-revocation-aware history and clinical data retrieval require a Lovable-managed schema change. See the backend handoff. No new migration or schema modification was made for Covlo in this change.

## Validation

The full application suite passed 244 tests; six additional provider/conversation-isolation tests passed in a focused run (250 passing tests total). Forty-one environment-dependent tests were skipped. Separately, the connected external database passed 16 offline sync/deletion checks and 40 branch-access checks; fixture data was rolled back. TypeScript and both the hosted production build and local Node production build passed before the final PWA status refinement; the final build/type checks are rerun for that refinement.

The configured OpenRouter provider answered a synthetic connection check with the exact requested model, using 22 tokens and no business or patient data. Browser inspection verified the hero, annual pricing and production rendering. The local preview command now uses Nitro; on Windows, build with `npm run build:local` before `npm run preview`. Normal hosted builds retain their existing platform presets.

Browser validation of signed-in flows depends on an authenticated test account; no user credentials were invented or reset. The in-app browser did not report service-worker readiness, so full installed-device/offline-browser QA is not claimed. Unsupported browsers and registration failures now receive explicit status messages rather than an indefinite preparation message.

The pre-existing untracked offline migration was left untouched. Application and rollback-test changes can be committed independently; Lovable remains responsible for recording backend schema changes. A database-only request was sent to the linked Lovable project to verify the external Supabase destination and address payment idempotency and durable AI governance.
