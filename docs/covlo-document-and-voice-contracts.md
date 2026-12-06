# Covlo document review and conversational voice

Covlo keeps the project's existing reasoning model, `openai/gpt-5.6-terra`, on OpenRouter. The server accepts the existing `OPENROUTER_API` or `OPENROUTER_API_KEY`. No OpenAI credential is needed or exposed to a browser.

## Voice

This is hands-free, turn-based conversation, not OpenAI Realtime WebRTC. Microphone activity detection ends a turn after silence. Starting to speak interrupts playback; generation checks discard stale audio. New questions share the same private conversation and its last twelve user/assistant messages. Stopping, changing language/conversation/branch, leaving the page or losing connectivity releases the microphone and playback resources.

Authenticated POST server functions in `src/lib/covlo-voice.functions.ts`:

- `prepareCovloVoice({pharmacyId, branchId, threadId|null})` returns `{threadId, role}` after checking actual membership, branch and subscription access. Roles never come from request data.
- `transcribeCovloVoice({pharmacyId, branchId, threadId, language: en|sw, audio})` accepts base64 mono PCM WAV, 16 kHz/16-bit, 0.1–30 seconds. The server validates the actual WAV header and body. Returns `{text}` from OpenRouter's dedicated Whisper endpoint.
- `speakCovloVoice({pharmacyId, branchId, threadId, language})` reads the caller's latest saved assistant reply, excluding its data-coverage footer, and returns `{audio, mimeType, messageId}`. It accepts no arbitrary client reply or provider model. Speech uses OpenRouter's dedicated Eleven v3 endpoint.

Both speech operations reserve plan allowance before provider calls. Since dedicated speech responses do not necessarily supply token counts, successful speech usage is explicitly labelled `reserved_audio_estimate`. Its conservative allowance debit is not a provider token/cost measurement. Uncertain provider outcomes remain reserved for review, without automatic replay.

Clinical personas are derived from existing owner-managed access profiles. Persona names never grant database privileges. Patient/customer personas receive general education only; this change does not add patient identity verification or access to a patient's clinical records.

## Documents

The contained review modal supports PDF, PNG/JPEG/WebP, DOC/DOCX, XLS/XLSX/XLSM/XLSB, XLTX/XLTM, ODS, CSV, TSV and UTF-8 text. It does not execute workbook formulas or macros. Limits are explicit: 12 MB, 50 PDF pages/worksheets, 200 bounded sections and 5,000 product proposals. Files exceeding limits are rejected, never silently truncated. Missing cached formula results are flagged. PDF pages containing images are rendered for visual analysis so digital headers cannot hide scanned tables.

Authenticated POST functions in `src/lib/covlo-document.functions.ts`:

- `startCovloDocument({pharmacyId, branchId, kind, name, fingerprint, chunks, sources})` creates a private review and returns its state. `kind` is `inventory` or `prescription`; `fingerprint` is the original file's SHA-256.
- `analyzeCovloDocumentSection({reviewId, expected, index, context, sources})` analyzes one bounded section with the fixed reasoning model. Every input reference must appear in a proposal or an explicit ignored-row explanation. Same section/hash replay returns the saved result; changed content or a stale revision is rejected.
- `commitCovloDocument({reviewId, expected, rows, prescriptions, excluded, receiveStock, createCategories, confirmed:true})` rechecks current permissions and calls the transactional database API. Every proposed row must be included or explicitly excluded.
- `readCovloLegacyDoc({pharmacyId, branchId, kind, base64})` performs authenticated, bounded legacy Word extraction on the server.

Product proposals preserve source names/references and flag inferred fields. Missing cost, selling price, batch and expiry values remain unknown. Generated SKUs are marked for review. Users can choose an explicit markup to fill missing selling prices. Package labels do not authorize multiplying quantities. Exact-name/SKU matches are proposals requiring review; existing product names and prices are never overwritten by this workflow.

Catalogue-only approval creates zero stock. Receiving stock requires verified quantities, batch and expiry details plus `inventory.receive`; existing products receive batches through the established import path. Category creation requires explicit approval and existing category permissions. New products and receipts share one transaction: any row failure rolls back the whole approval. A committed tenant/branch/kind/file fingerprint prevents repeat-file insertion, including after deleting its chat.

Prescription approval requires a patient identity, selected active tenant products, positive quantities and resolved transcription uncertainty. It creates `prescriptions.status = pending`, with server-owned tenant, branch and author. It never creates a sale, dispenses medicine or authorizes a clinical decision. Pharmacy capture uses existing prescription permissions. Supplier capture and its separate document ledger are restricted to the owner/platform administrator, with existing document manage/view permissions and branch checks. Suppliers receive no dispensing rights. The same pending prescription table is used for tenant-scoped records.

## SQL APIs and access

`covlo_document_reviews` has caller-owned, tenant/branch-scoped SELECT RLS and no authenticated direct writes. Draft proposals expire for further analysis/approval after seven days. Committed receipts/fingerprints remain for idempotency and audit. Deleting a private chat clears its review thread reference without deleting business records or source fingerprints.

Authenticated SQL RPCs (all have fixed search paths and server authorization):

- `create_covlo_document_review(_pharmacy uuid, _branch uuid, _kind text, _name text, _fingerprint text, _chunks int, _sources int, _thread uuid) → jsonb`
- `save_covlo_document_chunk(_review uuid, _index int, _hash text, _analysis jsonb, _expected int) → jsonb`
- `commit_covlo_document_review(_review uuid, _expected int, _rows jsonb, _prescriptions jsonb, _excluded int, _receive_stock bool, _create_categories bool, _confirmed bool) → jsonb`
- `list_supplier_prescription_ledger(_pharmacy uuid, _branch uuid|null, _from int, _to int) → setof prescriptions` (owner/platform administrator only)
- `delete_shift_schedule_entry(_schedule uuid, _occurrence uuid|null, _expected_revision int, _reason text) → jsonb`

Schedule removal requires `shifts.manage`, a current revision and a reason. A date or series is retained as cancelled/deleted history and hidden from the calendar; reminder cancellation reuses the existing cancellation transaction. Attendance, cash reconciliation, worked hours and linked sales are untouched. Deleting an already removed entry is idempotent.

`finalize_covlo_audio_request` is service-role-only. No browser can finalize usage, grant a role or bypass a business permission.

## Verification

Run unit tests with Vitest, type checking with TypeScript and a production build. `scripts/verify-covlo-document-security.sql` and `scripts/verify-schedule-removal.sql` use synthetic records in transactions and roll back every write. The additional `scripts/verify-supplier-prescription-capture.sql` checks supplier capture/read and dispensing denial, using only a rolled-back owner fixture when the existing supplier registration has no linked account. They exercise current authenticated owner/staff permissions, confirmation, revisions, replay, duplicate files, pending prescriptions and unchanged attendance.

`scripts/verify-covlo-pdf.mts` is an opt-in provider check taking an explicit PDF path. It sends only that supplied document to OpenRouter and writes no business records. For the supplied `arsh.pdf`, the configured model returned all 15 products and the TZS 192,000 purchase total while leaving all 15 selling prices, batches and expiry dates missing. A synthetic Kiswahili TTS → STT provider check also passed. Physical microphone behavior and authenticated browser flows require an active signed-in browser session for final visual acceptance.
