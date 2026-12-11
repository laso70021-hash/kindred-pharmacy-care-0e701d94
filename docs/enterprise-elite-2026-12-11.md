# Enterprise Elite — development implementation

The Admin dashboard now contains **Enterprise Elite**. Select an individual pharmacy, supplier or other business, enable its services, configure capacity and pricing, then save. Existing plans remain the fallback. Configuration is disabled by default and is stored separately from operational business data.

## Admin controls

- Additive services: custom template imports, manual product/stock pricing, existing OCR import matching, supplier demand forecasting, AI email reports and delivery management. Supplier market forecasting cannot be assigned to retail/pharmacy architecture.
- Optional branch/staff capacity and Covlo monthly token overrides. Empty limits inherit the existing plan; zero AI tokens blocks new admissions. Existing role/branch permissions and subscription expiry still apply.
- Agreed service price, billing period, optional service end date and internal notes. This records an agreement; it does not collect payment, modify subscription history or extend subscription dates.
- Default retail/wholesale markup and permission to override prices. Stock Code can be an existing SKU or a legacy reference.
- Admin-only configuration writes, optimistic revisions, idempotent request keys and before/after audit records. Business readers cannot access internal notes.

## Business workflows

Bulk Import now has an Import template selector. Assigned businesses default to the exact five-column product or stock template. Uploading a recognized template from the generic importer as an administrator/assigned business switches to its exact profile and carries the file across. Source editing, downloads and validated preview use the uploaded template's exact column names/order, without generic SKU/UOM/price fields being added. Unassigned businesses can review a selected template locally; the server-controlled custom service is still required to validate/save it. Standard import modules remain available separately.

Only an assigned active service reveals the Enterprise Elite inventory workspace. The supplier/pharmacy operational architecture remains unchanged. Other Business uses retail inventory/POS and hides clinical navigation.

The supplied product template is preserved: **Product Name, Barcode, Category, Min Stock, Type**. It creates/updates catalogue identity without adding stock. Type currently accepts Stockable; categories must already exist in the business. New catalogue records use the existing schema's initial zero price and must be priced when receiving stock. Existing prices, supplier and barcode associations are retained when omitted from the template.

The stock template is preserved: **Code, Product Name, Buy Price, Sell Price, Quantity**. Optional Wholesale Price, Batch No and Expiry Date columns can also be reviewed/edited. Batch and expiry may be supplied as shared defaults when valid for all relevant rows. Purchase cost and quantity are required; blanks are not zero. An omitted selling/wholesale price is calculated from the Admin's explicitly configured markup.

Imports load XLSX/CSV locally, preserve blank values, offer editable source rows and display a resolved preview. The user confirms before a transactional save. A failure rolls back the entire import. Identical imports and duplicate product/batch rows are rejected. Request retries return the original result instead of adding stock again.

Legacy references are mapped within one business, using exact eligible product identities. Explicit SKUs resolve ambiguous same-name products. Products belonging exclusively to another branch are rejected; an explicit stock transfer remains the way to move existing stock. No automatic product merge or deletion is performed.

Manual selection carries the selected product's stable ID, including legacy products with blank SKUs. A missing SKU is assigned only when an authorized receipt is saved for that specific product. Existing sales retain the same product ID. Strength/unit and an existing SKU or short ID distinguish same-name dropdown choices.

The manual form uses a contained modal with a scrolling body and visible actions. Retail/wholesale percentages calculate from cost and price, and editing an allowed percentage recalculates the price. Internal calculation precision is retained; displayed percentages are shortened for readability. Total cost and branch availability are read-only.

## Registration

Account choices: Pharmacy Owner, Wholesale Supplier, Other Business. Business categories: Cosmetics, Medicine, Other. Account type/category are stored in business settings; the established two operational architectures, approval functions and global roles are preserved. Registrants cannot assign their own Enterprise entitlements.

## Backend and verification

Native migrations 0106–0118 were applied only to the required CloudHike project's marked development database. Original migration bytes/ledger are preserved. Database contracts were regenerated with `npm run types:cloudhike`.

Validation covers administrator/member/foreign tenant access, branches, effective plan limits, AI quota, retries, whole-import validation, existing product associations, registration and the ordinary branch-import regression suite. Browser checks use temporary development users and configuration, stub outgoing signup email, and clean up their own fixtures. They do not submit a real sale or payment.

Verified: 58 Enterprise SQL assertions, 18 ordinary branch/import assertions, 18 UI/logic tests, TypeScript, Vercel build, and real desktop/phone browser checks including both supplied XLSX files and all 3,317 stock rows. Outgoing email and model calls were not used for these checks.

This implementation has not been pushed to the production deployment pipeline. Production requires a fresh encrypted backup, ordered migrations applied atomically in one release transaction, preservation checks and a separate live release. Never restore the development database over production.

## Branchless business import setup

The reported Paman Supplier development business has no branch rows and no assigned Enterprise configuration. Exact template upload/review now remains available without a branch; validation and saving still require an active authorized branch and assigned custom-import service. An inline Add branch action reuses EntryForm and EntryService's existing tenant/role/plan transaction, defaults only the first branch to Main, and refreshes the workspace branch selection. Restricted staff receive assignment guidance. Creating a branch preserves the uploaded rows, while changing branches clears any validation/confirmation and ignores late validation responses for the previous branch.

The floating Register pharmacy shortcut was removed from the workspace route; business registration remains in Admin. No existing branches, products, stock, sales or business configuration were rewritten by this correction.

Validation: 31 import/Enterprise tests passed, including branchless file review, branch creation through the existing service, restricted staff guidance, and ignoring an old branch's validation response. A real local-browser check on Paman Supplier loaded the supplied Products XLSX and opened the authorized branch form without saving any records; temporary test users were cleaned up. The production-target build passed locally.
