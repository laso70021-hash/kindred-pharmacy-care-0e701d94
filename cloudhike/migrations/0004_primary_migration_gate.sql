-- CloudHike Free only. Staged locally; never promotes or deletes a replica.
-- The server owns this private metadata. Native Auth never assigns app roles.
CREATE SCHEMA afyadawa_primary;
REVOKE ALL ON SCHEMA afyadawa_primary FROM PUBLIC;

CREATE TABLE afyadawa_primary.migration_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  mode text NOT NULL DEFAULT 'preparing' CHECK (mode IN ('preparing','validated','active')),
  source_project text NOT NULL CHECK (source_project ~ '^[a-z0-9]{20}$'),
  source_manifest_sha256 text CHECK (source_manifest_sha256 ~ '^[a-f0-9]{64}$'),
  source_fenced_at timestamptz,
  source_snapshot_at timestamptz,
  expected_accounts integer NOT NULL DEFAULT 0 CHECK (expected_accounts >= 0),
  copied_accounts integer NOT NULL DEFAULT 0 CHECK (copied_accounts >= 0),
  destination_restore_verified boolean NOT NULL DEFAULT false,
  authorization_tests_passed boolean NOT NULL DEFAULT false,
  stock_reconciled boolean NOT NULL DEFAULT false,
  files_verified boolean NOT NULL DEFAULT false,
  legacy_cleanup_verified boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (mode <> 'active' OR (
    source_manifest_sha256 IS NOT NULL AND source_fenced_at IS NOT NULL
    AND source_snapshot_at IS NOT NULL AND source_snapshot_at >= source_fenced_at
    AND expected_accounts > 0 AND expected_accounts = copied_accounts
    AND destination_restore_verified AND authorization_tests_passed
    AND stock_reconciled AND files_verified AND legacy_cleanup_verified
  ))
);

CREATE TABLE afyadawa_primary.identity_links (
  app_user_id uuid PRIMARY KEY,
  native_user_id text NOT NULL UNIQUE CHECK (length(native_user_id) BETWEEN 1 AND 256),
  source_security_version text NOT NULL CHECK (source_security_version ~ '^[a-f0-9]{64}$'),
  snapshot_captured_at timestamptz NOT NULL,
  mapping_verified boolean NOT NULL DEFAULT false,
  source_eligible boolean NOT NULL DEFAULT false,
  requires_mfa boolean NOT NULL DEFAULT false,
  enabled boolean NOT NULL DEFAULT false,
  linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  -- MFA accounts remain blocked until a separately verified native MFA path exists.
  CHECK (NOT enabled OR (mapping_verified AND source_eligible AND NOT requires_mfa))
);

ALTER TABLE afyadawa_primary.migration_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.identity_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA afyadawa_primary FROM PUBLIC;
