# Navigation and Cross-Dashboard Workflow Map

## Exactly 12 role-based overview dashboards

Platform Super Admin + Pharmacy Owner + Pharmacy Manager + Pharmacist + Dispenser + Cashier + Inventory Manager + Accountant + Supplier + Delivery Rider + Customer + Pharmacy Superintendent / Clinical Supervisor. This package documents the 11 **non-admin** roles; the approved 16 individual Admin destination screens remain separate visual references.

## Identity and access path

Visitor registers Pharmacy Owner or Supplier → platform verification queue → approved account → verified entitlement/subscription → tenant membership → branch creation / staff invitation → accepted invitation → role-specific dashboard. One person may have multiple memberships but never self-assigns platform admin. All route and mutation permissions are verified server-side.

## Shared operational links

| Source action | Persistent object | Downstream authorized experiences | Invariant |
|---|---|---|---|
| Owner creates branch | `branches` | Owner, assigned manager, staff selectors, platform aggregate | Subscription limits and tenant scope enforced |
| Owner invites cashier | `memberships` / invitation | Cashier login, manager roster, owner staff list | One canonical auth identity |
| Inventory manager receives stock | `goods_receipts`, `stock_movements`, `inventory_batches` | Manager/owner stock, cashier availability, supplier order reconciliation | Stock only increases on confirmed receipt |
| Cashier completes sale | `sales`, `sale_items`, `payments`, `stock_movements` | Owner/manager/accountant reporting, inventory | Idempotent transaction; pharmacist gate for regulated product |
| Pharmacist verifies prescription | `pharmacist_verifications` | Dispenser queue; permitted checkout | Professional approval must be present |
| Dispenser completes approved task | `dispensing_records` + stock ledger | Pharmacist audits, inventory, permitted patient history | Exact batch/quantity and eligibility |
| Pharmacy approves PO | `purchase_orders` | Supplier order inbox, manager/owner procurement | PO is not receipt |
| Supplier dispatches PO | `dispatches` / events | Receiving branch, supplier reporting | Partial shipments supported |
| Rider logs delivery event | `delivery_events`, location with consent | Customer tracking, manager/owner order status | No fabricated ETA/GPS |
| Accountant records expense | `expenses`, ledgers as applicable | Owner/manager reports | Expense and cash payout distinct |
| Platform admin changes plan | `plans`, `subscriptions`, `entitlements` | Authorized business features | Trusted billing verification |

## End-to-end acceptance tests

**Sale:** Owner onboarding → branch → invitation → cashier active shift → eligible medicine stock → successful payment → one sale ID/stock movement → correct owner/manager/accountant KPI → reconciled shift.

**Prescription:** Uploaded document → professional review → verified authorized medicines → dispenser selects eligible batch → dispensing audit record → notifications; no direct AI approval.

**Supplier:** Low stock → request → approved PO → supplier notification → quote/acceptance → dispatch → verified goods receipt → stock ledger and payable record.

**Delivery:** Assigned order → rider accepts → pickup scan → allowed location updates → arrival → proof of delivery → customer and pharmacy timelines consistent.

**Subscription:** Expire staging plan → protected operation denied server-side → renewal/historical permitted access maintained.

**Authorization:** Company A's user cannot access Company B's records; cashier cannot approve a prescription; dispenser cannot self-authorize clinical release; supplier cannot view patient history.

## Routing guideline

Reuse working routes if available. Suggested grouping: `/owner/*`, `/manager/*`, `/pharmacist/*`, `/dispenser/*`, `/cashier/*`, `/inventory-manager/*`, `/accountant/*`, `/supplier/*`, `/rider/*`, `/customer/*`, `/superintendent/*`. Navigation actions should retain chosen tenant/branch and filters when returning to a screen. Never use a frontend role picker to elevate rights.

## Data and tests are not UI illustrations

Approved screenshot values are illustrative visual content. Production screens must show actual authorized CloudHike queries or honest zero/empty states; staging fixtures must be clearly segregated and tested in the real schema.
