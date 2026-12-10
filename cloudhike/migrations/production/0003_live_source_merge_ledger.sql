-- Forward contract for the production reconciliation evidence already recorded
-- by the reviewed cutover transactions. No business or credential rows change.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='production') THEN
  RAISE EXCEPTION 'Verified production target required';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS afyadawa_primary.production_extension_lineage(
 bundle text NOT NULL,source_name text NOT NULL,source_sha256 text NOT NULL,
 execution_sha256 text NOT NULL,adapted boolean NOT NULL,PRIMARY KEY(bundle,source_name)
);
CREATE TABLE IF NOT EXISTS afyadawa_primary.live_source_merges(
 id text PRIMARY KEY,evidence jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON afyadawa_primary.production_extension_lineage FROM PUBLIC;
REVOKE ALL ON afyadawa_primary.live_source_merges FROM PUBLIC;
