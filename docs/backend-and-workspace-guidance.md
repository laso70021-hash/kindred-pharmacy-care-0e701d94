> Current backend: **CloudHike.dev**, project `swahivophamacy` (`8d809c8f-b170-4bad-a3e9-bdd6a330a550`). All new database/auth/storage changes must target CloudHike. Historical provider instructions below are superseded. Existing file paths and compatibility identifiers retain their actual names; do not reconnect the retired provider. See [the backend guide](/docs/backend-and-workspace-guidance.md).

# Current backend and workspace development guide

Effective 4 December 2026. This is current development guidance, not a claim that a production cutover or deployment has been performed.

## CloudHike backend

- CloudHike (CloudHike.dev) is the active backend for the application. Extend the existing native PostgreSQL, authentication/session, private storage and configured server services. Do not make new features depend on the retired provider, add another employee/business database, or restore legacy failover/return behavior.
- Browser data mapping remains in `src/lib/pharmacy-service.ts`. Native requests use the existing authenticated server adapters and live database permission checks. Global roles remain in `user_roles`; tenant roles, responsibility profiles and branch assignments remain in the existing membership/access tables.
- Keep credentials in ignored environment files and server secret stores. Do not send database, service, storage, identity, OAuth or AI-provider secrets to the browser. Preserve RLS, private buckets, subscription enforcement and tenant/branch isolation.
- Native migrations live under `cloudhike/migrations/`; immutable prior SQL lives under `cloudhike/historical-migrations/`. The application and tests import native clients directly, without SDK fallback or Vite interception. Generate schema contracts with `npm run types:cloudhike`. Historical execution evidence is not a claim of current CloudHike verification.
- Historical mirror, migration and authentication-preview notes are archived design/validation records. Their instructions to use the old provider as primary or return to it are superseded by this guide. Read them only when tracing provenance or performing an explicitly requested migration investigation.

## Existing local runtime

Use the configured, ignored `.env.local`. Do not print its values or overwrite it with example credentials. The existing native workspace uses `VITE_CLOUDHIKE_WORKSPACE=1`; the current development backend selection uses `CLOUDHIKE_AUTH_DEVELOPMENT=1` and `CLOUDHIKE_AUTH_LOCAL_PREVIEW=0`. Verify actual configuration before changing it. Development and isolated authentication-preview modes must not both be enabled.

Start the current local application from the repository root:

```powershell
node --env-file=.env.local node_modules/vite/bin/vite.js --host 127.0.0.1 --port 8080 --strictPort
```

Open `http://127.0.0.1:8080/auth`. Check whether the application already owns port 8080 before starting a second server. Native database extensions must be verified against the actual local/development environment marker. Local schema checks, tests and an HTTP 200 response do not prove a production deployment, Google OAuth configuration or a complete signed-in workflow.

## One platform, connected workspaces

For every change, identify the applicable pharmacy and supplier workspaces, owners, assigned employee/sub-role dashboards, branches/sub-branches, warehouses and platform administration. Trace shared services, permissions, subscriptions, notifications, documents and affected records before editing.

- Shared feature: update both business types through shared components/services and one authoritative set of business records.
- Business-specific feature: update its affected owner, staff and branch views and verify the connected counterpart's behavior remains correct. Do not copy an inapplicable feature or broaden permissions just to create visual parity.
- Connected workflow: verify both ends. A staff stock request, owner approval, supplier quotation, warehouse/quality review, dispatch, driver update, dispute and final pharmacy receipt must reference the correct underlying records.
- Sensitive changes: enforce authorization in APIs and database operations, including record assignment, tenant, branch, plan and separation of duties. Stock, sales and documents must remain transaction-safe and idempotent.

## Required checks

Test the pharmacy and supplier workspaces for each related change, including owner and affected employee dashboards. For a change confined to one business type, perform relevant counterpart regression checks. Include successful authorized actions and rejected unauthorized, cross-tenant and cross-branch API calls, plus subscription restrictions, retries/concurrency and downstream totals, inventory, documents and notifications where applicable.

Use real backend integration checks with rollback or disposable development fixtures; leave no test records in production. Report what actually passed, failed or remains unverified. Do not call a workflow complete because its UI renders. Do not push or deploy without the user's explicit authorization.

## Supplied design references

Keep the original **Afyadawa** name/logo, dark navy navigation and blue primary actions. The user explicitly retained Afyadawa branding over the Swahivo branding/light-sidebar theme shown in references. Preserve reference layouts and workflows using those original colours. Inventory and warehouse configuration should offer ready-to-use layouts and blank import templates; advanced positioning stays optional. Applying a layout never creates products, quantities or example business records.

Treat supplied images as the visual and information specification. Match layout, proportions, spacing, typography, colors, icons, wording, table columns, fields, actions and visible states closely with existing platform components and assets. When an image contains two or more interfaces, preserve each distinct role/workflow view and connect them appropriately.

Compare the implemented result with the reference at the intended viewport, then check desktop, tablet and mobile behavior. Preserve accessibility, permissions and data integrity. Explain any conflict with an explicit user requirement or security rule; do not silently reinterpret the reference, invent business information or replace it with a generic dashboard.
