> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Shift emails, live branches and owner-controlled working hours

## Delivered scope

This increment addresses the directly requested email presentation, report link, branch monitoring and owner-controlled working hours. Existing manual shifts, overtime/review workflows, operating-hour storage, tenant permissions, transactional email outbox and idempotency are reused. Completed shift corrections were not rebuilt.

- Shift closure emails now include branded HTML and a plain-text alternative, business/branch/employee details, local timestamps, recorded/planned duration, payments, gross/net sales, discounts, refunds, cash reconciliation and review status. Genuine zero-sales shifts are explicitly identified. Missing financial fields cause delivery failure/retry, rather than fabricated zero totals.
- The report link opens the selected business and Shifts report. Sign-in retains only a strictly allowlisted internal report destination. Access remains subject to existing session, business and branch authorization. A report outside the selected branch or newest 500 visible shifts displays an explanatory message.
- Owners see Live Branch Monitoring in Branches, with staff, multiple open shifts, breaks, review warnings, start times and today's sales linked to visible shifts. Refresh is every 15 seconds while online, with manual refresh and stale/offline labels. It is not a complete all-sales ledger or proof of employee attendance. Calendar-day sales remain midnight-to-midnight in the configured business timezone.
- Branches exposes the existing owner-only operating-hour editor. Owner-controlled default working duration and per-employee overrides apply to new shifts and handovers. Staff cannot choose or change their planned duration. The existing eight-hour default remains when no owner configuration exists. Existing shifts are not rewritten; opening hours never automatically close shifts.

## Database

Applied through the existing the retired backend connection:

`20261128141425_enforce_owner_configured_employee_shift_hours`

Review source: `docs/owner-configured-shift-hours.sql`. Existing pharmacy settings store durations. Insert/update triggers enforce owner durations and validate tenant-scoped employee overrides. Start/handover event minutes reflect the actual inserted duration. No new table, browser-callable privileged RPC, RLS policy or storage bucket was introduced. Both trigger functions deny direct execution to anonymous/authenticated clients; the internal legacy start function remains unavailable to authenticated clients.

Security advisors were reviewed. Existing project advisories remain, including authenticated SECURITY DEFINER endpoints and an anonymous endpoint; the new trigger helpers are not exposed. See the archived provider advisory (historical only).

## Verification

- 19 focused application tests passed across eight files: HTML escaping, local dates and amounts, zero/missing financial data, delivery idempotency/failure handling, internal redirect allowlist, multiple branch employees/breaks/review warnings, stale data, owner-only settings and existing shift workflows.
- Ten database assertions passed in rollback fixtures: staff/cross-tenant settings denial, owner configuration, foreign employee and invalid duration rejection, owner-configured starts and handovers, accurate audit minutes and non-owner duration-update denial.
- Paman Pharmacy read-only owner-context snapshot succeeded: one branch, four visible shifts, correct business timezone. Its four recorded closed shifts have no linked sales and no unlinked same-cashier sales in their recorded windows. No real shift, operating schedule, transaction or email recipient was changed for testing.
- TypeScript and production build passed. Targeted semantic ESLint passed. The standard lint invocation reports existing whole-file Prettier formatting inconsistencies; unrelated source files were not reformatted.
- Live browser validation is blocked by the automation runtime: `failed to write kernel assets ... (os error 3)`. No claim of screenshot verification or inbox-render testing is made. No real email was sent for testing.

## Deployment and remaining master-plan phases

GitHub receives this verified source increment. Vercel deployment and production smoke testing cannot be verified because this session has no Vercel deployment/context tools. No replacement hosting project was created. The production gate in the supplied master plan is not marked complete.

The master plan's additional features are not claimed as delivered here: configurable business-day turnover/effective-date history, different opening times for each weekday, PDF attachments, performance targets, competitions and badges. Existing calendar-day reports retain their current semantics. These require separate increments and the requested deployment gates.

## Rollback

Revert this increment with a normal new Git commit; do not rewrite published history. The database guard is backward compatible with older clients: their submitted duration is replaced with the owner's duration. If disabling it is necessary, an authorized follow-up migration must drop the two new triggers and restore the audited start/handover definitions from the preceding migration. Do not delete settings or historical shift/sales records. Already-sent emails remain unchanged; new emails use the new template after the server deployment.
