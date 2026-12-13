# Enterprise Elite account checkout

Account checkout includes Enterprise Elite and retains the current plan while plan options load. The subscription payment form is shared by account, manager and owner billing screens. Publicly priced plans retain their existing monthly and multi-year prices.

Enterprise quotes read only the selected business's Admin agreement. The agreed amount, billing period, service end date and revision are copied into a server-owned payment snapshot. Missing, expired or zero-price agreements explain why no payment is due or which agreement detail Admin must supply; they do not offer a zero-value payment or fall back to Essential. Customers cannot choose a different Enterprise term to multiply or reduce their agreed price.

Proof submission still creates a pending receipt. Only Admin confirmation activates access. Confirmation checks the agreement revision, price, billing period and service date; an outdated proof must be rejected and resubmitted against the current agreement. A specified service end date is honoured without shortening any existing subscription. Without a fixed service date, monthly/annual agreements use the existing renewal calculation. Repeated confirmation remains a no-op. Existing receipts have no snapshot and retain their original review behaviour.

Migration 0142 adds one nullable receipt column and replaces the quote/submission wrappers and Enterprise review branch. It does not update existing receipts, accounts, passwords, subscriptions, inventory or transactions. Native contracts were regenerated with `npm run types:cloudhike`.

Validation: 10 checkout/account UI checks; 34 native adapter checks in a rollback-only development transaction; TypeScript; full UI review (findings outside the changed controls retain the existing branded markup and contained table scrolling). Native checks cover tenant and role boundaries, server pricing, duplicate pending proof rejection, direct client snapshot modification prevention, custom dates, monthly terms, changed-agreement rejection, zero/expired agreements and standard plan compatibility.

Production release uses an encrypted, read-back verified backup and compares every original row field before/after migration (excluding only the newly added nullable column). Rehearsal preserved 194 tables / 127,758 rows and rolled back. No payment, email, business conversion or stock import is submitted during live UI verification.
