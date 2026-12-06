> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Settings completion and sale document correction

## Reported sale_id error

Reproduced PostgreSQL error 42702 in create_business_document: the predicate `si.sale_id = sale_id` confused a local variable with the sale_items column. The local source-sale variable is now named distinctly throughout the function. The existing function signature, transaction, numbering, permissions and sales/stock paths were preserved.

Applied migration: `20261128154235_disambiguate_source_sale_in_business_documents`, source `fix-document-sale-id.sql`. The fix and rollback test were pushed first as commit `3475d5b`.

Five rollback checks passed: create a paid invoice from a completed FIFO sale, create another numbered invoice, retain the sale total/line quantity, avoid another stock deduction, and deny foreign business/sale access. No real transaction or invoice was created by testing.

## Requested Settings cards

All six requested destinations are now functional: Business Profile, My Businesses, Opening Hours, Staff & Roles, Shelves and Delivery Riders. Existing Branches and Working Hours destinations remain available.

Shelves manages named storage locations with a unique code per branch, optional directions, editing, archive and restore. It does not assign products or move stock. Values are stored in existing tenant settings; saves serialize on the business row, enforce settings.manage and current subscription permissions, validate branch scope and payload fields, preserve other settings and write audit entries. The client maps/validates records in pharmacy-service.ts. Invalid saved data is surfaced rather than silently cleared.

Applied migration: `20261128154646_add_tenant_scoped_shelf_location_management`, source `business-shelves.sql`. No new table, generated file, bucket or secret was needed. The new authenticated shelf RPC is explicitly guarded; anonymous execution is revoked. Security advisors show one additional intentionally authenticated SECURITY DEFINER endpoint, with anonymous/RLS counts unchanged. See the archived provider advisory (historical only).

Delivery Riders reuses StaffTab, filtering members, pending invites and access details to delivery_rider. New accounts and invitations default to that role. All staff and pending invitations still count toward the plan limit; filtering never creates extra seats. Existing server permissions and account/invitation functions remain unchanged. No invitation was sent and no real user was created or reassigned during testing.

Opening Hours retains its weekly rows, Open/Closed switches, explicit 24-hour choices, Monday copy, overnight labels, timezone and branch inheritance. Its dedicated page now has an explicit Cancel action that discards the unsaved view without calling save. Owner-controlled editing remains a core feature without a paid-feature wrapper; normal expired-account write restrictions remain in force.

## Validation and rollout

- Ten focused component tests passed for Settings destinations, shelf create/cancel, read-only accounts, rider filtering and seat limits, rider defaults and Opening Hours save/cancel behavior.
- Thirteen rollback shelf database checks passed: persistence, duplicate-code handling, same code in another branch, update/archive/restore, audit retention, preserving hours, tenant/branch scope, unknown IDs, closed branches and expired-account denial.
- TypeScript and production build passed. Targeted semantic ESLint had no errors; StaffTab retains two existing fast-refresh warnings for its exported invitation helpers.
- Full application suite: **319 passed, 41 skipped** across 81 passing files and two skipped files, using `npx vitest run --maxWorkers=2 --reporter=dot`. Default-parallel runs hit inconsistent async form-test timing; the Opening Hours test now waits for query readiness, and the bounded full run passed. Fixtures were rolled back; no customer data was altered for testing.
- Browser automation and Vercel deployment remain unverified because the previously reported runtime/tool blockers persist. The production gate is not marked complete.

Rollback UI with a normal new revert commit. Keep stored shelf/audit records. Database rollback should use a reviewed follow-up migration; reverting source alone must not restore the ambiguous sale variable or delete operational history. Unrelated pending Covlo changes and the existing offline migration are excluded from this increment.
