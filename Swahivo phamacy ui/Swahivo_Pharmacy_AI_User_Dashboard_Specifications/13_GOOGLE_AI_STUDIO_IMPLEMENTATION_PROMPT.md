# Google AI Studio — Strict Implementation Prompt for Remaining User Dashboard Pages

You are the full-stack engineer implementing **Swahivo Pharmacy AI**, not a screenshot generator.

## Inputs

1. The original Platform Super Admin dashboard screenshot and all 16 approved individual admin sidebar destination images. Use these as the common **visual design system**.
2. The approved overview image for each of the 11 user dashboards. Use these for each role's **menu and priority layout**.
3. `00_MASTER_DESIGN_SYSTEM.md` for shared shell and interactions.
4. `01_...` through `11_...` for **every individual non-admin sidebar destination page**.
5. `12_NAVIGATION_AND_WORKFLOW_MAP.md` for backend dependencies, integrations and tests.
6. The current repository, approved pharmacy PRD and valid CloudHike schema. Preserve working features.

## Task

Inspect the app, identify existing routes/components, then implement the actual working page for **every sidebar item** in the 11 user documents. Preserve each approved role overview and its separate sidebar. The Admin reference dictates colors/layout/brand consistency, **not admin permissions**.

### Non-negotiable constraints

- Do NOT rebuild. If existing stack differs from requested Next.js, report the difference and avoid destructive migration.
- Do NOT clone the Admin navigation for the other roles.
- Do NOT add unapproved sidebar links, widgets, Voice Rx/Clinical AI global controls or staff types.
- Do NOT generate a UI presentation while leaving buttons inert.
- Do NOT hardcode metrics, users, supplier licenses, orders or payments.
- Do NOT create duplicate CloudHike rows/tables/services to display a transaction on multiple dashboards.
- Do NOT give Pharmacy Superintendent blanket region/government control; scope by verified assignments.
- Do NOT have client-side Gemini keys, CloudHike service-role keys or arbitrary cross-tenant reads.

### Technical execution

1. Audit routes, components, auth, role/branch membership, CloudHike schema, RLS and reference images.
2. Create a screen matrix: role → sidebar item → route → required view/actions → data source → permissions → tests. Mark existing/partial/missing.
3. Implement fixed navy sidebar, fixed white header, independently scrolling canvas and responsive mobile drawer. Reuse shared components.
4. Per-page: implement the layout in the role spec, backend listing, search/filter/pagination, detail view, CRUD/approval forms as applicable, audit, loading/error/empty/denied states.
5. Implement canonical operations across roles (sales, inventory, PO, prescription, dispensing, expense, payment, shifts, deliveries and subscriptions).
6. Create five relationally valid staging **database** fixtures per applicable domain; never use mock arrays as production data and never seed production with fictional medical/patient/license data.
7. Test authorized user navigation and reload, every button, all View All routes, a complete cross-role workflow, and negative RLS/entitlement checks.
8. Report changed files, actual SQL/migrations, test results, blockers, and non-implemented modules honestly.

## Start order

Owner → Manager → Pharmacist → Dispenser → Cashier → Inventory Manager → Accountant → Supplier → Rider → Customer → Superintendent. Within each role implement every sidebar page in the document's order. Reuse already verified shared services; do not rewrite them for each role.

## Definition of done

The app is complete only if every approved sidebar item opens its correct, functioning, role-authorized canvas backed by real CloudHike records and the cross-role operational data remains consistent. Matching a screenshot by itself is not completion.
