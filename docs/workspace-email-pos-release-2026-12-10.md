# AfyaDawa workspace release — 10 December 2026

All outgoing application emails now share a branded HTML/plain-text frame. Recipient names resolve from profiles and staff invitations; contact confirmations use the submitted name. Messages without a stored name use a readable email-name fallback. Existing verification/reset URLs, report content, delivery checks and retry keys remain intact. No real test emails were sent.

POS mode hides the surrounding workspace and Exit POS restores it without remounting the current sale. Escape exits unless a modal is open. Desktop and phone browser checks verified preserved carts and visible checkout controls.

Production CloudHike database `p_512efc20c56c` was backed up with encrypted read-back verification (295 tables, 52,693 records). Migrations 0100–0105 were rehearsed with rollback, then applied in one transaction. Fingerprints of 181 existing tables (26,430 rows), including account credentials and operational data, matched before and after. Only migration metadata and new private history/ledger structures were added. No development restore, product merge or account reset occurred.

Validation: TypeScript; Vercel production build; 15 email/POS tests; 130 production rollback checks for both business types, all 46 reports, history, vendor settlements, retries and authorization boundaries. Existing signed-in layout harness also checks focused POS on desktop and phone and removes only its own development fixtures.

Email-domain limitation: the signed-in CloudHike Email > Domains screen shows custom sending domains require Pro and no domain is configured. The application templates contain AfyaDawa links; the provider-controlled sender and complaint footer cannot be removed with the current free-domain configuration. No paid upgrade was performed. Configure and verify `afyadawa.co.tz`, then set server-only `EMAIL_FROM` to its verified sender to complete that part.

Deployment uses the existing GitHub main-to-Vercel production pipeline; the public destination is https://www.afyadawa.co.tz/.
