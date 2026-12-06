# CloudHike production setup — 6 December 2026

The required CloudHike project is `8d809c8f-b170-4bad-a3e9-bdd6a330a550`.
Its production native backend is active. Development remains a separate
environment; no development database restore was applied to production.

## Data preservation

Production's existing provider account tables, replica and continuity schemas
were preserved. The native schema was built separately in empty namespaces.
An explicit record reconciliation retained production-only records and current
operational changes, including the previously authorized demo-order removal.
Existing passwords, business identities and Google subject mappings were retained.
Development sessions, reset links and OAuth requests were not imported.

Verified native records include 3 businesses, 16 accounts, 8 branches, 865 POS
sales and payments, 2,394 products, 2,391 batches and 7 wholesale orders.
Recorded POS sales total TZS 2,480,140. The deleted `WO-261203-DC20F` demo order
was excluded. These are cutover verification totals, not permanent application
constants.

A checksum-verified private backup is retained both locally and in production
storage. The backup checksum is
`fc83f8db3eed65b33c173c8fd8790f721469dc6fbd5a33739ad7c4cecaa53dde`.
All 36 private files were copied to a new versioned prefix and verified by
read-back checksums. Existing objects were not overwritten or removed.
Anonymous backup downloads returned HTTP 403.

## Schema and migration lineage

`cloudhike/migrations/production/0001_native_baseline.generated.sql` is generated
by `scripts/generate-production-schema.mjs`. It contains schema definitions,
not business data or credentials. Its checksum is
`655001d417b1f3d78d48896aaaeb3809640a5b5eb2c25375a25fcd2d3b918fef`.
Original migrations remain byte-preserved. Production's
`afyadawa_primary.production_cutovers` ledger records the baseline, backup,
verification evidence and inherited source migration lineage. Development-only
historical migrations were not replayed by falsifying an environment marker.
The applied generated baseline also preserves source function-body whitespace
and line endings. Do not run a formatter on this applied migration.

Reconciliation tools refuse a populated native destination, a changed source
snapshot, mismatched checksums or an unverified private backup. Application
activation follows a dry run, record read-back, constraint validation, storage
verification and authorization/transaction tests. Business triggers are enabled
and normal RLS remains enforced. The existing production mirror namespaces are
retained as a frozen archive; the application dispatches to native tables.

## Vercel environment

The private upload file is `.env.vercel.production` in the repository directory.
It is ignored by Git. Export it with:

```powershell
node --env-file=.env.local scripts/export-vercel-production-env.mjs
```

Application credentials are copied from `.env.local`. The managed Auth URL and
publishable key come from this project's production CloudHike environment.
The exporter verifies the separate production target and active migration gate.
It excludes development connection strings and does not print secret values.

Import this file into the Vercel project's **Production** environment and deploy
the latest `main` commit again. The canonical application origin is
`https://kindred-pharmacy-care-0e701d94.vercel.app`, without a trailing slash.
Keep development and local-preview flags at `0`. Do not upload `.env.local` or
the earlier `.env.vercel.production.draft`.

The origin check normalizes whitespace, host casing, the default port and a root
trailing slash. Missing, malformed and mismatched settings have distinct error
codes. Mismatch responses include only configured and received website origins;
they omit paths, queries and credentials. Request headers never select a trusted
origin or bypass authentication.

## Google sign-in

Google OAuth credentials remain managed in CloudHike's Auth Providers settings.
Vercel uses `CLOUDHIKE_AUTH_URL` and `CLOUDHIKE_AUTH_PUBLISHABLE_KEY` server-side
to connect to that configuration. It does not need the managed Google client
secret or CloudHike's Auth admin secret.
The documented `AUTH_URL` and `AUTH_PUBLISHABLE_KEY` names are also accepted;
explicit project-prefixed settings take precedence. Existing migrated password
accounts continue through the CloudHike-backed application session service, with
their original credentials, account IDs, confirmation state and role checks.

CloudHike must allow the production site's origin under **Sites users can
return to**. The provider callback remains CloudHike's own `/callback/google`.
The application receives the handoff at `/auth?native_google=…`, removes its
short-lived token from the URL immediately and exchanges it for the existing
HTTP-only native session. Single-use state and a separate HTTP-only binding
cookie protect the exchange. The server verifies the CloudHike session and
resolves its Google subject from provider-owned tables. Only the pre-existing
native Google mapping can authorize an application account. Email matching
does not grant an account or role.

The integration was reviewed against CloudHike's [quick start](https://cloudhike.dev/docs/quick-start),
[Auth](https://cloudhike.dev/docs/auth) and [environment](https://cloudhike.dev/docs/environment)
documentation. Provider cancellation/error fragments are cleared before reading
the existing cookie session, so cancelling Google does not cause a workspace
startup error or log out an existing session. Rejected password responses retain
their message and code as an Error for the existing sign-in form. Provider
outages, rate limits and malformed responses are distinguished from invalid
identities. The bearer token and project publishable key are sent only to the
configured CloudHike session endpoint; administrator secrets remain unused.

## Verification and deployment limits

Registration and the public homepage load published pricing through
`GET /api/public/plans`. This endpoint uses an anonymous read-only transaction
and a fixed projection of active subscription plans. It accepts no query-driven
table, column or write operation. Private quota configuration and tenant data
remain outside this response. Administrative callers keep the authenticated
catalogue path. Registration displays loading, unavailable and retry states
instead of an empty plan grid, and requires a loaded plan before continuing.

The read-only production contract audit matched all 136 inherited tables,
675 functions, 1,363 columns, 626 constraints, 94 triggers and 258 RLS policies,
including the full application dispatch catalogue. The Vercel production build,
TypeScript and targeted lint passed. Production account/HTTP verification passed
40 checks. The full UI/unit run passed 602 tests and skipped 41; one existing
import-screen query-loading test timed out under local resource pressure and
passed with all five tests in its isolated rerun (603 distinct tests passed
across the run and retry).

Production rollback suites cover dashboard tenant/branch/cost scope, optional
prescription checkout, supplier POS/payment/FIFO, order receiving, role refresh,
procurement approvals and retry/idempotency. Account checks cover signup,
confirmation, recovery, passwords, sessions, CSRF, invitations and permission
boundaries; email delivery is stubbed. Managed Google handoff tests stub the
provider session response while exercising the real database and HTTP handler.
The real CloudHike Google start endpoint was separately verified to redirect to
Google. A complete interactive Google login requires the account owner.

The production runtime was verified through its real connection pool: anonymous
session reads return HTTP 401 `INVALID_SESSION`, rather than a configuration
503. The Production environment import and redeployment have now been completed.
Public checks on 6 December 2026 confirmed the same expected anonymous response,
password-field validation (HTTP 400 `INVALID_LOGIN_FIELDS` without attempting a
real account login), and Google initialization (HTTP 200 with a Secure/HttpOnly
binding cookie, followed by CloudHike's HTTP 302 redirect to Google).
No email messages or paid model requests were sent during these checks. UI
markup and design are unchanged. Later environment changes still require a
fresh Vercel deployment.

## Dashboard reconciliation — 6 December 2026

Read-only production verification reconciled all three businesses, their POS
records, confirmed supplier wholesale orders and platform totals (20 checks).
The supplier has TZS 22,750 in POS sales and TZS 39,500 in confirmed wholesale
orders on 3 December; these channels remain subject to their separate permission
scopes. None of the three businesses has recorded sales on 6 December. A zero
for that selected day must not be replaced with historical sales.

Warehouse-scoped finance and buying-price access now controls warehouse POS
profit visibility independently of organization-wide wholesale access. The
service returns an authoritative profit permission; denied cost access stays
restricted. Empty reporting periods offer a latest-activity action derived only
from the already-authorized 30-day reporting rows, using the business timezone
and historical day cutoff. Existing dashboard styling is retained.

Verification passed 56 targeted UI/service regression tests, TypeScript and
targeted lint. Seven production transaction suites passed with fixture writes
rolled back, covering dashboard scope, prescription checkout, supplier POS,
receiving, role refresh and procurement approval/handoff. No migration, role
grant, source-record correction, email or model request was required.

## Workspace access and branch managers — 6 December 2026

Platform administration now takes precedence over a legacy staff membership in
another business; owning a business still opens the owner workspace. A custom
profile without dashboard access opens its first permitted module. Branch or
profile changes reconcile the open module against the new permissions.

The browser mirrors the existing pharmacy reconciliation gate for history and
finance reports. Explicitly authorized finance staff can open Sales without a
manager-only UI restriction. Tenant, branch, override and organization checks
remain enforced by SQL; no user assignments or profile permissions were reset.

Branch forms and branch imports load manager choices independently of inventory
and the full staff directory. Choices contain only active business managers'
IDs and names. The form waits for its lookups and existing values before editing,
and failed lookups offer retry. Saving uses a scoped branch transaction; creation
and changing the main branch remain organization operations. Role assignment
still belongs to staff access management, not the manager dropdown.

Forward migrations 0050–0053 were applied with their original bytes and ledger
entries in development and production. Contracts were regenerated through
`npm run types:cloudhike`. Read-only production verification compared 11,118
permission decisions across 20 actor/business combinations and checked manager
lookups. UI/unit coverage includes all six staff roles, owners and administrators.
Eight production suites passed with fixture changes rolled back, including ten
new manager-choice and branch-edit boundary checks. Business, user and transaction
totals remained unchanged. No email messages or model calls were sent.

## Supplier modules and CloudHike Email

Market Demand normalizes native bigint aggregate strings before rendering and
shows query errors with retry. Messages also displays lookup failures instead
of treating a failed request as an empty inbox. Their query keys follow the
caller/access revision. A module boundary preserves the workspace navigation if
a lazy module fails. Both module and route retry reload a failed dynamic import,
because React caches its rejected promise; ordinary render errors can reset.
Normal page markup and styles are retained.

Production module assets and the native supplier demand/message responses were
checked separately. The demand response contains bigint strings, and the
conversion/rendering and malformed-response cases are covered by UI tests.
An interactive reproduction of the reported browser exception was not captured;
the import-recovery fix addresses a concrete defect in the existing retry path.

CloudHike Email is ready in the existing production project. The shared
server-only sender now prefers `EMAIL_API_URL` and `EMAIL_API_KEY` for account
verification, recovery, invitations, reports and contact confirmations. The
homepage contact handler also uses this shared transport. Rate limits and failed
or uncertain acceptance responses do not trigger automatic mail retries.
Existing production delivery remains available during environment cutover.

`scripts/export-vercel-production-env.mjs` copies the two CloudHike Email settings
from the private production service capture into the ignored, complete
`.env.vercel.production` file. Import it into Vercel Production and redeploy to
activate CloudHike Email there. No credential values belong in Git or browser
variables. Without `EMAIL_FROM`, CloudHike uses its project sender and replies go
to the existing support address; a custom sender requires a verified domain.
The authenticated service rejected an empty recipient list as expected. This
validated connectivity without sending mail; actual recipient delivery was not
tested. Email request/status handling and templates use mocked transport tests.

## Stale dashboard cache recovery

Opening `/auth?refresh=1` loaded Market Demand successfully for the affected user,
confirming the old workspace document was involved. The generated worker had
registered a cache-first navigation fallback before the intended NetworkFirst
route, and the live Vercel `/sw.js` returned 404. Old installations could keep
their earlier dashboard document and fail to receive a worker update.

Workspace documents now use NetworkFirst without SSR-document precaching. The
current HTML document is warmed separately for offline startup; authentication
pages and API responses are excluded. Updates surface the existing device review
panel, and its update action remains blocked while saved transactions await sync.
IndexedDB transactions, sessions and held sales are not deleted.

The Vercel postbuild step generates the worker from the final static directory,
then verifies every precached URL has a published file. Native builds share the
same Workbox policy. A real Vercel-preset local build passed with 184 verified
precache files. Public deployment acceptance checks `/sw.js`, its imported worker
library and supplier module assets, rather than assuming a successful build
means the service-worker files were published.
