# Recorded admin dashboard measurements

Platform revenue is the sum of confirmed subscription payment amounts, recognized on `reviewed_at` and filtered by the existing dashboard calendar-date range. Pending/rejected submissions, tenant POS sales, assumed commissions and assumed per-business fees are excluded. The revenue trend uses those same payment records, including days with no tenant sales. The card identifies its source as confirmed subscription payments.

Covlo Requests counts only `completed` rows from `covlo_usage_audits` within the selected dates. It does not claim to measure every AI feature or every failed/denied attempt. Both payment and usage reads paginate through all records with stable ordering rather than accepting the API's first page as a complete total. Incomplete confirmed-payment metadata or query errors produce an unavailable state rather than fabricated zero income.

Safety and restock figures are exact database counts of current pending recommendations. They are explicitly current-state counts, independent of the reporting-date selection. OCR usage is not reliably instrumented, so its card says “Not tracked”; no stock-batch count is used as an OCR-document metric.

Plan populations contain actual business counts only. Trials are classified using effective subscription status; unfamiliar plan names are retained and zero-member plans do not get artificial slices. The seeded assistant conversation and unverified provider-ready badge are removed.

No database schema, policies, payment records or customer configuration changed. Existing authenticated browser RLS remains in force. Aggregate read-only verification on 29 November 2026 found two confirmed payments totaling TZS 1,980,000, eight completed Covlo records, zero pending safety recommendations and three pending inventory recommendations. These are live records and can change.

Tests cover reporting dates, payment-only chart days, genuine empty datasets, actual plan populations, completed request counts, pagination beyond 1,000 rows and explicit failures for missing data/read errors. Browser visual verification remains limited by the computer-use initialization error documented in the Business Hours review.
