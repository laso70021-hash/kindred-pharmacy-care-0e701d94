# CloudHike replica for Afyadawa

Supabase remains the live database, authentication provider and transaction authority.
CloudHike is an additional protected data replica. This feature does **not** implement
automatic database promotion, active-active writes, replacement login or production failover.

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

Passwords, active authentication sessions, private runtime credentials and actual execution
of functions/triggers/jobs are not duplicated. This is an operational data replica, not a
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
snapshot or run the same sale independently on both databases.** Existing device outboxes
keep their operation UUIDs and pending state until the live transactional RPC confirms them.

## Requirements for actual failover

An additional phase must provide compatible transaction procedures and permissions, shared
identity/session verification during an auth outage, a durable idempotent transaction log,
writer fencing and a tested promotion/failback process. Asynchronous replication alone cannot
guarantee zero lost writes, fresh stock or uninterrupted new logins. CloudHike Free cannot
create the custom database roles required for a drop-in Supabase clone.

Outage tests must include an accepted sale whose response was lost, simultaneous cashiers
selling the last unit, delayed replication, expired sessions, revoked branch access and
recovery while one provider remains unreachable. Production promotion remains disabled
until those guarantees are established.
