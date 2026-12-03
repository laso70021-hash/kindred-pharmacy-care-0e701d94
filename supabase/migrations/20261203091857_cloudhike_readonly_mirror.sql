-- A service-only, transaction-consistent export. This never writes business records.
CREATE FUNCTION public.cloudhike_mirror_snapshot() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
SET statement_timeout = '30s'
SET timezone = 'UTC'
AS $$
DECLARE t record; columns_json jsonb; rows_text text; tables_json jsonb := '[]';
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE='42501';
  END IF;
  FOR t IN
    SELECT n.nspname, c.relname, c.oid FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind IN ('r','p') AND NOT c.relispartition
      AND (n.nspname='public' OR n.nspname='storage' AND c.relname IN ('buckets','objects'))
    ORDER BY n.nspname,c.relname
  LOOP
    SELECT jsonb_agg(jsonb_build_object(
      'name',a.attname,
      'type',CASE
        WHEN ty.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
        WHEN ty.typelem<>0 AND element.typnamespace='pg_catalog'::regnamespace THEN format_type(a.atttypid,a.atttypmod)
        WHEN ty.typelem<>0 THEN 'text[]'
        ELSE 'text' END
    ) ORDER BY a.attnum) INTO columns_json
    FROM pg_attribute a JOIN pg_type ty ON ty.oid=a.atttypid
    LEFT JOIN pg_type element ON element.oid=ty.typelem
    WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped;
    -- Keep row JSON as text across JavaScript, preserving large integers and numeric precision.
    EXECUTE format('SELECT coalesce(jsonb_agg(to_jsonb(r)), ''[]''::jsonb)::text FROM %I.%I r',t.nspname,t.relname) INTO rows_text;
    tables_json := tables_json || jsonb_build_array(jsonb_build_object(
      'schema',t.nspname,'name',t.relname,'columns',columns_json,'rows',rows_text,
      'count',jsonb_array_length(rows_text::jsonb),'checksum',md5(rows_text)));
  END LOOP;
  RETURN jsonb_build_object(
    'version',1,'capturedAt',statement_timestamp(),'tables',tables_json,
    'users',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'email',email,
      'created_at',created_at,'updated_at',updated_at,'email_confirmed_at',email_confirmed_at)) FROM auth.users),'[]'),
    'files',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'bucket',bucket_id,'name',name,
      'updatedAt',updated_at,'size',metadata->>'size','contentType',metadata->>'mimetype')) FROM storage.objects),'[]'),
    'definitions',jsonb_build_object(
      'functions',coalesce((SELECT jsonb_agg(jsonb_build_object('name',p.oid::regprocedure::text,'definition',pg_get_functiondef(p.oid)))
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','afyadawa_private') AND p.prokind='f'),'[]'),
      'policies',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM pg_policies p WHERE schemaname IN ('public','storage')),'[]'),
      'constraints',coalesce((SELECT jsonb_agg(jsonb_build_object('table',c.conrelid::regclass::text,'name',c.conname,'definition',pg_get_constraintdef(c.oid)))
        FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public'),'[]'),
      'indexes',coalesce((SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE schemaname='public'),'[]'),
      'views',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM pg_views v WHERE schemaname='public'),'[]')));
END;
$$;
REVOKE ALL ON FUNCTION public.cloudhike_mirror_snapshot() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cloudhike_mirror_snapshot() TO service_role;

CREATE TABLE afyadawa_private.cloudhike_mirror_schedule (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  worker_url text NOT NULL CHECK(worker_url='https://www.afyadawa.co.tz/api/internal/cloudhike-mirror'),
  secret text NOT NULL CHECK(length(secret)>=40)
);
ALTER TABLE afyadawa_private.cloudhike_mirror_schedule ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.cloudhike_mirror_schedule FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.configure_cloudhike_mirror(_secret text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service role required' USING ERRCODE='42501'; END IF;
  INSERT INTO afyadawa_private.cloudhike_mirror_schedule(singleton,worker_url,secret)
  VALUES(true,'https://www.afyadawa.co.tz/api/internal/cloudhike-mirror',_secret)
  ON CONFLICT(singleton) DO UPDATE SET secret=excluded.secret;
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname='cloudhike-readonly-mirror';
  PERFORM cron.schedule('cloudhike-readonly-mirror','*/5 * * * *',
    $job$SELECT net.http_post(url:=worker_url,headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=180000) FROM afyadawa_private.cloudhike_mirror_schedule$job$);
END;
$$;
REVOKE ALL ON FUNCTION public.configure_cloudhike_mirror(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.configure_cloudhike_mirror(text) TO service_role;
