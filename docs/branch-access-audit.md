> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# AfyaDawa branch access audit and implementation

25 November 2026. Live backend: `jegvtxmdxdpedqfptwiv` (external the retired backend).
Repository: https://github.com/laso70021-hash/kindred-pharmacy-care-0e701d93

## Audit before implementation

The original inventory query loaded the whole business catalogue and filtered only batch quantities. Products never stocked in the selected branch appeared as out of stock. The initial blank selection aggregated all branches, independent tab selectors disagreed, and stale details survived branch changes.

Existing branches, batch history, FIFO sale transactions, prescription transactions, procurement transactions, memberships, private storage, platform roles, and auth state were inspected before changing them. Roles were six fixed enum profiles; configurable permission profiles did not exist. Employment suspension was inconsistently checked. Products exposed buying prices to all members. Some procurement, prescription rejection, delegation, secondary price reads, and stock helper paths needed stronger authorization.

A rollback-only authenticated SQL probe using an existing Pongwe cashier subject returned one permitted branch, zero other-branch batches, zero other-tenant batches, but 1,860 catalogue products with buying prices readable. No browser token, password, or unauthorized price value was extracted or printed.

## Implemented inventory behavior

- Shared branch selection defaults to the main permitted branch; organization-wide inventory requires an explicit grant and selection. Query keys include identity, business, access revision, assignments, and selected branch.
- Branch inventory includes products with a recorded batch in that branch, including zero-quantity records. Catalogue-only products are excluded from counts, stock status, search, CSV and dashboards. An empty branch remains empty and can receive an existing catalogue product.
- Server-authorized, paginated `workspace_products` and `workspace_batches` return scoped rows and mask unauthorized buying/selling prices. Base table access does not provide a price-read bypass.
- Stock counts, valuations, reservations and expiry use the same scoped projection. Branch changes remove previous results while loading, close product dialogs, and reset product detail state.
- Sales, prescription queues, reports, buyer orders, transfers and role dashboards follow the active branch. Expenses without branch attribution are organization-only. Supplier warehouse KPIs and exports share warehouse scope.

## Implemented access model

Business-owned `pharmacy_access_roles` contain allowlisted capabilities. Eleven configurable default profiles are seeded per business. Existing memberships and invitations retain compatibility roles and gain profile assignment, multiple branches, complete per-branch permission overrides and explicit organization access. Platform roles remain solely in `user_roles`; owner identity remains in `pharmacies`.

Database permission checks validate active employment, business membership, branch assignment, actual capabilities and current subscription for writes. They read current rows rather than stale role claims. A manager-shaped custom profile does not receive manager privileges merely from its name or compatibility enum. Delegation cannot grant permissions or branches beyond the caller's scope. Access changes and suspension are audited. The staff screen supports profile editing, permission selection, assignment, overrides, suspension and history.

RLS and existing transactional RPCs enforce inventory, stock changes, sales/payment/discount, prescription review, transfers, procurement, finance, document, shift, delivery, staff and storage boundaries. Supplier businesses cannot use pharmacy sales or prescription permissions. Internal stock helpers are not directly executable by clients. Security-definer functions use `public, pg_temp` search paths. Existing stock transactions are preserved with authorization preflights.

AI context uses caller-scoped inventory and branch records. Scheduled full-business reports verify current recipient finance and organization permissions. Account creation verifies actual staff invitation permission before privileged Auth operations.

## Validation

- Hosted SQL integration suite: **40 assertions passed**, including authorized receiving, sale/FIFO, dispensing, transfer dispatch/receipt, procurement receipt, duplicate receipt rejection, profile revocation, suspension, price masking, forged writes, cross-branch/tenant denial and restricted delegation. Fixtures run in a transaction ending in `ROLLBACK`; operational records are not retained.
- Unit/component suite: **178 passed, 41 skipped**. Includes zero/50/20 branch inventory, catalogue exclusion, shared selectors, fail-closed loading, identity/cache scope and actual permission decisions.
- TypeScript and production build passed during implementation; final command results are recorded in the delivery message.
- Browser verification: main/Pongwe switching removed stale inventory, selectors agreed across tabs, and configurable role controls rendered. No browser console errors were observed. Real staff permissions were not changed through the UI.
- A post-change authenticated cashier probe returned 647 branch products and zero exposed buying prices; direct private product/batch table reads returned zero rows.
- Repository-wide lint has a pre-existing formatting backlog (9,565 findings in the baseline run). Avoided unrelated mass formatting. Mock tests do not prove hosted RLS; the rollback SQL suite supplies database evidence.

## Scope and operational notes

Legacy expenses, purchase orders, stock alerts and business documents lack independent branch attribution and remain organization-only where necessary. A wholesale order's branch is the buyer receiving branch, not a supplier warehouse; supplier order processing therefore requires business-wide procurement access. No invented warehouse association or historical data rewrite was introduced.

The workspace refreshes access snapshots every 30 seconds; server authorization changes immediately. Open UI visibility may lag until refresh. SQL tests use authenticated Postgres role/JWT-subject simulation, not separate browser logins for every role. No claim of exhaustive penetration testing is made.

Security advisors reported no errors during implementation. Remaining review warnings include intended authenticated security-definer RPCs, the public delivery tracking function, and pre-existing disabled leaked-password protection. Internal-only tables intentionally have no client policies. These account/configuration notices were not silently changed.

## Deployment and recovery

See `branch-access-backend-handoff.md` for applied migration versions. No new browser secret is needed. Keep local server secrets in ignored `.env`; use `.env.example` for configuration names. This repository is independently maintained with any coding platform; preserve published Git history and use ordinary forward commits. If a release needs recovery, restore a compatible frontend and apply a reviewed forward database correction; do not remove stock history or reset the migration ledger.
