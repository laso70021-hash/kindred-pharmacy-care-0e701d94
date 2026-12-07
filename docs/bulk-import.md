# Bulk product import

Open **Bulk import** in a pharmacy or supplier workspace. Select the receiving branch, then choose a file, paste a stock list, open a blank sheet or connect a Google Sheet. CSV and Excel template buttons download the 21 official fields. Other import modules remain available from the module selector.

Check the selected worksheet and column mapping before editing. Match existing products explicitly. **Update stock** keeps the existing product prices. Importing saves ready rows and leaves incomplete rows in the worksheet. A quantity with a missing batch number or expiry remains in receipt review until both details are verified. **Undo** is available for 24 hours after the first commit and runs the existing stock correction checks. History and receipt review are scoped to the selected business and branch.

## Configuration

Use the existing CloudHike development or production environment. Apply `0054_bulk_import_staging.sql` through the repository migration ledger. The import worker uses private `document-imports` storage, the native application session, the existing Covlo provider and the business AI quota.

- Set `BULK_IMPORT_SCAN_URL` and `BULK_IMPORT_SCAN_TOKEN` privately. The endpoint accepts the original file as a POST body with bearer authentication. It returns JSON with `clean: true` only after a successful scan. The included ClamAV adapter can be started with `docker compose --env-file .env.local -f ops/import-scanner/compose.yaml up -d`. Its local endpoint is `http://127.0.0.1:8089/scan`. Configure HTTPS on a reachable private service for Vercel.
- For private Google Sheets enable the Google Sheets API for the OAuth client, set `GOOGLE_SHEETS_CLIENT_ID` and `GOOGLE_SHEETS_CLIENT_SECRET`, and register `/api/imports/google/callback` on the configured application origin. Each user grants read-only Sheets access. Their encrypted refresh token is bound to their user and business.
- `JOBS_API_URL` and `JOBS_API_KEY` enable CloudHike Jobs delivery on the deployed HTTPS origin. Without these settings the authenticated upload request processes the file directly. The private production environment export includes configured scanner, Google Sheets and Jobs values.
- Covlo uses the existing server-side OpenRouter key. `OPENROUTER_MODEL` can override the platform default. Use a vision-capable model for photos and scanned PDFs.

## Verification

Run `npm test -- src/test/bulk-import.test.ts src/test/bulk-import-readers.test.ts` for mapping, learning and file reader checks. On Windows set `$env:BULK_DB_TEST='1'`, then run `node --env-file=.env.local node_modules/vitest/vitest.mjs run src/test/bulk-import-cloudhike.test.ts`. This last test requires the development database marker. Pharmacy and supplier test records are created inside transactions that roll back.
