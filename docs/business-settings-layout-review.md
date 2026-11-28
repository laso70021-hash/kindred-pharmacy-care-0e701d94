# Settings and Opening Hours layout increment

The Settings tab now uses a responsive card dashboard with Business Profile, My Businesses, Opening Hours, Branches & Locations, Staff & Roles and Working Hours & Shifts. Navigation reuses existing business, staff and branch modules and only shows available destinations. My Businesses lists actual owned workspaces rather than staff assignments. Profile editing uses existing fields and EntryService.

Opening Hours has a dedicated owner-only view with Sunday-to-Saturday rows, accessible Open/Closed switches, opening/closing inputs, explicit 24-hour flags, Monday-copy and 24/7 actions. Working durations, reminder thresholds and email delivery history have a separate view. The existing combined settings component remains available from Branches. Both views save the full existing rules object so changing an opening schedule preserves owner-assigned employee durations and reporting rules.

No schema, storage, subscription plan or RLS changes were needed. Opening Hours remains a core business feature without a paid-feature wrapper. Actual-owner checks remain on the server; platform preview does not become ownership. Existing read-only account rules still apply.

Validation: 11 focused tests passed for settings navigation, real-owned-business filtering, profile data, platform-view restrictions, weekly controls, owner access and preserving employee durations when saving hours. Production build and targeted semantic ESLint passed. Browser automation and Vercel deployment remain unverified because their previously reported runtime/tools blockers persist.

This is the first layout increment from the screenshot comparison. New public profiles/QR sharing, website/social/location fields, customer payment accounts, shelf management and catalogue suggestions/Featured remain separate work. Existing features were reused rather than represented by placeholder controls.
