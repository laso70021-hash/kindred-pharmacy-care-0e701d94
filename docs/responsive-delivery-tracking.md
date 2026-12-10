# Responsive delivery tracking

The public `/track/$id` page uses the existing `delivery_jobs` identifier. Desktop
has a horizontal seven-stage summary and a map/activity grid; phones below 768px
use a map and a rounded status sheet with a vertical timeline. No shipment/order
copies, sample data, stock changes or payment writes are part of tracking.

## Data and authorization

CloudHike development migrations 0092–0095 extend the existing shipment and event
records. The public tracking RPC still excludes names, phone numbers, signatures,
notes, messages and actor identities. Its timestamps come from stored fields and
events; missing historical stages show “Time not recorded”. A correction that
reopens a delivery does not retain the old completion time as current completion.

Authenticated participants use `delivery_tracking_details` for the assigned active
rider and shipment conversation. Tenant, branch and assignment checks run in SQL
on every read/write. Reassignment and suspension withdraw contact access. A number
is callable only after the business owner explicitly attests to it, labelled
**Business owner verified**. This is not an SMS/OTP verification service.

Messages, help requests and ratings are private shipment children, written only by
`record_delivery_interaction`. Each submission has a stable request UUID. Ratings
require a delivered shipment and a receiving customer; updating a rating replaces
that customer's existing rating. These operations cannot move inventory or money.

## Operations

In Deliveries & Tracking, **Tracking details** lets a permitted operator save ETA,
vehicle and confirmed pickup/destination coordinates atomically. Only the owner
can attest to an assigned rider's telephone. Unknown coordinates stay blank.

Assigned riders open the same tracking link while signed in. Rider controls share
GPS only after their explicit click, and stop on navigation or closed delivery.
Stage updates reuse `advance_delivery_job` and its existing pickup-arrival,
subscription, branch, signature and recipient checks. The extra picked-up and local
facility display stages do not create a second financial workflow.

## Map and updates

Mapbox GL loads lazily from its official versioned CDN, using only the existing
public `VITE_MAPBOX_PUBLIC_TOKEN`. Confirmed coordinates place endpoint markers.
If a legacy shipment has addresses but no coordinates, temporary Mapbox geocoding
places address-based endpoints without modifying shipment GPS. City-level results
are labelled explicitly. The basemap renders while exact/live coordinates are absent;
no rider or travelled path is invented. Visitor help does not overlap tracking maps.
Accepted GPS pings are stored as route evidence, drawn green; the remaining road
route comes from Mapbox Directions and is dashed. No straight-line route is
invented when routing or coordinates are unavailable. Zoom and centering controls
are available, and ordinary shipment information works without maps.

The completed desktop card follows the supplied reference with two plain actions.
The phone layout uses bottom rounded actions. Sign-in/recipient authorization is
checked inside the rating/help dialog rather than disabling the reference card.

PostgreSQL NOTIFY, emitted only after commit, drives the native same-origin
`/api/deliveries/events` SSE endpoint. Events contain an invalidation signal only;
the browser re-reads the appropriate public and authenticated projections. Streams
expire and reconnect, clean up listeners, reject foreign origins, and fall back to
15-second refresh on connection failures. Regular session hydration owns auth.

## Verification

- `node --experimental-transform-types --env-file=.env.local scripts/test-cloudhike-delivery-staff.mjs`
  exercises normal supplier/pharmacy identities, returns/refunds, assigned rider
  lifecycle and feedback in a rolled-back transaction. Set `DELIVERY_TRACKING_ONLY=1`
  for the focused rider/communication checks. Test identities, sessions, orders,
  stock, messages, ratings and audit entries do not persist.
- `node --env-file=.env.local scripts/test-delivery-tracking-push.mjs` verifies the
  live local HTTP stream against committed PostgreSQL notifications without row writes.
- Vitest covers tracking views, calls/copy fallback, private contact, delivered
  controls, map route layers/cleanup, SSE and existing supplier purchasing/returns.
- Desktop 1440×900 and phone 390px were visually checked against the supplied PDFs.

Actual telephone placement and a physically travelling rider require the user's
calling application and real location permission/GPS. Existing shipments without
recorded coordinates, ETA or a verified rider contact display unavailable states.
Production migrations/deployment are separate from this local development upgrade.

Dynamic route display: Mapbox road directions use each shipment's saved endpoints (temporary address lookup where needed), with an Estimated route label when fewer than two GPS samples exist. Recorded GPS stays authoritative. Route lookups are display-only; unavailable directions never fabricate a straight-line journey. Map bounds adapt on resize, and required map attribution remains visible.
