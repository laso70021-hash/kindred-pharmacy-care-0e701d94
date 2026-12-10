# Automatic business addresses

New business registrations receive a server-generated address such as `issa.afyadawa.co.tz`. The name is normalized to a DNS label; duplicates receive `-2`, `-3`, and so on. Reserved names are replaced with `business`. The address stays unchanged when the display name changes. Existing businesses receive stable addresses during migration. Assignment is serialized and protected by a unique index; signup retries do not create extra registrations.

The signup wizard previews the likely address, and the account page displays the assigned address. Reservations do not approve a registration or change subscription, tenant, branch or staff permissions.

## Authentication and routing

The apex/public site keeps its existing landing page. A registered business hostname opens `/pharmacy`; the workspace route matches the hostname to a business from the user's authorized list. A conflicting `?id=` cannot switch the page to a different business. All normal data operations retain existing RLS and permission checks. A user must be that business's owner, an active member or a platform administrator to authenticate on its hostname.

Sessions use secure, HTTP-only, host-only cookies. Moving between the main login and a business address establishes a nonce on the receiving host, returns to the canonical login, issues a 60-second single-use grant tied to the source session and business, then consumes it on the receiving host. Redemption checks the browser binding, source session validity, credential version and current business membership. Replayed, expired, wrong-business and copied grants fail. OAuth and email verification keep the canonical main-site callbacks; Google login from a tenant continues through the main site.

The hostname selects the workspace; it does not grant permissions. Users with legitimate access to several businesses retain that access through the existing application policies. This feature does not change the supplier marketplace's authorized cross-business workflows.

## Deployment

Required application configuration:

```dotenv
CLOUDHIKE_AUTH_ORIGIN=https://www.afyadawa.co.tz
CLOUDHIKE_BUSINESS_DOMAIN=afyadawa.co.tz
CLOUDHIKE_BUSINESS_DOMAINS_ENABLED=1
```

The main origin must be the actual verified public login origin (`https://afyadawa.co.tz` is also supported). Keep `CLOUDHIKE_BUSINESS_DOMAINS_ENABLED=0` until hosting is verified; reservations still happen, while existing sign-in stays on the main app. Preview and local development keep their existing explicit origins and database isolation. Do not put database or session secrets in public environment variables.

Apply these byte-preserved forward migrations to the existing CloudHike project `8d809c8f-b170-4bad-a3e9-bdd6a330a550`, with the environment's migration ledger:

1. `cloudhike/migrations/0096_business_subdomains.sql`
2. `cloudhike/migrations/0097_business_login_binding.sql`

Development application:

```powershell
node --env-file=.env.local scripts/apply-business-subdomain-migration.mjs
node --env-file=.env.local scripts/apply-business-subdomain-migration.mjs 0097_business_login_binding.sql
npm run types:cloudhike
```

Production must be verified independently and migrated forward; never restore development data over it. The new application must not be released before both migrations exist on its database. Regenerate database contracts through their generator.

Add `*.afyadawa.co.tz` to the **same production hosting project** that serves the pharmacy app. Confirm the domain's owner/team and live project's identity first; local historical environment files and older open browser tabs may identify different projects. Preserve all existing email and other DNS records. Configure the exact wildcard routing and certificate-validation records returned by the hosting provider. Verify DNS and wildcard TLS before enabling automatic redirects in the production application. Follow the provider's current [wildcard-domain instructions](https://vercel.com/docs/domains/working-with-domains/add-a-domain).

Verify with a disposable approved business and staff account: signup, email verification, pending approval, activation, root-host routing, password sign-in, Google return, receiving-browser binding, member revocation, logout, expired/replayed grants, unknown host and conflicting workspace ID. Do not claim addresses are live until an actual business hostname resolves over HTTPS and completes these flows.

## Checks

```powershell
node --experimental-transform-types --env-file=.env.local scripts/test-business-subdomains.mjs
npx vitest run src/test/business-domain.test.ts src/test/business-domain-auth.test.ts src/test/auth-origin.test.ts src/test/primary-runtime-environment.test.ts
```

The database fixtures use the required CloudHike development database, stub all email delivery and roll back. Public-origin checks and endpoint tests run locally without production credentials.

## Verified state on 10 December 2026

- Migrations 0096 and 0097 are applied with ledger checksums on both required CloudHike environments.
- Eighteen rollback checks passed independently against development and production. No verification email was sent.
- The wildcard is attached and ownership-verified on Vercel project `prj_iz1noQyiWw6nwkCmVRxoQzhw3NCN` (`kindred-pharmacy-care-0e701d93`), which already serves the apex and `www` domains. A disposable wildcard hostname returned HTTP 200 over validated HTTPS. The existing published application still handles that request; this does not establish that the new routing code is released.
- Production `CLOUDHIKE_BUSINESS_DOMAIN` is set, while `CLOUDHIKE_BUSINESS_DOMAINS_ENABLED` remains `0` until the new application is released and its canonical login origin verified.
- The live `d93` deployment uses commit `16e2281fa31595e023f676119c270a863515ae07` from the previous repository. That commit does not contain `src/lib/primary-runtime.server.ts`. This working repository's origin is the newer `d94` application. The native backend feature cannot be published by redeploying the old Git commit. Public activation requires a separately verified production cutover, including live accounts/data/private files and the correct application release. The main domain has not been moved and production routing remains disabled.
