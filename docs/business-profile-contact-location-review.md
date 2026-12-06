> Historical implementation record. Earlier execution results describe the retired backend at the time of writing; they do not prove CloudHike verification. Current development, authentication, storage, migrations and tests use CloudHike exclusively. See `docs/backend-and-workspace-guidance.md`.

> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Business contact and shop location increment

Implemented under Settings → Business Profile → Edit Profile:

- Grouped Business & Registration, Contact & Social Links, and Location & Delivery Details sections.
- Website, international business WhatsApp, Instagram, Facebook, landmarks/directions, latitude and longitude.
- Explicit Use my current location action with browser permission, accuracy feedback and editable coordinates. Location is not requested automatically or saved before submission. Coordinates do not automatically overwrite the address or perform reverse geocoding.
- Safe website/social/WhatsApp links and an explicit shop map link in the saved profile. The contained editor keeps Save and Cancel visible while fields scroll.

Existing base profile fields and EntryService/save_business_entry are reused. New optional values are allowlisted inside pharmacies.settings.business_profile; schema inspection confirmed these fields were not already top-level pharmacy columns. Row mapping remains in pharmacy-service.ts. No new table, generated type, public route, bucket or browser secret was introduced.

Applied the retired backend migration: `20261128153259_extend_business_profiles_with_contact_and_shop_location`; reviewed source is `business-profile-contact-location.sql`. Existing settings.manage tenant permissions, subscription write checks, row locking, audit logging and the transactional save path remain in force. Server validation also applies to direct settings updates. It checks text/allowlisted fields, HTTP(S) links, social domains, country-coded WhatsApp numbers, coordinate pairs/ranges and field lengths. Older clients preserve omitted optional fields; explicitly blank fields can be cleared.

The migration also prevents unrelated contact/branding saves from creating empty shift settings in an unconfigured business. Platform profile maintenance therefore does not become an operating-hours change. Ownership, roles, billing, working durations and reporting history are not taken from profile payloads.

Validation:

- Full application suite: **313 passed, 41 skipped**, 79 passing files/two skipped files. Focused suite: nine passed.
- **19 rollback database checks**: staff/cross-tenant/cross-record denial, persistence, preserving hours and ownership/billing, invalid/deceptive/credential links, phone/coordinate validation, atomic failure, text/field allowlist, legacy preservation, clearing optional values, platform maintenance without configuring hours and expired-account denial.
- **18 existing business-day database checks** passed after the migration.
- TypeScript, targeted semantic ESLint, production build and Git whitespace checks passed. Security advisor counts were unchanged; no anonymous or authenticated endpoint was added. Existing project findings remain listed in the the archived provider advisory (historical only).
- GPS and external navigation were tested with mocks/links only. No real location was captured, customer profile edited or email sent for testing. Database fixtures were rolled back.

Git source is pushed through the existing main branch. Vercel deployment and browser/inbox smoke testing remain unverified because the previously reported tools/runtime blockers persist. This does not mark the master plan's production gate complete. QR/public profiles, customer payment accounts, shelves and catalogue enhancements remain separate increments.

Rollback UI changes with a normal new revert commit. Preserve stored profile values and business-time history. Database rollback, if needed, should restore the previous save-function definition with a reviewed migration while retaining the compatibility fix for unconfigured business hours; do not delete business records or rewrite published Git history.
