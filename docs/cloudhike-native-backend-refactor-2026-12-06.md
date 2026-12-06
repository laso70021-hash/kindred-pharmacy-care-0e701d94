# Native CloudHike backend cleanup — 6 December 2026

The application and tests now import native CloudHike clients directly. The
required backend remains project `8d809c8f-b170-4bad-a3e9-bdd6a330a550`
(`swahivophamacy`). Development verification did not deploy or alter production.

## Changes

- Removed the retired browser/server/auth integrations, unused editor login
  broker and their SDK dependencies. Regenerated both npm and Bun locks.
- Replaced client, middleware, context and type imports throughout application
  code and tests. Vite no longer intercepts imports to substitute a backend.
- Generated database contracts from the current CloudHike schema: 94 table/view
  contracts, 358 function names and two enums. Regenerate with
  `npm run types:cloudhike`; the generator only reads CloudHike metadata.
- Moved native migrations to `cloudhike/migrations/`, prior SQL history to
  `cloudhike/historical-migrations/` and SQL fixtures to `cloudhike/tests/`.
  Migration names and applied SQL bytes remain unchanged. Native ledger
  checksums were verified against CloudHike after relocation.
- Applied forward migration `0049_retire_provider_bridge_routines.sql` to the
  CloudHike development backend. It removes four unused service-only export,
  return-path and configuration routines and their private implementations,
  preserving current application/worker routines and earlier migration bytes.
  A live audit confirms zero retired-provider references in installed application
  functions and no obsolete native dispatch entries.
- Replaced the inactive notification channel stub with scoped query invalidation
  on a 15-second visible-tab interval, focus and reconnection. Chat retains its
  existing authorized message polling and native presence heartbeats.
- Preserved the current device offline database name and transaction queues.
- Updated all 35 Markdown documents that referenced the former backend, plus the
  UI specification text index. Historical validation remains explicitly labeled
  as historical rather than presented as fresh CloudHike results.

The UI markup, styles, layout and assets were retained. Business row mapping,
same-origin HTTP-only sessions, CSRF checks, private files, server-side AI,
tenant/branch/role checks, subscription enforcement and transaction retries
continue through the existing native services.

## Verification

- Full regression suite: **583 passed, 41 skipped** across 137 files. The two
  skipped suites require an explicitly configured disposable PostgreSQL instance;
  their historical DDL fixtures must never be installed into a business database.
- Final focused native transport, backend-boundary and notification checks:
  **10 passed**, including the new same-origin private-upload/query test.
- Live CloudHike rollback checks passed: dashboard/report scope (6), optional
  prescription checkout (6), supplier POS (7), receiving/customer approval (16),
  role refresh (4), accounts (22), and both procurement suites. Account email
  delivery was stubbed. All operational fixtures were rolled back.
- Live read checks passed: admin overview (21), complete POS reports (27) and
  inventory queries for all three businesses. Finance masking, foreign branches
  and unauthorized callers were checked. Admin counts matched three businesses
  and 16 users.
- Source/dependency/document scans found no retired SDK, endpoint, environment
  setting or integration in application code, tests, Markdown or dependency locks.
- Final TypeScript and targeted ESLint checks passed. The local production build
  passed; compiled runtime scans found no retired SDK, endpoint or integration.
- Local HTTP checks passed for `/`, `/auth`, `/admin`, `/pharmacy` and the native
  browser module. An anonymous native-session request correctly returned 401
  with `Cache-Control: no-store`. The development server remains on port 8080.

Two previously data-dependent fixtures were stabilized: supplier POS creates a
current temporary shift; receiving creates a unique temporary product identity.
Both remain rollback-only and preserve the actual production permission checks.

Immutable SQL history and read-only replica schema identifiers are preserved.
The two maintenance import scripts connect only to CloudHike databases/storage;
their legacy schema names identify frozen records already hosted in CloudHike.
They are not a fallback provider connection.

Run `npm test` for application regressions and `npm run test:cloudhike` for the
guarded native backend suites. The latter does not apply migrations.

Browser access was unavailable in this chat, so interactive visual/device checks
were not repeated. No commit, push, deployment or production cutover was made.
