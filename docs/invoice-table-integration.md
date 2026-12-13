# Invoice table integration

The existing project already supports TypeScript, Tailwind v4 and shadcn. UI components live in `src/components/ui` (`@/components/ui`), configured in `components.json`; styles and theme tokens live in `src/styles.css`. Keep this configured folder rather than adding a second root-level `components/ui` tree, so CLI-generated components and application imports resolve consistently. No additional dependencies, providers, icons or image assets are required for this table.

`src/components/ui/table-01.tsx` adapts the supplied [Invoice Table](https://21st.dev/@felipemenezes098/components/table-01) using the existing shadcn table primitives. Its props accept stored record IDs, invoice numbers, payment information, numeric amounts, status content, details and optional actions. It computes the footer total from the supplied numeric rows, supports currency formatting and uses the existing table's contained horizontal scrolling on small screens. Cancelled invoices remain visible but are excluded from the live total.

The demo is `src/components/ui/table-01/demo.tsx`. Its four sample invoices are never used as live data. Its display-only IDs are derived from the demo's own rows; they do not allocate business invoice numbers.

The business Invoices view opens `DocumentsTab` with its invoice filter selected and uses real, tenant-scoped `DocumentService` records. Preview, permitted draft editing, status changes and linked sale/return actions are retained. Other document types keep their existing views.

Production record IDs come from Postgres `gen_random_uuid()` with a primary key. Invoice numbers use the existing locked per-business server counter, with the database's unique `(pharmacy_id, doc_number)` constraint. Existing numbers are preserved. Draft creation reuses an unchanged request's idempotency key on retry and rejects simultaneous local save attempts. A new number is displayed after the server saves it; the browser never predicts, reserves or renumbers stored invoices. No database migration is required.

Validation commands: `npx vitest run src/test/invoice-table.test.tsx` and `node --env-file=.env.local scripts/test-invoice-numbering.mjs`. The native checks target the required CloudHike project's development database only and roll back their temporary invoices and counters.
