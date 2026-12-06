> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Applied branch access backend migrations

25 November 2026. The implementation used direct the retired backend changes. This repository is independently maintained and can be developed and deployed with any coding platform, without an external editor association.

All seven migrations below were applied to external the retired backend project `jegvtxmdxdpedqfptwiv`. Local filenames match the hosted migration ledger, and local SQL copies preserve the applied bodies. Do not reapply them to that project. Fresh destinations must first receive the repository's existing ordered migrations and required configuration/data.

1. `20261125093832_branch_access_foundation.sql`: employment, branch preflights, internal stock helper revocation and indexes.
2. `20261125094025_configurable_staff_access.sql`: business profiles, capabilities, branch overrides, authoritative snapshots, staff management and audit.
3. `20261125094814_enforce_business_permissions.sql`: price-safe workspace RPCs, RLS boundaries and preserved transactional RPCs with capability checks.
4. `20261125134712_complete_access_boundaries.sql`: delivery/shift/report access and delegation checks.
5. `20261125135919_validate_access_delegation.sql`: delegation validation across membership/invitation write paths.
6. `20261125140246_protect_secondary_price_reads.sql`: financial/secondary price boundaries and safe search paths.
7. `20261125140711_finish_access_management.sql`: supplier capability separation, suspension-only delegation and dedicated suspension RPC.

`cloudhike/tests/branch-access.sql` passed 40 assertions on the hosted target after the last migration, with transactional rollback. This includes negative authorization probes and successful stock workflows. It selects existing nonadministrator identities for authenticated role simulation but creates business fixtures inside the rollback transaction; no credentials are required or extracted.

The frontend reads the new snapshot and scoped RPCs. Deploy frontend and backend as a compatible set. Existing generated client/types were not manually edited; local casts accommodate new RPCs until generation is available.

The repository remote is `https://github.com/laso70021-hash/kindred-pharmacy-care-0e701d93`. Existing remote history was fetched and retained; the work is based on its current main branch. The formerly tracked `.env` is removed from version control and ignored locally. Supply secrets through the local/runtime secret environment; no server secret belongs in the repository.

After reconnecting another backend, independently verify destination accounts, memberships, private buckets, storage policies, registration configuration, and business data. Schema migration alone does not copy those resources. No external account/data migration was performed in this task.
