# Stock requests and receipt verification — local review

This change is intentionally uncommitted and not deployed. The migration at
`supabase/migrations/20261203165729_stock_request_receipt_controls.sql` has been
installed only in the local PostgreSQL copy. Supabase remains connected; neither
the hosted Supabase database nor CloudHike was changed.

## Try the flow

Run `npm run dev -- --host 127.0.0.1 --port 8081 --strictPort` and use your existing
sign-in. The ignored `.env.local` enables `VITE_LOCAL_STOCK_WORKFLOW=1`.
The Stock Transfers and Orders screens display a local sandbox notice.

- **Stock Transfers → Request stock:** choose an authorized destination and source
  branch, delivery date, products and quantities. The table shows on-hand stock,
  reserved/held stock, available stock, minimum, confirmed incoming, source availability,
  pending customer requests when authorized, and replenishment needs. This same flow
  serves pharmacy branches and supplier warehouses/branches.
- **Orders → My supplier orders → Create order:** select a source business and receiving
  branch. Use All products, Low stock, Out of stock or Recommended. Select products
  and enter quantities in the table; review the existing order cart. Submit a new
  quote request or add to an existing unquoted order. Source prices are rechecked.
- **Pharmacy to pharmacy:** the source owner must first enable the buyer's actual
  business UUID under **Catalogue access for another business**. Revocation blocks
  new requests. Ordinary users cannot publish another business's stock.
- **Wholesale orders:** the same existing quote/payment-proof/approval/dispatch
  stages apply to pharmacy and supplier sources. Teams receive local notification
  rows, and the existing shared-order views and Excel downloads use local orders.

The connected supplier currently has no products; its catalogue correctly stays
empty. No example products were added to the running application. The integration
checks use a rolled-back local fixture for that supplier scenario.

## Quantities and identity

Replenishment refills the configured minimum after available and confirmed incoming
stock. Unconfirmed customer requests are informational, not promised incoming stock.
No minimum, pack conversion or forecast is invented. External products require a unique
medicine/strength/form/unit/pack match for automatic buyer-stock suggestions.
Unmatched products remain selectable for explicit user review and a manual quantity.
Supplier quantities use the product's recorded selling unit; carton conversions are
never assumed. Expired stock, approved transfer reservations and continuity reserves
are excluded by the existing availability functions.

New destination products inherit verified quoted purchase price as their initial
selling price without the old invented 30% markup. Authorized users should review
retail pricing through the existing product workflow before selling the new product.

## Receiving

Receivers cannot enter received/damaged quantities. The database rejects quantity
overrides even when the browser is bypassed. A receiver either confirms the dispatch
manifest or reports a discrepancy comment.

An internal discrepancy holds the whole receipt. Another authorized manager with
receiving and transfer approval permissions verifies actual accepted quantities and
records a reason. The reporter cannot resolve their own discrepancy. Over-delivery
requires a separate dispatch. Short stock stays visible as a transfer variance.

For external orders, a discrepancy holds the whole receipt. The independent source
manager documents verification/correction of the original dispatch. The receiver
must then confirm the original quantities; they can reopen a discrepancy if the
delivery still differs. This flow does not silently change paid order quantities or
invent credit notes. Short deliveries remain unreceived until independently resolved.

Request keys, revision checks, order/transfer locks and exact allocation checks
prevent repeated submissions or receipt confirmations from creating extra stock.

## Isolation and local testing

The development-only Vite gateway connects exclusively to `127.0.0.1:55432`.
It validates the existing Supabase session and rechecks current authorization using
read-only requests. SQL also enforces the copied tenant/branch permissions and RLS.
The gateway has an explicit operation allowlist and no live-write fallback. It does
not bypass RLS or expose a service role credential. Browser storage receipt uploads
and live supplier chat are disabled in the local order workflow to avoid contacting
real suppliers. Use a local payment-proof reference when reviewing a test quote.

The source schema and selected operational rows were inspected/exported read-only
into ignored `tmp/stock-*.local.json` files. Credentials and the persistent local
database stay under ignored `.local-stock/`. This is a stock-workflow sandbox;
unrelated existing application modules continue to use their normal providers.

With the local dev server running:

```sh
npm run stock:local:update
npm run stock:verify
node scripts/verify-local-supplier-profit.mjs
npx vitest run src/lib/stock-request.test.ts src/lib/stock-transfers.test.ts src/components/workspace/TransfersTab.test.tsx
npx tsc --noEmit
npm run build:local
```

The SQL scenario scripts roll back their operations. Concurrent checks install the
complete migration into a disposable local database and remove that database in
`finally`, preserving the running sandbox. No test writes target a hosted provider.

Initial local restoration, when a fresh read-only snapshot is available, is
`node scripts/local-stock-db.mjs --restore`. It refuses to overwrite an existing
local stock database. `stock:local:update` updates feature routines while retaining
local records. No hosted migration, push or deployment command is part of this work.

## Supplier daily activity permission correction

`20261203165756_supplier_profit_admin_access.sql` is also installed only locally.
It allows an authenticated platform administrator to inspect supplier cost snapshots
without tenant membership, while retaining every procurement, selling-price,
buying-price and finance permission check. Other organizations remain inaccessible.
Empty reporting periods do not request cost snapshots. If the cost endpoint denies
access, authorized daily activity still loads and the restricted profit panels are
hidden; transport/database failures remain visible.

## Supplier Business Insights and subscription proof testing

The shared daily dashboard now includes supplier POS transactions alongside confirmed
wholesale orders. POS follows the selected warehouse and its own sale timestamp;
wholesale uses confirmation time and verified supplier-wide permissions. Buyer
branch IDs are never supplier warehouse filters. Staff without finance access see
only their authorized activity; buying-price permissions still gate cost snapshots.

`20261203165801_subscription_proof_without_receiving_accounts.sql` is staged for a
future release and installed only in the local sandbox. Existing payment references
or private receipts can be submitted as pending evidence even without configured
receiving accounts. Owner authorization, server pricing, duplicate protection,
receipt ownership and administrator confirmation remain required. This does not
charge money or activate subscriptions.

With the existing development sandbox flag enabled, subscription quotes and proof
writes use the loopback database. Receipt files stay under ignored
`.local-stock/receipts/`; downloads require current owner authorization. Live payment
history remains visible alongside local test submissions. The form labels this
mode explicitly. Hosted builds retain the normal private storage and RPC paths.

Run `node scripts/verify-local-subscription-proof.mjs` for disposable PostgreSQL
checks. Add `--install-local` to install the staged routine into the existing
sandbox without overwriting its records. No production migration, proof, push or
deployment is performed.


Restock checkout now calls `submit_marketplace_order` once for order creation and
its required delivery details. The staged migration
`20261203165806_atomic_marketplace_order_delivery.sql` is installed only locally.
It accepts new quote requests, preserves administrator authorization, rolls back
failed submissions and deduplicates retries by authenticated caller/request ID.
Receipt uploads and order reads use the same sandbox as order creation.

The supplier's former prescription-ledger navigation slot now opens Received
orders. Its existing hash is retained for bookmarks. Each read-only order view
shows the recorded product names and requested quantities; viewing does not
receive stock. Existing captured prescriptions remain untouched, and DataMap
prescription documents route to Smart Doc instead of the order list.

Run `node scripts/verify-marketplace-order.mjs` for rolled-back local checks;
`--install-local` installs the staged migration if absent. No production changes.


Supplier Received orders now has permission-checked fulfillment actions. Inventory
includes Incoming supplier orders using the same operational manifest, with no
prices exposed to receiving-only staff. This minimal read RPC checks tenant and
branch access independently; existing financial table policies remain unchanged.
Receipt actions submit only the order ID and notes, never client quantities.
The dispatched allocation supplies exact batches, expiry dates and quantities.

`20261203165811_connected_order_fulfillment.sql` adds the operational view and
idempotent next-status retries. The stock receipt protection in the earlier stock
migration locks the order, blocks unresolved discrepancies and returns without
adding stock again after completion. The shared UI refreshes orders and branch
inventory after successful mutations. The development inventory reads also use
the sandbox, so local receipt testing never falls back to hosted stock reads.

`node scripts/verify-order-fulfillment.mjs` creates a disposable local database,
checks the entire supplier-to-pharmacy workflow, receiving-only staff, branch
isolation, protected quantities, discrepancy holds, concurrent confirmation,
actual inventory and completion notifications, then removes the test database.


Delivery receipt now requires the source's delivered status, a per-product condition
review and a separate final confirmation. Problem products are reported by original
order-item ID and condition; the receiver cannot edit manifest quantities. The
Resolution Center records proposals, buyer agreement, escalation, administrator
findings and comments. Source verification alone never releases the hold. Even an
administrator release requires a separate authorized final product receipt.

Business messages use authenticated RPCs with server-owned sender identity and
request IDs. Business-wide procurement permissions are enforced for the shared
business conversation; branch-specific delivery resolution remains in its scoped
case. Workspace heartbeats, not open chat windows, determine availability, with
per-tab cleanup and expiry. Message polling supplements realtime delivery.

Run `node scripts/verify-delivery-resolution.mjs` for the current end-to-end local
SQL checks, including immutable review, bilateral resolution, escalation, concurrent
receipt, message RLS/idempotency and independent multi-tab presence. All fixtures
live in a disposable loopback database and are removed at completion.
