CREATE TABLE afyadawa_primary.email_tokens(
 token_hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('verify','reset','invite')),expires_at timestamptz NOT NULL,
 consumed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_tokens_user ON afyadawa_primary.email_tokens(user_id);
ALTER TABLE afyadawa_primary.email_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_primary.email_tokens FROM PUBLIC;
