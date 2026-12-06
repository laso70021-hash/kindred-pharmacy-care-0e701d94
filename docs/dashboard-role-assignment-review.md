> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Dashboard role assignment and upgrade visibility

Inspected and corrected on 28 November 2026. This change addresses all supported dashboard roles, rather than overriding one user's screen based on a global label.

## Verified causes

- The platform's Users & Roles dropdown called `admin_set_user_role`, which changed only `public.user_roles`. It did not change `pharmacies.owner_id`, staff membership, assigned branches or the effective access profile.
- The live example had a global `pharmacy_owner` label but no owned business and an active cashier membership. The workspace correctly derived Cashier from that membership. Forcing an owner screen from the label would have contradicted database ownership and security checks.
- Staff permissions also depend on `access_role_id` and branch overrides. Updating a role label alone can leave the previous role's permissions in place.
- AuthProvider listened for Auth events; database role edits do not emit those events. Active sessions could retain old platform privileges or cached dashboard data until a later reload.
- SubscriptionBanner and the landing account menu rendered upgrade links without checking the actual business role. The payment RPC was owner-only, so managers did not have a working payment-proof destination.
- Supplier staff always received the supplier business overview instead of the corresponding focused dashboard. Rider eligibility also incorrectly rejected someone who owned or managed an unrelated business.

## Corrected role workflow

Users & Roles now displays actual business assignments derived from businesses and memberships. The dropdown opens a contained assignment form instead of silently changing a global staff label.

For a business role, the administrator selects the business and explicit branch scope. The form shows the current role, access profile and owner. Standard role changes update membership role, the matching default access profile, active status and branch scope together, and remove stale branch overrides. Other businesses' memberships and ownership are preserved. Existing staff/branch plan limits remain enforced by database triggers.

Ownership changes update the selected business's actual owner relationship and synchronize provider labels with real ownership. The UI requires explicit ownership-transfer confirmation. Downgrading the current owner requires a different verified replacement owner. Former owners retain only any existing staff membership; historical sales and shifts are not reassigned.

Platform administrator access is a separate, explicitly confirmed action. It requires a confirmed email and updates the existing admin allowlist. Self-removal and removal of the last administrator are blocked. A business assignment does not silently remove existing platform access; the form provides an explicit removal option for another administrator and explains that retained platform access keeps the platform dashboard as the default.

The old global-only setter rejects business/staff assignments with an instruction to choose a business. It remains available for verified platform-admin grants. Pending invitations for the same verified account and selected business are retired during reassignment so accepting an older invitation cannot restore the previous role or branch permissions. Their rows and IDs are preserved in the audit trail.

The existing workspace mapping remains authoritative: actual owner first, then active tenant membership, then authorized platform-admin inspection. The focused role home and supplier views follow that role. Quick actions are restricted to permitted navigation modules. Supplier finance/inventory roles reuse the existing supplier reports/availability views, supplier riders have the deliveries module, and supplier staff are no longer mistaken for unregistered business owners on the account page.

## Active-session refresh

`my_dashboard_roles` returns only the authenticated account's platform roles, owned business IDs and membership/access revisions. AuthProvider checks this fingerprint every 15 seconds while visible, and on focus/reconnect. A change updates the same user's role flags, purges stale query data and refreshes routing without another login or another Auth listener.

The current authorized business is preserved when an unrelated business assignment changes. Promotion/demotion of platform access and revoked current-business access route to an appropriate available dashboard. Users with several business assignments select the relevant business to see that business's role. A blocked offline database cannot prevent online revocation/refresh; pending offline transactions retain their original user identity and are still server-validated on sync.

## Upgrade and payment-proof controls

Upgrade/renew/manage-plan links in the workspace banner, read-only notice, feature gate and account menu use the actual workspace role. Only business owners and managers with management permissions see them. Staff, unscoped global provider labels and platform-admin inspection do not qualify. Trial/read-only status can still be shown to staff, with an instruction to contact an owner or manager.

Managers receive a business-specific subscription section on their account page and may submit annual payment proof for platform review. The payment RPC independently verifies actual ownership or an active managerial membership with the relevant management permissions. It preserves receipt-path ownership and server-side pricing. It does not activate a plan or change billing dates; approval/confirmation remains platform-admin-only.

## Applied database changes

Applied through the authorized the retired backend connection to `jegvtxmdxdpedqfptwiv`, without editing generated types or the protected local migrations directory:

- `20261128133212_assign_dashboard_roles_in_business_scope` — `dashboard-role-assignment.sql`.
- `20261128133216_allow_subscription_proof_only_for_owners_and_managers` — `dashboard-manager-billing.sql`.
- `20261128133506_prevent_stale_invitations_from_reverting_role_assignments` — `dashboard-role-retire-invitations.sql`.
- `20261128134621_scope_delivery_rider_role_conflicts_to_the_assigned_business` — `dashboard-rider-role-scope.sql`.

No new role table or profile role column was introduced. The `UserProfile.business_assignments` field is an admin display model derived in `pharmacy-service.ts`, not a database profile column or authorization source. The internal provider-role synchronizer is not callable by browser roles. Administrator RPCs check actual platform authority; the refresh RPC is scoped to the authenticated identity. The security advisor lists four additional intentionally authenticated, guarded RPC endpoints; anonymous exposure and RLS advisory counts are unchanged. See the the archived provider advisory (historical only).

The digest of owner relationships, memberships and global role records was identical immediately before/after the migrations and rollback tests (`4d89410df8e702b015de8e5755af31db`). Applying the fix did not choose a new real business owner or rewrite existing staff assignments. An administrator must save the intended business assignment explicitly; a previous global owner label is not treated as permission to transfer a particular business.

## Validation

- 31 live-database checks passed in rollback-only fixtures: all six staff roles, actual pharmacy/supplier ownership, role/profile consistency, ownership downgrade/replacement, branch and tenant isolation, stale global labels/overrides, other-business preservation, platform promotion/demotion/self-removal protection, superseded invitation rejection, manager payment-proof submission without activation, staff/inactive-manager denial and a rider who owns another business.
- Full application suite: 289 passed, 41 skipped. The final platform-grant confirmation test was also run separately; both ownership and platform confirmation component cases passed.
- TypeScript and production build passed. Logs: `.codex-dashboard-roles-types.log`, `.codex-dashboard-roles-build.log`.
- Component tests verify that owner transfer and platform-wide grants require confirmation; staff with a stale global owner label do not receive an upgrade menu; managers get the correct business-specific billing link; and role changes refresh the same signed-in identity on focus even if offline-cache cleanup never resolves.
- Role-home mapping and billing eligibility cover every supported standard role. No test transferred a real business, changed a real employee's role, submitted a real payment proof or reassigned historical transactions; database fixtures were rolled back.

## Use and deployment

Refresh the application, open **Users & Roles**, choose the desired dashboard role, then choose its business and branch scope. Review and save the assignment. For ownership, confirm the transfer; for an owner downgrade, select the replacement owner. The affected account refreshes within 15 seconds or on returning to the app.

Cached older clients must refresh: their global-only business role edit is intentionally rejected. This report records source/database validation; it does not claim an observed Vercel deployment or a live browser ownership transfer. Unrelated pending Covlo work and the pre-existing offline migration are excluded from this change.
