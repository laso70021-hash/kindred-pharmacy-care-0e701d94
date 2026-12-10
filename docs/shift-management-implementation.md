> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Shift management correction — 28 November 2026

The existing Shifts module now uses explicit manual starts, a server-synchronized personal status, owner review of excessive hours, and branch-scoped team visibility. The migrations did not rewrite historical start/end times or sales ownership.

## Verified causes

- Open shifts had no automatic end and `workedSeconds` used the device's `Date.now()` when no end timestamp existed. Logout did not close a shift. Planned hours only affected a display calculation.
- The old banner automatically created staff shifts after two minutes, including after a previous shift ended while the application remained open.
- The header interpreted missing query data as Off Shift. Under the actual branch-restricted staff identity, a legacy open shift with `branch_id = NULL` was hidden by the restrictive `shifts.view` policy. This was reproduced with the staff JWT identity in a rollback transaction.
- A platform-admin header describes the authenticated administrator, whereas team history contains staff user IDs. The screenshot alone does not establish that a matching display name is the same authenticated identity. Roles and display names are not used to impersonate employees.
- The owner had an existing profile but no staff membership row. Resolving names exclusively from the staff list therefore produced “Team member.” The new snapshot resolves each authorized shift's profile relationship directly.
- Hours by Employee and the staff-hours chart previously summed unresolved active hours together with closed hours.

## Behavior

- Login, refresh, reconnect, role switching, branch switching and ending a shift never create a shift. The new explicit manual start RPC delegates to the existing start implementation. Cached clients' old automatic-start entry points are disabled; those clients must refresh.
- Start, break, resume, approved extensions, handover acceptance and closure retain database timestamps. The timer advances from a returned database timestamp using monotonic `performance.now()`. Open-shift calculations require an explicit synchronized reference rather than defaulting to the device clock.
- The named **My shift** button remains visible during role preview and branch selection. It distinguishes loading, failure, stale/offline, active, break and confirmed off-shift states. It indicates when a personal active shift belongs to another selected branch.
- Reassignment does not hide an existing personal shift. Only personal status fields are returned outside the current branch assignment; financial summaries remain protected. The employee gets an assignment warning and the owner can review the shift.
- **Currently on shift** groups employees by visible branch, includes empty branches, and supports employee, role, branch and condition filters. It shows identity/avatar, timing, sales, transactions, supporting activity and review warnings. Data refreshes every 30 seconds.
- **Next handover** shows the actual recipient of an unaccepted recorded handover. There is no employee scheduling/roster table in the existing system; a future scheduled employee is not inferred or invented.
- Planned hours remain expectations, not automatic closing times. Owner-configured reminders cover planned completion, overtime, manager review, forgotten shifts, inactivity and approaching business closing time. Inactivity and closing time never pause or end a shift.
- Staff request an extension; authorized managers approve it. Entering a manager's name is no longer treated as approval.
- All application sign-out paths use the central AuthProvider guard. Employees can end and reconcile their shift, explicitly keep it open, or cancel. A failed/offline status lookup does not fabricate Off Shift or an end time.
- **Hours by employee** separates confirmed closed, provisional active, review-required, approved overtime and unapproved overtime. The staff-hours chart excludes unresolved hours. `shift_time_metrics` provides the corresponding server-side contract for future performance/rewards calculations.
- The existing Report button now includes server-verified hours, review classification, branch, payment/cash information and linked sales grouped by business calendar date. Owners/managers can use the existing closed-shift review RPC from that report.
- The business owner can close an active forgotten shift using a verified UTC end time and mandatory reason. The database rejects an end before recorded transactions, cash movements, breaks or relevant shift events. Original/corrected snapshots, reviewer, reason and server correction time are written to `shift_events.details`. Repeating the identical closure is idempotent.
- Settings include business timezone, operating days, opening/closing times, overnight/24-hour operation, inherited branch overrides and reminder thresholds. Only the actual business owner can change these settings.
- Daily sales use business calendar dates, defaulting to Africa/Dar_es_Salaam. Preset reporting ranges follow the synchronized business date; calendar midnight starts a new reporting day without closing an overnight shift.

## Database and security

Applied through the user-authorized the retired backend connection to project `jegvtxmdxdpedqfptwiv`. The protected local migration directory and generated types were not edited. Reviewed SQL records are retained alongside this document.

Application order:

1. `20261128122131_manual_shift_management_review_and_reporting`: `shift-management-functions.sql`, `shift-management-legacy-personal-access.sql`, then `shift-management-backend.sql`.
2. `20261128122217_schedule_shift_review_reminders`: `shift-management-scheduler.sql`.
3. `20261128123257_label_reviewed_shift_reports_as_corrections`: `shift-management-correction-labels.sql`.
4. `20261128123446_retain_personal_shift_status_after_branch_reassignment`: `shift-management-personal-status.sql`.
5. `20261128123551_make_verified_administrative_shift_closure_idempotent`: `shift-management-final-guards.sql`.
6. `20261128123639_preserve_current_account_write_checks_for_shift_review`: `shift-management-write-access.sql`.
7. `20261128124534_enforce_owner_only_shift_settings_on_direct_updates`: `shift-management-owner-settings.sql`.

Existing `employee_shifts`, `shift_events`, memberships, profiles, sales, cash movements and pharmacy settings were reused. Supporting additions are `employee_shifts.last_activity_at`, `shift_events.details` and the private `shift_report_deliveries` outbox.

The restrictive `shift_permission` policy now also permits a current business member to read their own legacy branchless shift. This does not grant access to another employee's shift or another branch's finance data. A trigger also blocks delegated settings managers and platform-admin sessions from changing owner shift rules through direct table updates. New RPCs check the authenticated actor, actual ownership/permissions, tenant, branch and current subscription as appropriate. Email claiming is service-role-only. The outbox is RLS-protected, owner-readable and service-written; browser roles cannot insert or update delivery records.

The security-advisor baseline had 80 authenticated SECURITY DEFINER endpoints. The new guarded endpoints and removal of two legacy authenticated start grants produce 90. These are intentional authenticated RPC entry points, not anonymous grants; negative authorization tests cover the new write paths. Anonymous exposure, existing RLS notices and existing Auth advisory counts did not increase. See the the archived provider advisory (historical only).

The previous backend ran the `afyadawa-shift-reminders` pg_cron job every five minutes. Its first observed run at 12:25 UTC on 28 November succeeded. Reminders record deduplicated events/notifications; they do not change shift start/end timestamps or status.

## Email delivery

Committed closure/review updates queue an immutable report revision through a database trigger. The browser cannot choose recipients: the worker uses the actual business owner's confirmed Auth email. The existing server-only CloudHike `sendAppEmail` transport is reused.

Normal closure dispatches after the close RPC succeeds. Administrative closure dispatches after the verified closure succeeds. Review corrections are queued as corrected reports. Repeated closure requests do not generate duplicate queue entries. The private worker uses database leases, stable message keys and bounded retries; ambiguous outcomes beyond the provider idempotency window are marked for review rather than blindly replayed. Email failure does not reopen a shift.

The existing secret-protected `/api/public/ai-reports` scheduler endpoint now also processes due shift reports. Production uses the CloudHike Jobs schedule **Afyadawa scheduled reports** (`*/15 * * * *`, `Africa/Dar_es_Salaam`). It sends an authenticated GET with the server-side `CRON_SECRET`, with zero extra request retries. Manage this single schedule under Jobs → Schedules. Development has no recurring report schedule and uses its own CloudHike Email service. Settings show delivery status/history and allow retrying due reports. No new secret was embedded in browser code or committed.

## Validation

- Final application suite: 281 passed; 41 skipped (64 passing files, two skipped files)..
- TypeScript and production build: final results recorded in `.codex-shift-types.log` and `.codex-shift-final-build.log`.
- 38 live-database checks passed in rollback-only fixtures: manual/legacy starts, duplicate prevention, identity/tenant/branch isolation, reassignment without financial access, server timestamps, multiple employees in one branch, extension approval, settings ownership, excessive-hours flags, expired-account write denial, verified closure/audit/idempotency, private email claiming, leases/retries, sent-report suppression and corrected-report labeling.
- Component tests cover loading/error/offline/off status, identity during role switching, no automatic start after two minutes, employee/branch filtering, pending handovers, empty branches, all logout choices and reasoned report review.
- Timing tests cover device-clock changes, business midnight boundaries, overnight operating days, 24-hour operation, approved/unapproved overtime and exclusion of disputed hours.
- Email worker tests cover stable idempotency keys and failure without modifying/reopening shifts. Rollback tests did not send mail. Separately, the genuine employee closure that occurred during verification queued an owner report; the compiled worker sent it successfully through the sender configured at the time. A repeat invocation claimed zero reports. The delivery ledger shows one sent revision and one attempt. Provider acceptance is verified; inbox receipt was not inspected.
- The checksum of original shift fields remained `21733eb104fa232b9721c58cd4caad19` before/after the migrations and scheduled reminder run. New activity metadata is excluded from that comparison; the migrations and reminder job preserved those original values. During final verification, the employee account subsequently recorded a normal `end` action at 12:42:31 UTC for its previously open shift. That independent live closure changed the later checksum to `f6a1a77bf46862fb8599e5c08baac50c`; it was not an automated historical correction.

## Owner review list and limits

The private local `.codex-shift-owner-review.log` records six review items as of 15:30 Africa/Nairobi on 28 November: four excessive active shifts, one excessive closed shift and one closed shift with a pending cash review. It includes actual identities, IDs, original times and associated transaction/activity evidence. It is Git-ignored and is not published with source code. The live owner review view continues to recalculate elapsed/provisional hours.

Active forgotten shifts can receive a verified administrative end. Closed historical timestamps are not rewritten; the existing review workflow approves, flags or requests an explanation for the original record. History is limited to the most recent 500 visible shifts and is explicitly labeled as unsuitable for a complete payroll export.

Live browser visual inspection could not run because both computer-use runtimes failed to initialize with “failed to write kernel assets.” Automated component tests and the production build succeeded. The genuine owner report was accepted by the provider at the time and recorded as sent, with duplicate suppression verified. See the CloudHike Jobs configuration above for the current production schedule. The current sales schema has no void ledger, so reports explicitly identify void counts as unavailable instead of inventing them.

## Changed application files

- `src/components/workspace/PharmacyWorkspace.tsx`, `ShiftControl.tsx`, `ShiftsTab.tsx`, `ShiftTeamPanel.tsx`, `ShiftSignOutPrompt.tsx`, `ShiftSettings.tsx`, `RecordsTab.tsx`.
- `src/components/workspace/PosTab.tsx`, `SalesReportsTab.tsx`, `OverviewAnalytics.tsx`.
- `src/hooks/useAuth.tsx`, `src/hooks/useShiftState.ts`.
- `src/lib/shifts.ts`, `shift-service.ts`, `shift-management.ts`, `shift.functions.ts`, `shift-email.server.ts`, `analytics.ts`.
- `src/routes/api/public/ai-reports.ts`.
- `src/test/shift-close.test.ts`, `shift-management.test.ts`, `shift-status.test.tsx`, `shift-server-clock.test.tsx`, `shift-email.test.ts`, `shift-team-and-signout.test.tsx`, `shift-page.test.tsx`.
- `cloudhike/tests/shift-management.sql` and the SQL review records listed above.

Unrelated pending Covlo changes and the pre-existing offline migration are not part of this shift change.
