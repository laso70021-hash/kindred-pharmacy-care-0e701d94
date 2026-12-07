> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Pharmacy Care Hub

Imported website: https://github.com/laso70021-hash/Phamarcy-starter

This is an independently maintained repository. It can be developed with Codex,
any coding platform, or local development tools, without an external editor
association or platform credits.

Current repository: [kindred-pharmacy-care-0e701d93](https://github.com/laso70021-hash/kindred-pharmacy-care-0e701d93).

## Platform independence

Frontend, server functions, database migrations and deployments can be maintained
directly from this repository. Preserve published Git history and existing
business records. Historical handoff documents do not require using their
original coding platform.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Use the configured, ignored `.env.local` for the existing CloudHike project. The local app uses its development database, native HTTP-only sessions and private storage. Keep all database, session and storage credentials server-side. New backend migrations belong in `cloudhike/migrations/`; prior immutable SQL is archived under `cloudhike/historical-migrations/`. Both application and tests import native CloudHike clients directly. Regenerate schema contracts with `npm run types:cloudhike`.

See [the CloudHike migration and order verification notes](docs/cloudhike-local-migration-review.md) for receiving prices, supplier-created orders, validation and remaining configuration.

Run `npm test` for application regressions and `npm run test:cloudhike` for live development-backend checks. The latter refuses production targets, uses rollback-only operational fixtures and sends no email or model requests. See [the native backend cleanup](docs/cloudhike-native-backend-refactor-2026-12-06.md) for the migration paths and verification limits.

Transactional email uses the existing CloudHike Email service through server-only
`EMAIL_API_URL` and `EMAIL_API_KEY`. The complete private Vercel export is generated
by `node scripts/export-vercel-production-env.mjs`; import `.env.vercel.production`
into Production and redeploy. Keep it out of Git. The previous email transport
remains a temporary fallback until these settings are present.

The branch isolation and configurable staff-access implementation is documented in [the access audit](docs/branch-access-audit.md). Its database regression suite is `cloudhike/tests/branch-access.sql`; it runs in a transaction and rolls back its isolated fixtures.

See [bulk product import](docs/bulk-import.md) for pharmacy and supplier import setup, receipt review and verification.
