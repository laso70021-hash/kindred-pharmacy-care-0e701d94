-- Capture committed public-table changes without re-exporting the whole database every tick.
CREATE TABLE afyadawa_private.cloudhike_change_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  transaction_id bigint NOT NULL,
  table_name text NOT NULL,
  old_row text,
  new_row text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE afyadawa_private.cloudhike_change_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.cloudhike_change_queue FROM PUBLIC,anon,authenticated;

CREATE FUNCTION afyadawa_private.capture_cloudhike_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  INSERT INTO afyadawa_private.cloudhike_change_queue(transaction_id,table_name,old_row,new_row)
  VALUES(txid_current(),(SELECT relname FROM pg_class WHERE oid=pg_partition_root(TG_RELID)),
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD)::text END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW)::text END);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.capture_cloudhike_change() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.prepare_cloudhike_mirror() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE t record; changed boolean:=false;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  FOR t IN SELECT c.relname,c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND NOT EXISTS(SELECT 1 FROM pg_trigger g WHERE g.tgrelid=c.oid AND g.tgname='afyadawa_cloudhike_change') LOOP
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_truncate AFTER TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
    changed:=true;
  END LOOP;
  RETURN changed;
END $$;
REVOKE ALL ON FUNCTION public.prepare_cloudhike_mirror() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_cloudhike_mirror() TO service_role;

DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition LOOP
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
    EXECUTE format('CREATE TRIGGER afyadawa_cloudhike_truncate AFTER TRUNCATE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION afyadawa_private.capture_cloudhike_change()',t.relname);
  END LOOP;
END $$;

CREATE FUNCTION afyadawa_private.cloudhike_shape(_table regclass) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
SELECT jsonb_build_object('schema',n.nspname,'name',c.relname,
  'columns',(SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',CASE
    WHEN ty.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
    WHEN ty.typelem<>0 AND e.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
    WHEN ty.typelem<>0 THEN 'text[]' ELSE 'text' END) ORDER BY a.attnum)
    FROM pg_attribute a JOIN pg_type ty ON ty.oid=a.atttypid LEFT JOIN pg_type e ON e.oid=ty.typelem
    WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
  'keys',coalesce((SELECT jsonb_agg(a.attname ORDER BY a.attnum)
    FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
    WHERE i.indrelid=c.oid AND i.indisprimary),'[]'::jsonb))
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid=_table;
$$;
REVOKE ALL ON FUNCTION afyadawa_private.cloudhike_shape(regclass) FROM PUBLIC,anon,authenticated;

-- Retain the original exporter as the full recovery snapshot implementation.
ALTER FUNCTION public.cloudhike_mirror_snapshot() SET SCHEMA afyadawa_private;
ALTER FUNCTION afyadawa_private.cloudhike_mirror_snapshot() RENAME TO cloudhike_mirror_snapshot_core;
REVOKE ALL ON FUNCTION afyadawa_private.cloudhike_mirror_snapshot_core() FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.cloudhike_mirror_snapshot() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET statement_timeout='30s' AS $$
DECLARE payload jsonb;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND NOT EXISTS(SELECT 1 FROM pg_trigger g WHERE g.tgrelid=c.oid AND g.tgname='afyadawa_cloudhike_change'))
    THEN RAISE EXCEPTION 'Source schema changed; prepare and retry the snapshot'; END IF;
  payload:=afyadawa_private.cloudhike_mirror_snapshot_core();
  payload:=jsonb_set(payload,'{tables}',(SELECT jsonb_agg(t.value || jsonb_build_object('keys',
    afyadawa_private.cloudhike_shape(format('%I.%I',t.value->>'schema',t.value->>'name')::regclass)->'keys'))
    FROM jsonb_array_elements(payload->'tables') t));
  RETURN payload || jsonb_build_object('schemaVersion',(SELECT max(version) FROM supabase_migrations.schema_migrations),
    'outboxEventIds',coalesce((SELECT jsonb_agg(id::text) FROM afyadawa_private.cloudhike_change_queue),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.cloudhike_mirror_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cloudhike_mirror_snapshot() TO service_role;

CREATE FUNCTION public.cloudhike_mirror_changes() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET statement_timeout='30s' SET timezone='UTC' AS $$
DECLARE events jsonb; shapes jsonb; storage_tables jsonb:='[]'; t record; data_text text;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id::text,'seq',q.seq::text,'table',q.table_name,
    'old',q.old_row,'new',q.new_row) ORDER BY q.seq),'[]') INTO events
  FROM afyadawa_private.cloudhike_change_queue q WHERE q.transaction_id IN (
    SELECT transaction_id FROM afyadawa_private.cloudhike_change_queue GROUP BY transaction_id ORDER BY min(seq) LIMIT 50);
  SELECT coalesce(jsonb_agg(afyadawa_private.cloudhike_shape(format('public.%I',names.name)::regclass)),'[]') INTO shapes
  FROM (SELECT DISTINCT e->>'table' AS name FROM jsonb_array_elements(events) e) names;
  FOR t IN SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='storage' AND c.relname IN ('buckets','objects') AND c.relkind='r' LOOP
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb)::text FROM storage.%I r',t.relname) INTO data_text;
    storage_tables:=storage_tables||jsonb_build_array(afyadawa_private.cloudhike_shape(t.oid::regclass)||jsonb_build_object(
      'rows',data_text,'count',jsonb_array_length(data_text::jsonb),'checksum',md5(data_text)));
  END LOOP;
  RETURN jsonb_build_object('version',1,'capturedAt',statement_timestamp(),
    'schemaVersion',(SELECT max(version) FROM supabase_migrations.schema_migrations),
    'events',events,'tables',shapes,'storageTables',storage_tables,
    'pendingEvents',(SELECT count(*) FROM afyadawa_private.cloudhike_change_queue),
    'requiresSnapshot',EXISTS(SELECT 1 FROM jsonb_array_elements(events) e WHERE e->>'old' IS NULL AND e->>'new' IS NULL)
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(shapes) s WHERE jsonb_typeof(s)<>'object' OR jsonb_array_length(s->'keys')=0),
    'users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,'created_at',created_at,
      'updated_at',updated_at,'email_confirmed_at',email_confirmed_at)) FROM auth.users),'[]'),
    'files',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',bucket_id,'name',name,'updatedAt',updated_at,
      'size',metadata->>'size','contentType',metadata->>'mimetype')) FROM storage.objects),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.cloudhike_mirror_changes() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cloudhike_mirror_changes() TO service_role;

CREATE FUNCTION public.ack_cloudhike_mirror(_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  DELETE FROM afyadawa_private.cloudhike_change_queue WHERE id=ANY(_ids);
END $$;
REVOKE ALL ON FUNCTION public.ack_cloudhike_mirror(uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ack_cloudhike_mirror(uuid[]) TO service_role;
