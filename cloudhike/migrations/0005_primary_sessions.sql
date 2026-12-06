-- Independent CloudHike migration. Never applied automatically on application startup.
-- Credentials are encrypted using a separate server key; opaque sessions store hashes only.
CREATE TABLE afyadawa_primary.credentials (
  user_id uuid PRIMARY KEY,
  email_lookup text NOT NULL UNIQUE CHECK (email_lookup ~ '^[a-f0-9]{64}$'),
  envelope jsonb NOT NULL,
  security_version text NOT NULL CHECK (security_version ~ '^[a-f0-9]{64}$'),
  imported_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE afyadawa_primary.google_identities (
  subject text PRIMARY KEY CHECK (length(subject) BETWEEN 1 AND 256),
  user_id uuid NOT NULL REFERENCES afyadawa_primary.credentials(user_id),
  UNIQUE(user_id, subject)
);
CREATE TABLE afyadawa_primary.sessions (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid NOT NULL REFERENCES afyadawa_primary.credentials(user_id),
  security_version text NOT NULL,
  csrf_hash text NOT NULL CHECK (csrf_hash ~ '^[a-f0-9]{64}$'),
  method text NOT NULL CHECK (method IN ('password','google')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '12 hours')
);
CREATE INDEX ON afyadawa_primary.sessions(user_id) WHERE revoked_at IS NULL;
CREATE TABLE afyadawa_primary.login_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0)
);
CREATE TABLE afyadawa_primary.oauth_requests (
  state_hash text PRIMARY KEY CHECK (state_hash ~ '^[a-f0-9]{64}$'),
  binding_hash text NOT NULL,
  nonce text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE TABLE afyadawa_primary.auth_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid,
  action text NOT NULL,
  result text NOT NULL CHECK (result IN ('allowed','denied')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE afyadawa_primary.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.google_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.login_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.oauth_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_primary.auth_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA afyadawa_primary FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA afyadawa_primary FROM PUBLIC;
