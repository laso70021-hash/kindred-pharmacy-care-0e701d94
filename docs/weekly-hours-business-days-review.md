> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Business operating hours and reporting days — implementation increment

## Status and use

Source and database implementation verified; production deployment gate remains open.

Owners open Settings → Business operating hours & shift reminders, or Branches → Business operating hours & reminders. They can set individual weekdays, opening/closing times, closed days, explicit 24-hour flags, branch inheritance/overrides, timezone and business-day turnover. Apply Monday to all days, Mark as 24/7 and Reset affect the unsaved form until Save is selected. Employee duration settings remain separate and owner-controlled.

The workspace header and branch monitoring show configured operating status using the synchronized server clock and business timezone. The previous day's overnight period is evaluated after midnight. Existing tenants without saved hours show Operating hours not configured. Hours are informational/reminder settings and never block POS or start/close employee shifts.

Sales Reports → Daily sales summary explicitly selects Business day (owner cutoff) or Calendar day (midnight). The database calculates inclusive start/exclusive end boundaries, totals, transactions, discounts and tax for the selected branch or authorized business. Recorded sales include unpaid amounts and are labeled separately from cash received. Existing detailed analytics/export behavior is retained.

## Reporting history

Midnight remains the default. Reporting cutoff/timezone changes take effect on a future local reporting date, shown in configuration history. Closed historical dates retain their original configuration. The transition period may be longer or shorter than 24 hours; the report displays both exact boundaries and timezones. Daylight-saving dates also use actual timezone boundaries rather than a fixed 24-hour interval.

The current period is resolved against its actual boundaries, including the hours before a newly configured cutoff starts. New pending changes supersede earlier unactivated changes. Activated configurations remain in the server-owned history; all saved rule changes are additionally recorded in audit_logs. Invalid transitions that would create a non-positive period are rejected. Clients cannot supply or rewrite reporting history, and older settings clients retain the new fields when saving unrelated values.

## Existing components reused

ShiftSettings, shift_rules/save_shift_rules, pharmacy settings JSON, audit_logs, branch relationships, WorkspaceService, useShiftState, existing permissions, Sales Reports and live branch monitoring. No new table, public bucket, generated types, or privileged browser key was added.

Database changes applied through the existing the retired backend plugin:

1. `20261128145035_add_weekly_operating_hours_and_versioned_business_day_reports` — `weekly-hours-and-business-days.sql`.
2. `20261128145159_preserve_business_time_permission_error_contract` — `business-time-permission-errors.sql`.
3. `20261128145407_retain_business_time_fields_on_legacy_settings_saves` — `business-time-legacy-settings.sql`.
4. `20261128145631_resolve_current_period_across_reporting_cutover_changes` — `business-day-cutover-transitions.sql`.

Each SQL source records the applied migration and is retained in deployment order. Local protected migration directories and generated files were not edited.

## Validation

- Full application suite: **304 passed, 41 skipped** across 75 passing files and two skipped files. Focused suite: 24 passed.
- **18 new rollback-only database assertions**: staff/foreign-tenant denial; weekly persistence/validation; invalid turnover rejection; server-owned history; legacy saves; superseded pending settings; stable historical midnight periods; custom 08:30 boundaries; fractional final-second inclusion; exclusive next-period boundary; branch/consolidated totals; independent calendar totals; correct current period before a new cutoff; 23-hour and 25-hour DST days; cross-tenant finance denial.
- Existing **38 shift-management database checks** and **10 owner-duration checks** passed after the main migration. No real customer schedule, shift, transaction or email was changed by fixtures.
- TypeScript, targeted semantic ESLint, production build and Git whitespace checks passed. Whole-file formatting inconsistencies from the existing source were not expanded into unrelated rewrites.
- Paman Pharmacy read-only owner-context calendar summary returned EAT midnight boundaries (`21:00 UTC` to `21:00 UTC`), without changing its configuration or adding sales. Secondary tenant isolation used rollback fixtures with non-admin identities.
- Security advisors: one additional intentionally authenticated SECURITY DEFINER report endpoint; anonymous/RLS advisory counts unchanged. The new RPC verifies actual finance and branch permissions, including for read-only subscriptions. Trigger/validation helpers are not directly executable by browser users. See the archived provider advisory (historical only).

## Deployment limits and next phase

GitHub source is ready for the existing deployment branch. Vercel context/deployment tools are unavailable in this session. Browser automation previously failed to initialize with a kernel-assets filesystem error. No production deployment, inbox rendering, live Paman UI test or production smoke-test success is claimed. The supplied master plan's production gate is not marked complete; later PDF/performance/competition/badge phases remain pending.

Rollback frontend changes with a normal new Git revert commit. Keep reporting history and audit records. Any database rollback should be a separately reviewed migration preserving those records and the owner-only guards; do not delete settings or rewrite sales/shift timestamps. Existing clients can continue saving settings without erasing the new business-time fields.
