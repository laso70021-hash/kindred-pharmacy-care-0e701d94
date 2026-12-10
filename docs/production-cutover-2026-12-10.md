# Production cutover — 10 December 2026

The public website now runs the native application on CloudHike production,
project `8d809c8f-b170-4bad-a3e9-bdd6a330a550`, database `p_512efc20c56c`.
Development was not restored over production. The previous source database was
read only throughout the operation and remains intact for recovery.

## Deployment and domains

Application commit: `715913e63c59d75133d391009c20321a3c7306eb`.
Verified production deployment: `dpl_8FzRsTn1zAv9uo5S3WpnS3KnRwWo`.
Vercel project: `kindred-pharmacy-care-0e701d94`, scope `postkwanza-8243`.
The original deployment and Git history were retained.

`www.afyadawa.co.tz` and `*.afyadawa.co.tz` moved to this project.
`afyadawa.co.tz` moved with a 308 redirect to `www`. All three domain
configurations were verified; unrelated DNS records were preserved.
Google's managed return-site configuration now also allows the main website.
Production uses native sessions, development/preview flags are off, and
automatic business subdomains are enabled. Users sign in again with their
existing credentials; old provider sessions are not copied into native sessions.

## Preserved records

The verified merge contains 17 accounts with 17 encrypted credentials, four
businesses, 911 sales, and 38 private files. The exact sales total is
TZS 2,647,085.00. There are 2,402 product records including retained canonical
aliases, and eight wholesale orders. Existing CloudHike-only data was retained.
Every existing native record ID was preserved by updates/inserts without table
truncation or deletion. The previously authorized demo-order removal remains in
effect; the complete source version, including that removed demo, is archived.

The frozen mirror supplied the reconciliation baseline. Unchanged source fields
kept native edits; disjoint changes merged; conflicting product prices and order
review status used verified newer source timestamps. All 75 changed source batch
quantities matched recorded stock-movement deltas, which were applied while
retaining native stock adjustments. Existing consolidated product references
continued to point to their canonical IDs. Constraints were validated and trigger
settings restored inside the transaction before commit.

The user selected the live website password for the account flagged by the raw
comparison. Normalized credential verification required no existing credential
security-version changes. One new source account and one Google subject mapping
were added. Existing Google subjects were never reassigned. No roles were granted
from user-editable metadata.

## Evidence and recovery

Private local evidence is under ignored `tmp/cutover-20261210/`:

- `native-production-before.json.enc` and its manifest: verified original native
  snapshot, 262 tables and 50,492 records, including schema metadata.
- The 113 `exact-source-*.enc` captures and manifests: exact PostgreSQL JSON text,
  preserving numeric precision, auth state and private-storage metadata.
  `source-latest.json.local` identifies immutable refreshed captures.
- `merge-commit-evidence.json.local`: table preservation counts, source hashes,
  financial totals and credential/file verification.
- `last-successful-source.json.local`: immutable source archive paths for
  reconciliation of any later, separately reviewed source writes.
- `remote-backups.json.local`, `remote-after-backups.json.local` and
  `backup-key-escrow.json.local`: private S3 object paths and checksums.
- `native-production-after.json.enc` and its manifest: verified post-cutover
  snapshot, 291 tables and 52,168 records. All 115 selected before/source/after
  backup objects were checksum verified remotely.
- `native-http-login.json.local`, `live-business-login.json.local`, and production
  workflow/role/dashboard logs: operational verification results.

Backups use an independent AES-256-GCM key in the ignored
`.env.cutover-20261210.backup`. Remote encrypted copies were downloaded and
checksum verified; anonymous reads returned 403. A recovery copy of this backup
key is itself encrypted under a separate HKDF context derived from the
production identity key held at cutover. Preserve that version of the identity
key and the local backup key when rotating credentials. Raw keys were never
uploaded into the bucket or committed to Git.

Source files were copied to immutable private object keys and verified by SHA-256.
Existing native files with matching hashes kept their original links; two new
files were linked. No buckets were made public and no existing file was overwritten.

Source migrations 0055–0095 remain byte preserved. The generated production
extension bundle records both original and executed checksums, including the two
explicit production-guard adaptations. Forward migration
`production/0003_live_source_merge_ledger.sql` records the server-only evidence
table contract. The migration ledger was not replaced.

Restoration must be a separately reviewed forward recovery or isolated restore
from these verified production/source archives. Never use a development restore
as production recovery. After new native transactions exist, do not simply route
traffic back to the old source: reconcile the newer native records first.

## Verification

TypeScript and the Vercel production build passed. Regression failures were
resolved and their focused suites passed. The role-confirmation state is bound
to the selected business and role, preventing a delayed context effect from
clearing a user's confirmation.

Production account tests passed 26 rollback checks without sending email.
All eight workflow suites passed, covering tenant/warehouse boundaries, FIFO sales,
prescriptions, receiving, role refresh, branch management and procurement.
Read-only permission verification passed 11,730 comparisons across 23 actors;
dashboard verification passed 21 checks against the merged totals.

Live HTTP checks passed password login, secure host-only cookies, hydration,
CSRF rejection and logout revocation. The business login test passed the full
receiving-browser binding and single-use transfer flow, rejected an unbound
browser and replay, read 894 authorized business sales through the deployed API,
and denied another tenant and an unknown business address. Temporary fixture
accounts were removed, test sessions revoked, the automation protection bypass
revoked, and the temporary verification-domain attachment removed.

All 113 source table fingerprints matched the committed captures both immediately
before handover and in the final post-handover check. No incremental source merge
was needed. Final evidence is saved separately in the same private directory.
Provider Google return configuration was verified; completing
an interactive Google identity-provider sign-in remains a user action.
