# Admin Overview reference layout

The Overview content is extracted into `AdminOverview.tsx`. Sidebar, navigation, top header and other modules retain their existing markup. A byte-for-byte comparison of the navigation/header section against the previous commit passed. Overview-only canvas padding is denser.

The reference arrangement is recreated with tinted KPI cards, compact AI insights and feature switches, a line/area chart with distinct compact axis labels, plan donut, recorded health checks, registrations, activity, rankings, plan-distribution bar, recommendations and assistant. Existing navigation callbacks, feature-toggle persistence, date filtering and assistant server action remain connected. Desktop uses a right recommendations/assistant column; mobile stacks panels without horizontal overflow.

Platform Revenue still reads confirmed `subscription_payments` through the existing paginated ledger reader. Confirmation dates determine the card/trend period. Clicking the ledger caption opens Subscriptions & Billing. No assumed commission, per-business fee or sample-reference amount is introduced.

New Overview-only reads supply actual sale-item product rankings and recorded health checks. They use the authenticated browser client and existing RLS; there are no schema or policy changes. Product totals are grouped by product id, use recorded line amounts before invoice-level adjustments and honor the selected dates. Health shows its recorded status/check time rather than the legacy synthetic fallback. Read-only database verification found 176 joined sale-item rows, six health records and existing authenticated read grants.

Verification: component tests exercise panel rendering, subscription navigation, feature switches and the ledger chart; ranking tests verify id-based grouping and distinct axis ticks. A separate headless Chromium context rendered isolated demo fixtures at 1435px and 390px. Screenshots were inspected, page-error count was zero and document width matched viewport width at both sizes. This checks component layout, not the user's authenticated production session. Demo fixtures are test-only; no live customer settings changed.
