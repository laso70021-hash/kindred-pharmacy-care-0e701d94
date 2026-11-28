# Business Hours content-area phase

The backend foundation commit `e10941a` was verified in Vercel project `postkwanza-8243/kindred-pharmacy-care-0e701d93`: production READY, GitHub main commit matched, production aliases included `www.afyadawa.co.tz`, and that domain returned HTTP 200 with Afyadawa content.

Settings → Business Hours now opens the dedicated dashboard inside the existing workspace shell. No reference-image identity, subscription badge, notification count, logo or sidebar was copied.

The content includes enabled/timezone/report-day cards, Sunday–Saturday controls, preserved closed-day times, optional breaks, explicit 24-hour actions, overnight labels, selectable copy source, four presets, confirmed reset, server preview, Save and Cancel. The reporting end minute is derived from the start boundary so owners cannot create gaps between report days. Presets affect only the weekly draft and preserve reporting settings.

Preview is calculated by the authenticated server RPC. Local display advances from the received server clock using a monotonic timer; preview refreshes at schedule boundaries and at least every minute. Invalid or failed previews are reported instead of showing stale status as current. Saving validates again, preserves a failed draft, reloads persisted state and invalidates shift, branch, business-day and workspace queries.

Browser unload/router navigation and workspace-local navigation warn about unsaved changes. Branch settings and the legacy record settings path now expose employee shift settings without a separate operating-schedule editor.

## Checks and limitations

Component tests cover selected-day copying, overnight/closed schedules, presets, confirmed reset, reporting end minute, validation, save/cancel, failed saves, permission denial, leave warnings and server preview refresh. Related Settings, domain and owner-shift tests are included. TypeScript, targeted semantic ESLint and production build are required before push.

The prior full suite produced 320 passes, 41 skips and three failures under load. All three failing files passed separately (five tests). No unrelated test behavior was changed to hide those failures.

The browser automation entry point fails before opening a session with `failed to write kernel assets: The system cannot find the path specified. (os error 3)`. Therefore real-browser visual, mobile and authenticated post-deployment interactions remain unverified. The deployed commit/READY state and HTTP smoke check do not substitute for those checks. Do not modify a live customer schedule to demonstrate the feature.

The broader report-module integration listed in `business-hours-foundation-review.md` remains a subsequent phase. Do not claim the whole Business Hours implementation is complete based on this UI phase.
