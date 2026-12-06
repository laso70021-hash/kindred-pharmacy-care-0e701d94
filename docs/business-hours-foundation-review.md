> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Business Hours foundation phase

Applied migration: `20261128163658_central_business_hours_service_with_breaks_and_inheritance`. Review source: `business-hours-central-service.sql`. No existing customer schedule was changed by deployment. Database fixtures roll back.

The authenticated configuration, preview and save RPCs normalize legacy schedules, validate optional breaks (including overnight), and evaluate availability using the server clock and business timezone. Only the actual business owner can save, subject to an active subscription. Preview does not persist. Server-owned audit metadata ignores forged actors and timestamps.

Saving through the new service activates business-wide inheritance for existing and future branches. Legacy branch configuration remains stored for audit/rollback, but is excluded from effective hours. Employee shift durations remain intact. Disabling hours retains schedules and reporting configuration. Physical opening hours do not stop employee shifts or block POS.

The browser service validates responses and drafts with shared schemas. Existing operating-status and reminder adapters understand disabled hours, breaks and centralized inheritance.

## Verification

- Applied database: 29 isolated checks passed and rolled back.
- Preflight regression fixtures: weekly/reporting 18, business profile 19, shift management 38 checks passed.
- Focused application tests: 16 passed across five files.
- TypeScript and production build passed; targeted semantic lint passed.
- Security advisor change: three intentionally authenticated, guarded SECURITY DEFINER RPCs (97 to 100); anonymous exposure and other existing findings unchanged. See the archived provider advisory (historical only).

## Deployment gate and remaining phases

The attached workflow requires a verified Vercel deployment after each phase before advancing. This gate was initially blocked by unavailable deployment access. After CLI sign-in, foundation commit `e10941a` was verified production READY on the correct Git-linked Vercel project, with HTTP 200 from its production domain. See `business-hours-ui-review.md` for the subsequent UI phase and remaining browser-verification limitations.

This is the backend foundation, not completion of the requested dashboard. The new content-area UI, quick presets, unsaved-change protection and live server preview remain next. Existing Opening Hours UI is retained until that phase. Actual-owner editing is implemented; delegated custom-role editing is not added.

The subsequent reporting integration must remove fixed UTC+3/calendar-day assumptions in scheduled reports and workspace statistics, and consistently use versioned server boundaries. Existing expense dates have no historical time-of-day; do not fabricate custom-cutoff allocation. Profit requires reliable recorded cost data. Email/PDF and public availability integration still require explicit verification. Historical finalized periods must remain unchanged.
