ALTER TABLE afyadawa_primary.workspace_state ADD COLUMN runtime_environment text NOT NULL DEFAULT 'local' CHECK(runtime_environment IN ('local','development','production'));
CREATE TABLE afyadawa_primary.file_links (
 bucket text NOT NULL,path text NOT NULL,object_key text NOT NULL UNIQUE,
 owner_id uuid,sha256 text NOT NULL,size bigint NOT NULL CHECK(size>=0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(bucket,path)
);
ALTER TABLE afyadawa_primary.file_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_primary.file_links FROM PUBLIC;
