# Pharmacy Care Hub

Imported website: https://github.com/laso70021-hash/Phamarcy-starter

This project was built with [Lovable](https://lovable.dev).

Current repository: [kindred-pharmacy-care-0e701d93](https://github.com/laso70021-hash/kindred-pharmacy-care-0e701d93).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/42e25a5b-39e8-4b6a-82cb-f9f2ce2ed5ab).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Copy `.env.example` to `.env` and configure the existing Supabase project locally. Keep the service-role key and all other secrets in the local environment or the hosting provider's secret settings. `.env` is intentionally excluded from Git; only `.env.example` is versioned.

The branch isolation and configurable staff-access implementation is documented in [the access audit](docs/branch-access-audit.md). Its database regression suite is `supabase/tests/branch-access.sql`; it runs in a transaction and rolls back its isolated fixtures.
