> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Backend handoff (historical implementation record)

Status: the payment, immutable-scope, audit-ledger and configurable-quota changes below were authored and applied by Lovable on 27 November 2026 to `jegvtxmdxdpedqfptwiv`, then merged locally. The application uses the resulting service-only `admit_covlo_request` and `finalize_covlo_request` contracts. The completed rollback suite in `cloudhike/tests/covlo-governance.sql` passed 23 checks. The clinical integration inputs remain outstanding product dependencies, rather than implemented clinical checks.

This repository is independently maintained and supports any coding platform. Database schema and function changes may be implemented and validated directly against the verified the retired backend project; preserve existing migration history. Attribution below records previous work and creates no platform dependency.

## Payment confirmation must be idempotent

`review_subscription_payment` currently re-applies a confirmed payment and extends the paid period again. Lock the payment row with `SELECT ... FOR UPDATE`, validate that the decision is confirm/reject, and require a pending status before changing the business. A repeated identical decision should be a no-op. A conflicting decision on an already reviewed payment must fail. Lock the pharmacy row before computing its new end date to serialize separate pending payments. Confirmed payment activation must set status active and billing_choice annual, preserve existing prepaid time and grant the existing provider role through the approved function. Trial dates may remain for history; paid status must determine UI state. Audit each real transition once.

Regression checks: concurrent confirmation of the same payment extends once; two distinct payments extend twice; rejected payment cannot be activated by a duplicate call; a non-admin cannot review a payment; trial-to-paid conversion hides trial messaging and remains writable until the paid end date.

## Durable AI governance

Add a server-owned AI request/tool audit and usage ledger with request IDs, authenticated actor, business/branch scope, verified permission revision, configured model, token totals, allowlisted tool names, status and timestamps. Avoid logging patient data, full prompts or attachments. Clients must not forge, update or delete ledger rows. Enforce subscription usage limits atomically before model calls. Preserve the existing caller-owned data reads and never let model output choose authorization.

Give conversations an immutable branch/scope field and enforce current membership/branch authorization in history RLS. Existing title scope markers are a compatibility guard in the application, not a substitute for a database authorization rule. Require the same scope when attaching a message to a thread.

## Clinical integrations and additional account types

Before enabling doctor/nurse/customer clinical workflows, provide the intended role model, patient consent/retention rules, verified knowledge dataset, licensed interaction/contraindication source and MedPoint API contract. Integrate through authenticated, field-scoped read tools. Include tests for revoked membership, tenant/branch isolation, allergy/interaction failures and professional review. Do not grant roles from profile or user-editable metadata.
