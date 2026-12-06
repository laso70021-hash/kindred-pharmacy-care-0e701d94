-- CloudHike target only. Never apply this file to the Supabase source.
ALTER TABLE afyadawa_mirror.control ADD COLUMN IF NOT EXISTS outbox_ready boolean NOT NULL DEFAULT false;
ALTER TABLE afyadawa_mirror.control ADD COLUMN IF NOT EXISTS schema_version text;
ALTER TABLE afyadawa_mirror.control ADD COLUMN IF NOT EXISTS pending_events bigint NOT NULL DEFAULT 0;
ALTER TABLE afyadawa_mirror.control ADD COLUMN IF NOT EXISTS verified_at timestamptz;
ALTER TABLE afyadawa_mirror.tables ADD COLUMN IF NOT EXISTS primary_keys jsonb NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS afyadawa_mirror.applied_events(event_id uuid PRIMARY KEY,applied_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE IF NOT EXISTS afyadawa_mirror.row_versions(table_name text,key_hash text,event_seq bigint NOT NULL,PRIMARY KEY(table_name,key_hash));
ALTER TABLE afyadawa_mirror.applied_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_mirror.row_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_mirror.applied_events,afyadawa_mirror.row_versions FROM PUBLIC;

CREATE OR REPLACE FUNCTION afyadawa_mirror.apply_row(_table text,_keys jsonb,_row jsonb,_insert boolean,_seq bigint) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog,afyadawa_mirror AS $$
DECLARE key_object jsonb; fingerprint text; previous bigint; predicate text; qualified text;
BEGIN
  IF _table !~ '^[a-z_][a-z0-9_]{0,62}$' OR jsonb_array_length(_keys)=0 THEN RAISE EXCEPTION 'Invalid source table identity'; END IF;
  SELECT jsonb_object_agg(k.value,_row->k.value),string_agg(format('t.%I IS NOT DISTINCT FROM r.%I',k.value,k.value),' AND ')
  INTO key_object,predicate FROM jsonb_array_elements_text(_keys) k(value);
  fingerprint:=md5(key_object::text);
  SELECT event_seq INTO previous FROM afyadawa_mirror.row_versions WHERE table_name=_table AND key_hash=fingerprint FOR UPDATE;
  IF previous IS NOT NULL AND previous>=_seq THEN RETURN; END IF;
  qualified:=format('supabase_mirror.%I',_table);
  EXECUTE format('DELETE FROM %s t USING jsonb_populate_record(NULL::%s,$1) r WHERE %s',qualified,qualified,predicate) USING _row;
  IF _insert THEN EXECUTE format('INSERT INTO %s SELECT r.* FROM jsonb_populate_record(NULL::%s,$1) r',qualified,qualified) USING _row; END IF;
  INSERT INTO afyadawa_mirror.row_versions(table_name,key_hash,event_seq) VALUES(_table,fingerprint,_seq)
    ON CONFLICT(table_name,key_hash) DO UPDATE SET event_seq=excluded.event_seq;
END $$;
REVOKE ALL ON FUNCTION afyadawa_mirror.apply_row(text,jsonb,jsonb,boolean,bigint) FROM PUBLIC;

CREATE OR REPLACE FUNCTION afyadawa_mirror.apply_events(_events jsonb) RETURNS integer
LANGUAGE plpgsql SET search_path=pg_catalog,afyadawa_mirror AS $$
DECLARE e jsonb; keys jsonb; old_data jsonb; new_data jsonb; old_key jsonb; new_key jsonb; done integer:=0;
BEGIN
  FOR e IN SELECT value FROM jsonb_array_elements(_events) LOOP
    IF EXISTS(SELECT 1 FROM afyadawa_mirror.applied_events WHERE event_id=(e->>'id')::uuid) THEN CONTINUE; END IF;
    SELECT primary_keys INTO keys FROM afyadawa_mirror.tables WHERE source_schema='public' AND name=e->>'table';
    IF keys IS NULL OR jsonb_array_length(keys)=0 THEN RAISE EXCEPTION 'A full snapshot is required'; END IF;
    old_data:=(e->>'old')::jsonb; new_data:=(e->>'new')::jsonb;
    SELECT jsonb_object_agg(k.value,old_data->k.value),jsonb_object_agg(k.value,new_data->k.value)
      INTO old_key,new_key FROM jsonb_array_elements_text(keys) k(value);
    IF old_data IS NOT NULL AND (new_data IS NULL OR old_key IS DISTINCT FROM new_key) THEN
      PERFORM afyadawa_mirror.apply_row(e->>'table',keys,old_data,false,(e->>'seq')::bigint);
    END IF;
    IF new_data IS NOT NULL THEN PERFORM afyadawa_mirror.apply_row(e->>'table',keys,new_data,true,(e->>'seq')::bigint); END IF;
    INSERT INTO afyadawa_mirror.applied_events(event_id) VALUES((e->>'id')::uuid);
    done:=done+1;
  END LOOP;
  RETURN done;
END $$;
REVOKE ALL ON FUNCTION afyadawa_mirror.apply_events(jsonb) FROM PUBLIC;
