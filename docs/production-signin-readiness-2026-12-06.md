# Production sign-in readiness — 6 December 2026

**Superseded preflight notes.** Native CloudHike production setup is now active;
see [the completed production cutover and Vercel environment instructions](cloudhike-production-cutover.md).
The observations below describe the earlier pre-cutover state, not the current
production database. The public Vercel Production environment has now been
imported and redeployed; anonymous authentication and Google redirect checks pass.

Verified site: `https://kindred-pharmacy-care-0e701d94.vercel.app`.

The public native authentication endpoint returned HTTP 503 with code
`AUTH_ORIGIN_NOT_CONFIGURED`. The required Production environment value is:

```dotenv
CLOUDHIKE_AUTH_ORIGIN=https://kindred-pharmacy-care-0e701d94.vercel.app
```

The local development endpoint continues to return the expected HTTP 401
`INVALID_SESSION` to an anonymous caller. Development's native migration gate
is `preparing`, its workspace marker is `development`, and operational readiness
is true. These local settings must not be promoted by changing the development
database's marker or enabling development mode on Vercel.

## Code fixes prepared

- Production connections no longer send the unsupported `statement_timeout`
  PostgreSQL startup parameter. Local/direct development retains 15 seconds.
  A read-only connection through the actual production pooler succeeded and
  verified its existing server statement timeout of 30 seconds.
- Origin mismatch, local-only flags, missing database configuration and an
  uninitialized native backend now receive distinct actionable messages.
  Origin validation, activation checks and caller authorization remain in place.
- Missing native schema errors are identified without returning SQL details.
  Unexpected failures keep the existing generic service-unavailable response.
- No UI markup, layout, styles, roles, passwords or business records changed.

## Remaining production prerequisite

The configured production CloudHike database currently contains a replica. The
read-only audit found no native migration gate, native query catalogue,
`public.pharmacies`, or `auth.users`. The corrected production runtime connects
successfully and reports `NATIVE_BACKEND_NOT_READY`, as expected.

Production therefore needs a separately verified native schema, account/data and
private-storage cutover before sign-in can succeed. Preserve the existing
production replica and the current operational records. Never overwrite
production with a development database restore, change the local environment's
marker to production, or bypass the migration activation gate.

The ignored `.env.vercel.production.draft` contains 22 settings, with available
credentials copied from `.env.local` and the verified HTTPS origin above.
`CLOUDHIKE_PRIMARY_ENABLED=0` remains deliberate until production readiness has
been verified. The draft is not an upload-ready activation file.

This verification did not change production data or Vercel settings. After production is prepared, import
the finalized file into Vercel's **Production** environment and redeploy the
reviewed code. Configuration and code changes require a new deployment.

## Validation

- 34 targeted authentication, password, Google identity, browser transport and
  startup-recovery tests passed.
- TypeScript, targeted ESLint, whitespace checks and the production build using
  the actual Vercel Nitro preset passed.
- Read-only production runtime probe connected successfully and identified the
  missing native schema. No production data or environment settings were changed.
