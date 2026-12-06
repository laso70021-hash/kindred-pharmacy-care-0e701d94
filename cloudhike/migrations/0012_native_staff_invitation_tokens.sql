-- Email verification links for the existing employee invitation records.
-- No second employee directory, business database or plaintext password store.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS afyadawa_primary.staff_invitation_tokens (
 token_hash text PRIMARY KEY CHECK(token_hash ~ '^[a-f0-9]{64}$'),
 invite_id uuid NOT NULL REFERENCES public.pharmacy_invites(id) ON DELETE CASCADE,
 issued_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT statement_timestamp()+interval '48 hours',
 consumed_at timestamptz,
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '48 hours')
);
ALTER TABLE afyadawa_primary.staff_invitation_tokens ALTER COLUMN created_at SET DEFAULT statement_timestamp(),ALTER COLUMN expires_at SET DEFAULT statement_timestamp()+interval '48 hours';
CREATE INDEX IF NOT EXISTS staff_invitation_tokens_invite ON afyadawa_primary.staff_invitation_tokens(invite_id);
ALTER TABLE afyadawa_primary.staff_invitation_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_primary.staff_invitation_tokens FROM PUBLIC;
