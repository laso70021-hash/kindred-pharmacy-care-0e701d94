# Pharmacy Care Hub

Imported website: https://github.com/laso70021-hash/Phamarcy-starter

This project was built with [Lovable](https://lovable.dev).

Current repository: [kindred-pharmacy-care-0e701d93](https://github.com/laso70021-hash/kindred-pharmacy-care-0e701d93).

## Development ownership

Code, database migrations, configuration and deployments are maintained directly in this repository and its connected tools. Development does not require Lovable credits or use of its editor. Existing Git history and working provider integrations remain intact. Follow [AGENTS.md](AGENTS.md) for database access, secrets and testing requirements.

## Development

For local development, you need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Copy `.env.example` to `.env` and configure the existing Supabase project locally. Keep the service-role key and all other secrets in the local environment or the hosting provider's secret settings. `.env` is intentionally excluded from Git; only `.env.example` is versioned.

The branch isolation and configurable staff-access implementation is documented in [the access audit](docs/branch-access-audit.md). Its database regression suite is `supabase/tests/branch-access.sql`; it runs in a transaction and rolls back its isolated fixtures.
