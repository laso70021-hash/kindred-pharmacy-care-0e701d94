# CloudHike replica for Afyadawa

Supabase remains connected and is the normal authentication, inventory and sales backend.
The ordinary CloudHike replica stays read-only. A separate reserved-stock continuity service
supports password sign-in and POS sales during a Supabase outage, with automatic reconciliation
and return to Supabase for new transactions. It never promotes the asynchronous replica to a
general-purpose writable database.

## Reserved-stock continuity

The source `*continuity*.sql` migrations add server-only reservation and reconciliation RPCs.
The CloudHike-only `0003_continuity.sql` installs the separate `afyadawa_continuity` namespace;
the worker installs it once and records its version. It must not be applied to Supabase.

Set `CLOUDHIKE_CONTINUITY_ENABLED=1` on the server and generate a separate
`CLOUDHIKE_IDENTITY_KEY` (32 random bytes, encoded as 64 hex characters). Never use a browser
environment prefix. Supabase password verifiers are AES-256-GCM encrypted before being stored
on the standby; ciphertext is bound to the source project and user UUID. Passwords themselves
are never stored, logged or returned. Existing Supabase Auth and provider integrations remain.

After deployment and validation, run `node --env-file=.env.local scripts/cloudhike-continuity.mjs
--enable` with `CLOUDHIKE_MIRROR_ORIGIN=https://www.afyadawa.co.tz`. This enables the source's
reservation policy and requests the existing protected worker. `--status` reports readiness;
`--sync` requests recovery and the usual backup sync. No additional scheduler or paid editor is
required. The five-minute worker refreshes credentials, permissions and changed allocations;
an open POS also prepares automatically and detects an outage.

The policy reserves 10% of an eligible batch, with a one-unit minimum when there are at least
two units. It always retains at least one unreserved unit at allocation time and respects
approved stock transfers. Inventory continues to show physical stock; ordinary POS availability
excludes the reserve. Database guards protect the earmarked units from every other writer.
Both POS paths use the `Africa/Dar_es_Salaam` expiry calendar and FEFO. No stock, price or expiry
is invented, and creating a reservation does not record a sale or stock movement.

Each new coordinated sale uses a distinct v8 UUID. Its backend and original request are
persisted before either backend is called and cannot subsequently change. Older operation IDs
are always routed to Supabase. A lost Supabase response remains pending on Supabase; it is never
repeated against CloudHike. A standby sale atomically debits its finite reservation and records
its receipt in CloudHike. On recovery, the service-only source RPC inserts the same sale UUID,
payment and exact allocations once, decrementing both physical and reserved quantities in the
same transaction. Repeated deliveries return the original receipt. Source-persisted terminal
rejections remain rejected even after the account's access is restored.

Recovery freezes standby allocation before reconciling, refreshing permission certificates or
returning unused units to the primary. Changed allocations use durable, idempotent release
receipts; unchanged stock stays in place and is omitted from refresh responses. Lease checks
reject stale installers. Temporary unused allocation records are cleaned up; genuine financial
records, operation receipts and their authorization history are retained. Shift close/break
uses the same reconciliation barrier, and a source trigger prevents closing a shift while its
outage certificates remain active.

The public `/continuity` POS uses an independent HTTP-only, same-site session with protected
server APIs. New sign-in first tries Supabase; a primary password denial or rate limit never
falls through to the standby. Both an Auth outage and a Data API outage are handled. Existing
prepared POS sessions enter the continuity screen automatically, preserving carts and pending
operation IDs. New sales automatically use Supabase again once it is available; accepted
CloudHike sales reconcile in the background. Receipts distinguish confirmed sales from pending
requests. Sign-out clears the standby session as well.

Safety limits are deliberate: outage sign-in requires a previously synchronized, confirmed
password account; unconfirmed, banned, anonymous, MFA, SSO and password-setup accounts do not
get a weaker login path. Identity snapshots and sale certificates are valid for at most four
hours, bounded further by subscription and shift rules. Sales require an already prepared
allowed branch/shift and unexpired reserved units. Sign-up, password reset, starting a required
new shift and other workspace modules still require Supabase. Internet access to Afyadawa and
CloudHike is required. Checkout pauses when ownership, permission or reservation status cannot
be established safely.

Do not roll back to a pre-continuity application or disable its gateway while it has outstanding
operations or reservations. Normal Supabase writes continue through the original sale RPC;
standby reconciliation must use its dedicated transactional RPC, not replay a second checkout.

Verification commands:

- `node --env-file=.env.local scripts/verify-continuity.mjs`: isolated CloudHike SQL concurrency,
  deduplication, expiry, permission and rollback checks; the scratch schema is removed.
- With `CONTINUITY_INTEGRATION_TEST=1`, run `node --env-file=.env.local node_modules/vitest/vitest.mjs
run src/test/continuity.integration.test.ts`: real scratch-schema SQL with a simulated source
  transport, including lost acknowledgements, stale credentials and recovery.
- `scripts/verify-continuity-source.sql`: source checks in a rolled-back transaction; it does not
  leave products, stock changes, sales, payments, permissions or test accounts behind.

## Configuration

Download the project's environment using CloudHike's official setup flow. Keep the download
in ignored `.env.cloudhike.local`. Do not retain the download access token in app configuration.
Copy the database and S3 settings into the ignored `.env.local` with the `CLOUDHIKE_` prefix
shown in `.env.example`. Generate a separate random `CLOUDHIKE_MIRROR_SECRET` of at least
40 characters. Keep these settings in the server environment only; never use `VITE_` prefixes.

The existing Supabase variables and browser client must remain unchanged. CloudHike's Auth,
email and Redis services are not substituted for the current integrations.

## Install and verify

1. Apply the three ordered source migrations `20261203091857_cloudhike_readonly_mirror.sql`,
   `20261203093221_cloudhike_incremental_mirror.sql` and
   `20261203093325_cloudhike_capture_regular_tables.sql` through the usual migration mechanism. The export, preparation, change-feed and acknowledgement RPCs are executable by `service_role`
   only. Its stable read snapshot spans all exported application tables.
2. Start the local app and run:
   `node --env-file=.env.local scripts/cloudhike-mirror.mjs --sync`.
3. Check the completed watermark with:
   `node --env-file=.env.local scripts/cloudhike-mirror.mjs --status`.
4. Compare source and destination counts and retry the same snapshot before publishing.
5. Deploy the worker with server-only CloudHike settings. Verify an unauthenticated request
   to `/api/internal/cloudhike-mirror` is rejected, then perform an authorized sync.
6. Only after deployment succeeds, run:
   `node --env-file=.env.local scripts/cloudhike-mirror.mjs --configure-schedule`.
   The source's existing pg_cron/pg_net installation then requests an incremental sync every five minutes. A recovery snapshot is also taken after source schema
   changes or once the last full verification is more than 24 hours old.

The management credential or database connection needed to apply the source migration is
separate from the Supabase application service key. The service key cannot execute DDL.

For a forced recovery snapshot, use `--full`. The destination-only SQL under
`supabase/migrations/cloudhike/` is installed by the server and must not be applied to Supabase.
Run `node --env-file=.env.local scripts/verify-cloudhike-mirror.mjs` for transactional destination
checks; all its fixtures roll back.

## What is copied

- All regular public application tables, including original record IDs and zero values.
- Storage bucket/object metadata plus file bytes in a dedicated S3 prefix.
- User IDs, email addresses and account timestamps in `supabase_mirror_auth.users`.
- Function, policy, constraint, view and index definitions as an archive, not executable jobs.

Target schemas are `supabase_mirror`, `supabase_mirror_storage`, `supabase_mirror_auth` and
`afyadawa_mirror` (control metadata). Existing CloudHike `public` and `auth` schemas are not
overwritten. Mirror tables have RLS enabled and no PUBLIC privileges or public API.
The connection owning these tables is server-only.

Plaintext passwords, active Supabase authentication sessions, private runtime credentials and actual execution
of functions/triggers/jobs are not duplicated by the ordinary mirror. Encrypted verifiers for
eligible password accounts belong only to the separate continuity namespace. The mirror is an operational data replica, not a
complete standalone Supabase installation or a substitute for a full disaster-recovery backup.

## Consistency and failures

The source export is a single stable database snapshot. Row JSON remains text between
databases to preserve numeric precision. Checksums, SQL row counts and downloaded S3 file bytes, sizes and hashes
are checked before committing the new target snapshot. A database lease prevents overlapping
writers. Full refreshes replace copied rows rather than creating new business transaction IDs.
Public-table row changes are captured in the original source transaction; a rollback also rolls
back its queue entries. Each incremental batch contains whole source transactions. The receiver
remembers event UUIDs and per-row sequence versions, including delete tombstones, so repeated or
out-of-order deliveries do not duplicate records or restore stale values. Queue entries are
acknowledged only after the destination transaction commits. New tables are detected and
instrumented before the next recovery snapshot. Storage metadata and sanitized user metadata
are refreshed with each batch. Backlog counts are reported; a replica with pending events must
not be considered caught up.
Target updates are committed together; a failed export, file copy or SQL conversion leaves
the previous completed target tables intact. File versions are immutable and older object
versions are retained; monitor storage usage. Source files changing during an export may
cause that run to fail safely and be retried later.

If Supabase is unavailable, the mirror stops advancing. **Do not confirm sales against this
snapshot or run the same sale independently on both databases.** Continuity sales use their
separate, finite reserved stock. Device outboxes keep their original operation UUIDs and route.

## Limits of general database failover

General database promotion would additionally need compatible transaction procedures and permissions, shared
identity/session verification during an auth outage, a durable idempotent transaction log,
writer fencing and a tested promotion/failback process for every other mutation. Asynchronous replication alone cannot
guarantee zero lost writes, fresh stock or uninterrupted new logins. CloudHike Free cannot
create the custom database roles required for a drop-in Supabase clone.

The reserved-stock implementation tests an accepted sale whose response was lost, simultaneous cashiers
selling the last unit, delayed replication, expired sessions, revoked branch access and
recovery while one provider remains unreachable. General replica promotion remains disabled;
POS continuity is a separate, scoped protocol.
