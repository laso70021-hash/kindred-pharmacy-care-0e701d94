# Core Covlo access

Basic Covlo is available to current business owners and active members within their assigned business/branch scope. It does not require an owner-configurable `ai.use` grant or the plan's specialized AI-insights flag. This was applied directly under the user's authorization to configure the backend without Lovable.

`admit_covlo_request` remains service-role-only. It verifies the actual actor, current subscription, active employment/membership, branch assignment and thread ownership/scope, and preserves quota reservations and audit history. Revoked, expired, cross-tenant and cross-branch actors remain denied. It grants no access to business records: the authenticated RLS client and each module's existing permissions still determine the facts and operations available.

Specialized imports, prescription extraction, reports and forecasting retain their separate permission and plan gates. Document analysis admission is explicitly tagged `import_ai` or `prescription`; voice and ordinary chat use the core `covlo` feature. Unknown roles receive general education rather than manager prompts.

See `covlo-document-and-voice-contracts.md` for the API contracts and verification scripts.
