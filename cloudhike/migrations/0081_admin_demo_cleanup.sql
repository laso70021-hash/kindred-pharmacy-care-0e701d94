-- Explicit demo classification; names and user-editable settings never authorize a purge.
CREATE TABLE afyadawa_private.demo_workspaces(
 pharmacy_id uuid PRIMARY KEY REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 marked_by uuid NOT NULL REFERENCES auth.users(id),marked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE afyadawa_private.demo_cleanup_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid NOT NULL REFERENCES auth.users(id),
 request_id uuid NOT NULL UNIQUE,targets jsonb NOT NULL,preview_hash text NOT NULL,summary jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz
);
CREATE TABLE afyadawa_private.demo_cleanup_files(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES afyadawa_private.demo_cleanup_jobs(id),
 bucket text NOT NULL,path text NOT NULL,object_key text,completed_at timestamptz,UNIQUE(job_id,bucket,path)
);
ALTER TABLE afyadawa_private.demo_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.demo_cleanup_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.demo_cleanup_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.demo_workspaces,afyadawa_private.demo_cleanup_jobs,afyadawa_private.demo_cleanup_files FROM PUBLIC;

CREATE FUNCTION public.admin_demo_mark(_pharmacy uuid,_demo boolean,_confirmation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies;BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-demo-cleanup',0));
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF p.id IS NULL OR _demo IS NULL OR _confirmation IS DISTINCT FROM p.name THEN RAISE EXCEPTION 'Type the exact business name to change its demo classification'; END IF;
 IF _demo THEN INSERT INTO afyadawa_private.demo_workspaces(pharmacy_id,marked_by) VALUES(p.id,auth.uid()) ON CONFLICT(pharmacy_id) DO NOTHING;
 ELSE DELETE FROM afyadawa_private.demo_workspaces WHERE pharmacy_id=p.id; END IF;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),CASE WHEN _demo THEN 'demo_marked' ELSE 'demo_unmarked' END,'pharmacies',p.id::text,jsonb_build_object('name',p.name));
END $$;

CREATE FUNCTION public.admin_demo_registry() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('businesses',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,'status',p.status,'is_demo',d.pharmacy_id IS NOT NULL) ORDER BY p.name,p.id),'[]') FROM pharmacies p LEFT JOIN afyadawa_private.demo_workspaces d ON d.pharmacy_id=p.id),
 'jobs',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',j.id,'targets',j.targets,'created_at',j.created_at,'pending_files',(SELECT count(*) FROM afyadawa_private.demo_cleanup_files f WHERE f.job_id=j.id AND f.completed_at IS NULL)) ORDER BY j.created_at DESC),'[]') FROM afyadawa_private.demo_cleanup_jobs j WHERE j.completed_at IS NULL));
END $$;

-- The temporary plan is rebuilt from the real FK graph, including composite keys.
-- A row linked to a different business blocks deletion, rather than being silently removed.
CREATE FUNCTION afyadawa_private.demo_cleanup_plan(_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r record;f record;joins text;outside_condition text;added bigint;progress bigint;pass int;targets jsonb;counts jsonb;files jsonb;fingerprint text;blocked jsonb:='[]';n bigint;
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(_ids),0) NOT BETWEEN 1 AND 100 OR (SELECT count(DISTINCT x) FROM unnest(_ids) x)<>cardinality(_ids) OR EXISTS(SELECT 1 FROM unnest(_ids) x LEFT JOIN pharmacies p ON p.id=x LEFT JOIN afyadawa_private.demo_workspaces d ON d.pharmacy_id=p.id WHERE p.id IS NULL OR d.pharmacy_id IS NULL) THEN RAISE EXCEPTION 'Select explicitly marked demo businesses (at most 100)'; END IF;
 DROP TABLE IF EXISTS pg_temp.afyadawa_demo_tables,pg_temp.afyadawa_demo_rows,pg_temp.afyadawa_demo_files;
 CREATE TEMP TABLE afyadawa_demo_tables(relid oid PRIMARY KEY) ON COMMIT DROP;
 CREATE TEMP TABLE afyadawa_demo_rows(relid oid,tid tid,version text,PRIMARY KEY(relid,tid)) ON COMMIT DROP;
 CREATE TEMP TABLE afyadawa_demo_files(bucket text,path text,object_key text,PRIMARY KEY(bucket,path)) ON COMMIT DROP;
 INSERT INTO pg_temp.afyadawa_demo_tables
 WITH RECURSIVE related(relid) AS (
  SELECT 'public.pharmacies'::regclass::oid UNION
  SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','afyadawa_private') AND c.relkind='r' AND (EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='pharmacy_id' AND a.atttypid='uuid'::regtype AND NOT a.attisdropped) OR c.oid='afyadawa_private.supplier_order_keys'::regclass)
 ), graph(relid) AS (
  SELECT relid FROM related UNION SELECT k.conrelid FROM graph g JOIN pg_constraint k ON k.confrelid=g.relid AND k.contype='f' JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','afyadawa_private') AND c.relkind IN ('r','p')
 ) SELECT relid FROM graph;
 IF EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_tables t JOIN pg_class c ON c.oid=t.relid WHERE c.relkind<>'r') THEN RAISE EXCEPTION 'Partitioned demo records require a reviewed cleanup plan'; END IF;
 INSERT INTO pg_temp.afyadawa_demo_rows SELECT tableoid,ctid,xmin::text FROM pharmacies WHERE id=ANY(_ids);
 FOR r IN SELECT t.relid FROM pg_temp.afyadawa_demo_tables t JOIN pg_attribute a ON a.attrelid=t.relid AND a.attname='pharmacy_id' AND a.atttypid='uuid'::regtype AND NOT a.attisdropped LOOP
  EXECUTE format('INSERT INTO pg_temp.afyadawa_demo_rows SELECT tableoid,ctid,xmin::text FROM %s WHERE pharmacy_id=ANY($1) ON CONFLICT DO NOTHING',r.relid::regclass) USING _ids;
 END LOOP;
 INSERT INTO pg_temp.afyadawa_demo_rows SELECT tableoid,ctid,xmin::text FROM afyadawa_private.supplier_order_keys WHERE supplier_id=ANY(_ids) ON CONFLICT DO NOTHING;
 FOR pass IN 1..100 LOOP
  progress:=0;
  FOR f IN SELECT k.* FROM pg_constraint k JOIN pg_temp.afyadawa_demo_tables c ON c.relid=k.conrelid JOIN pg_temp.afyadawa_demo_tables p ON p.relid=k.confrelid WHERE k.contype='f' LOOP
   SELECT string_agg(format('c.%I=p.%I',ca.attname,pa.attname),' AND ' ORDER BY x.n) INTO joins FROM unnest(f.conkey,f.confkey) WITH ORDINALITY x(c,p,n) JOIN pg_attribute ca ON ca.attrelid=f.conrelid AND ca.attnum=x.c JOIN pg_attribute pa ON pa.attrelid=f.confrelid AND pa.attnum=x.p;
   EXECUTE format('INSERT INTO pg_temp.afyadawa_demo_rows SELECT c.tableoid,c.ctid,c.xmin::text FROM %s c JOIN %s p ON %s JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=p.ctid ON CONFLICT DO NOTHING',f.conrelid::regclass,f.confrelid::regclass,joins) USING f.confrelid;
   GET DIAGNOSTICS added=ROW_COUNT;progress:=progress+added;
  END LOOP;
  EXIT WHEN progress=0;
  IF pass=100 THEN RAISE EXCEPTION 'Demo dependency graph did not stabilize'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_temp.afyadawa_demo_rows)>500000 THEN RAISE EXCEPTION 'This demo cleanup is too large for one request'; END IF;
 FOR r IN SELECT DISTINCT d.relid FROM pg_temp.afyadawa_demo_rows d JOIN pg_attribute a ON a.attrelid=d.relid AND a.attname='pharmacy_id' AND a.atttypid='uuid'::regtype AND NOT a.attisdropped LOOP
  EXECUTE format('SELECT count(*) FROM %s t JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=t.ctid WHERE t.pharmacy_id IS NOT NULL AND NOT(t.pharmacy_id=ANY($2))',r.relid::regclass) INTO n USING r.relid,_ids;
  IF n>0 THEN blocked:=blocked||jsonb_build_array(jsonb_build_object('record_type',r.relid::regclass::text,'reason','Records belong to a business outside the selection')); END IF;
 END LOOP;
 FOR f IN SELECT k.* FROM pg_constraint k JOIN pg_temp.afyadawa_demo_tables c ON c.relid=k.conrelid JOIN pg_temp.afyadawa_demo_tables p ON p.relid=k.confrelid WHERE k.contype='f' LOOP
  SELECT string_agg(format('c.%I=p.%I',ca.attname,pa.attname),' AND ' ORDER BY x.n) INTO joins FROM unnest(f.conkey,f.confkey) WITH ORDINALITY x(c,p,n) JOIN pg_attribute ca ON ca.attrelid=f.conrelid AND ca.attnum=x.c JOIN pg_attribute pa ON pa.attrelid=f.confrelid AND pa.attnum=x.p;
  outside_condition:=CASE WHEN EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=f.confrelid AND attname='pharmacy_id' AND atttypid='uuid'::regtype AND NOT attisdropped) THEN ' AND p.pharmacy_id IS NOT NULL' ELSE '' END;
  EXECUTE format('SELECT count(*) FROM %s c JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=c.ctid JOIN %s p ON %s WHERE NOT EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_rows q WHERE q.relid=$2 AND q.tid=p.ctid) %s',f.conrelid::regclass,f.confrelid::regclass,joins,outside_condition) INTO n USING f.conrelid,f.confrelid;
  IF n>0 THEN blocked:=blocked||jsonb_build_array(jsonb_build_object('record_type',f.conrelid::regclass::text,'reason','Linked records outside the selected demos must be preserved')); END IF;
 END LOOP;
 -- Capture private files by tenant prefix and by exact references in planned records.
 INSERT INTO pg_temp.afyadawa_demo_files SELECT bucket,path,object_key FROM afyadawa_primary.file_links WHERE split_part(path,'/',1)=ANY(ARRAY(SELECT x::text FROM unnest(_ids) x));
 INSERT INTO pg_temp.afyadawa_demo_files SELECT o.bucket_id,o.name,l.object_key FROM storage.objects o LEFT JOIN afyadawa_primary.file_links l ON l.bucket=o.bucket_id AND l.path=o.name WHERE split_part(o.name,'/',1)=ANY(ARRAY(SELECT x::text FROM unnest(_ids) x)) ON CONFLICT DO NOTHING;
 FOR r IN SELECT DISTINCT relid FROM pg_temp.afyadawa_demo_rows LOOP
  EXECUTE format('INSERT INTO pg_temp.afyadawa_demo_files SELECT l.bucket,l.path,l.object_key FROM (SELECT bucket,path,object_key FROM afyadawa_primary.file_links UNION SELECT o.bucket_id,o.name,NULL FROM storage.objects o WHERE NOT EXISTS(SELECT 1 FROM afyadawa_primary.file_links x WHERE x.bucket=o.bucket_id AND x.path=o.name)) l WHERE EXISTS(SELECT 1 FROM %s t JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=t.ctid WHERE jsonb_path_exists(to_jsonb(t),''$.** ? (@ == $path)'',jsonb_build_object(''path'',l.path))) ON CONFLICT DO NOTHING',r.relid::regclass) USING r.relid;
 END LOOP;
 IF (SELECT count(*) FROM pg_temp.afyadawa_demo_files)>5000 THEN RAISE EXCEPTION 'This demo has too many files for one cleanup request'; END IF;
 IF EXISTS(SELECT 1 FROM afyadawa_primary.file_links l JOIN pg_temp.afyadawa_demo_files df ON df.object_key=l.object_key WHERE NOT EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_files own WHERE own.bucket=l.bucket AND own.path=l.path)) THEN blocked:=blocked||jsonb_build_array(jsonb_build_object('record_type','Private files','reason','A private file copy is shared outside the selected demos')); END IF;
 FOR r IN SELECT c.oid relid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND n.nspname IN ('public','afyadawa_private') AND c.oid NOT IN ('afyadawa_private.demo_cleanup_jobs'::regclass,'afyadawa_private.demo_cleanup_files'::regclass) LOOP
  EXECUTE format('SELECT count(*) FROM pg_temp.afyadawa_demo_files f WHERE EXISTS(SELECT 1 FROM %s t WHERE NOT EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_rows d WHERE d.relid=$1 AND d.tid=t.ctid) AND jsonb_path_exists(to_jsonb(t),''$.** ? (@ == $path)'',jsonb_build_object(''path'',f.path)))',r.relid::regclass) INTO n USING r.relid;
  IF n>0 THEN blocked:=blocked||jsonb_build_array(jsonb_build_object('record_type','Private files','reason','A private file is still referenced outside the selected demos')); END IF;
 END LOOP;
 SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'business_type',business_type) ORDER BY id) INTO targets FROM pharmacies WHERE id=ANY(_ids);
 SELECT coalesce(jsonb_agg(jsonb_build_object('table',c.relname,'count',s.n) ORDER BY c.relname),'[]') INTO counts FROM (SELECT relid,count(*) n FROM pg_temp.afyadawa_demo_rows GROUP BY relid) s JOIN pg_class c ON c.oid=s.relid;
 SELECT md5(coalesce(string_agg(d.relid::text||':'||d.tid::text||':'||d.version,',' ORDER BY d.relid,d.tid),'')||targets::text||counts::text||coalesce((SELECT string_agg(bucket||':'||path||':'||coalesce(object_key,''),',' ORDER BY bucket,path) FROM pg_temp.afyadawa_demo_files),'')) INTO fingerprint FROM pg_temp.afyadawa_demo_rows d JOIN pg_class c ON c.oid=d.relid WHERE c.relname NOT IN ('business_chat_presence','chat_presence','business_chat_activity','wholesale_order_views','wholesale_order_reads','business_chat_reads');
 RETURN jsonb_build_object('targets',targets,'counts',counts,'total_rows',(SELECT count(*) FROM pg_temp.afyadawa_demo_rows),'files',(SELECT count(*) FROM pg_temp.afyadawa_demo_files),'hash',fingerprint,'blockers',blocked);
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.demo_cleanup_plan(uuid[]) FROM PUBLIC;

CREATE FUNCTION public.admin_demo_preview(_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN RETURN afyadawa_private.demo_cleanup_plan(_ids); END $$;

-- Guard exceptions apply only to exact rows in an authenticated admin's purge plan.
-- Ordinary financial-history protections are not relaxed.
CREATE FUNCTION afyadawa_private.demo_delete_allowed(_rel oid,_tid tid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF coalesce(current_setting('afyadawa.demo_delete_request',true),'')='' OR NOT is_platform_admin() OR to_regclass('pg_temp.afyadawa_demo_context') IS NULL THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_context WHERE actor_id=auth.uid() AND request_id::text=current_setting('afyadawa.demo_delete_request',true)) AND EXISTS(SELECT 1 FROM pg_temp.afyadawa_demo_rows WHERE relid=_rel AND tid=_tid);
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.demo_delete_allowed(oid,tid) FROM PUBLIC;
DO $$ DECLARE f record;d text;BEGIN
 FOR f IN SELECT DISTINCT p.oid FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid JOIN pg_language l ON l.oid=p.prolang WHERE NOT t.tgisinternal AND (t.tgtype & 8)=8 AND n.nspname IN ('public','afyadawa_private') LOOP
  SELECT pg_get_functiondef(f.oid) INTO d;
  IF d !~* '\mBEGIN\M' THEN RAISE EXCEPTION 'Review demo guard integration for %',f.oid::regprocedure; END IF;
  EXECUTE regexp_replace(d,'\mBEGIN\M',E'BEGIN\n IF TG_OP=''DELETE'' AND afyadawa_private.demo_delete_allowed(TG_RELID,OLD.ctid) THEN RETURN OLD; END IF;','i');
 END LOOP;
END $$;

CREATE FUNCTION public.admin_demo_delete(_ids uuid[],_hash text,_confirmation text,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');prior_request text:=coalesce(current_setting('afyadawa.demo_delete_request',true),'');job afyadawa_private.demo_cleanup_jobs;plan jsonb;first_hash text;r record;f record;joins text;conditions text;progress bigint;removed bigint;pass int;remaining bigint;
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501'; END IF;
 IF _confirmation IS DISTINCT FROM 'DELETE DEMOS' OR _request IS NULL THEN RAISE EXCEPTION 'Type DELETE DEMOS to permanently remove the selected demos'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-demo-cleanup',0));
 SELECT * INTO job FROM afyadawa_private.demo_cleanup_jobs WHERE request_id=_request;
 IF FOUND THEN
  IF job.actor_id<>auth.uid() OR job.preview_hash IS DISTINCT FROM _hash OR (SELECT array_agg(x ORDER BY x) FROM unnest(_ids) x) IS DISTINCT FROM (SELECT array_agg((x->>'id')::uuid ORDER BY (x->>'id')::uuid) FROM jsonb_array_elements(job.targets) x) THEN RAISE EXCEPTION 'Demo deletion retry differs from the original request'; END IF;
  RETURN job.id;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM 1 FROM pharmacies WHERE id=ANY(_ids) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM afyadawa_private.demo_workspaces WHERE pharmacy_id=ANY(_ids) ORDER BY pharmacy_id FOR UPDATE;
 plan:=afyadawa_private.demo_cleanup_plan(_ids);first_hash:=plan->>'hash';
 IF first_hash IS DISTINCT FROM _hash OR jsonb_array_length(plan->'blockers')>0 THEN RAISE EXCEPTION 'Demo records changed or have links outside the selection. Refresh the deletion preview.'; END IF;
 -- Lock planned parents as well as children, then re-plan. New dependent inserts
 -- cannot race deletion once their referenced rows are locked.
 FOR pass IN 1..20 LOOP
  FOR r IN SELECT DISTINCT relid FROM pg_temp.afyadawa_demo_rows ORDER BY relid LOOP
   EXECUTE format('SELECT t.ctid FROM %s t JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=t.ctid FOR UPDATE OF t',r.relid::regclass) USING r.relid;
  END LOOP;
  plan:=afyadawa_private.demo_cleanup_plan(_ids);
  IF jsonb_array_length(plan->'blockers')>0 OR plan->>'hash' IS DISTINCT FROM _hash THEN RAISE EXCEPTION 'Demo records changed. Refresh the deletion preview.'; END IF;
  EXIT WHEN plan->>'hash'=first_hash;
  IF pass=20 THEN RAISE EXCEPTION 'Demo records are busy. Refresh the deletion preview.'; END IF;
 END LOOP;
 INSERT INTO afyadawa_private.demo_cleanup_jobs(actor_id,request_id,targets,preview_hash,summary) VALUES(auth.uid(),_request,plan->'targets',_hash,plan) RETURNING * INTO job;
 INSERT INTO afyadawa_private.demo_cleanup_files(job_id,bucket,path,object_key) SELECT job.id,bucket,path,object_key FROM pg_temp.afyadawa_demo_files;
 CREATE TEMP TABLE afyadawa_demo_context(actor_id uuid,request_id uuid) ON COMMIT DROP;
 INSERT INTO pg_temp.afyadawa_demo_context VALUES(auth.uid(),_request);
 PERFORM set_config('afyadawa.demo_delete_request',_request::text,true);
 FOR pass IN 1..100 LOOP
  progress:=0;
  FOR r IN SELECT DISTINCT relid FROM pg_temp.afyadawa_demo_rows ORDER BY relid LOOP
   conditions:='';
   FOR f IN SELECT * FROM pg_constraint WHERE contype='f' AND confrelid=r.relid AND conrelid<>confrelid LOOP
    SELECT string_agg(format('c.%I=t.%I',ca.attname,pa.attname),' AND ' ORDER BY x.n) INTO joins FROM unnest(f.conkey,f.confkey) WITH ORDINALITY x(c,p,n) JOIN pg_attribute ca ON ca.attrelid=f.conrelid AND ca.attnum=x.c JOIN pg_attribute pa ON pa.attrelid=f.confrelid AND pa.attnum=x.p;
    conditions:=conditions||format(' AND NOT EXISTS(SELECT 1 FROM %s c WHERE %s)',f.conrelid::regclass,joins);
   END LOOP;
   EXECUTE format('DELETE FROM %s t USING pg_temp.afyadawa_demo_rows d WHERE d.relid=$1 AND d.tid=t.ctid %s',r.relid::regclass,conditions) USING r.relid;
   GET DIAGNOSTICS removed=ROW_COUNT;progress:=progress+removed;
  END LOOP;
  EXIT WHEN progress=0;
  IF pass=100 THEN RAISE EXCEPTION 'Demo dependencies require review; nothing was deleted'; END IF;
 END LOOP;
 remaining:=0;
 FOR r IN SELECT DISTINCT relid FROM pg_temp.afyadawa_demo_rows LOOP
  EXECUTE format('SELECT count(*) FROM %s t JOIN pg_temp.afyadawa_demo_rows d ON d.relid=$1 AND d.tid=t.ctid',r.relid::regclass) INTO removed USING r.relid;remaining:=remaining+removed;
 END LOOP;
 IF remaining<>0 THEN RAISE EXCEPTION 'Demo dependencies require review; nothing was deleted'; END IF;
 IF NOT EXISTS(SELECT 1 FROM afyadawa_private.demo_cleanup_files WHERE job_id=job.id) THEN UPDATE afyadawa_private.demo_cleanup_jobs SET completed_at=now() WHERE id=job.id; END IF;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),'demo_businesses_deleted','demo_cleanup',job.id::text,plan);
 PERFORM set_config('afyadawa.demo_delete_request',prior_request,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN job.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.demo_delete_request',prior_request,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.admin_demo_cleanup_files(_job uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Platform administrator required' USING ERRCODE='42501'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'bucket',bucket,'path',path,'object_key',object_key) ORDER BY id),'[]') FROM afyadawa_private.demo_cleanup_files WHERE job_id=_job AND completed_at IS NULL);
END $$;
-- This acknowledgement is service-only. The browser cannot claim a file was removed.
CREATE FUNCTION afyadawa_private.finish_demo_cleanup_file(_job uuid,_file uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE f afyadawa_private.demo_cleanup_files;BEGIN
 SELECT * INTO f FROM afyadawa_private.demo_cleanup_files WHERE id=_file AND job_id=_job FOR UPDATE;
 IF f.id IS NULL THEN RAISE EXCEPTION 'Cleanup file unavailable'; END IF;
 IF f.completed_at IS NOT NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM afyadawa_primary.file_links WHERE bucket=f.bucket AND path=f.path AND object_key IS DISTINCT FROM f.object_key) THEN RAISE EXCEPTION 'Private file changed during cleanup'; END IF;
 DELETE FROM afyadawa_primary.file_links WHERE bucket=f.bucket AND path=f.path;
 DELETE FROM storage.objects WHERE bucket_id=f.bucket AND name=f.path;
 UPDATE afyadawa_private.demo_cleanup_files SET completed_at=now() WHERE id=f.id;
 IF NOT EXISTS(SELECT 1 FROM afyadawa_private.demo_cleanup_files WHERE job_id=_job AND completed_at IS NULL) THEN UPDATE afyadawa_private.demo_cleanup_jobs SET completed_at=now() WHERE id=_job; END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.finish_demo_cleanup_file(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_demo_mark(uuid,boolean,text),public.admin_demo_registry(),public.admin_demo_preview(uuid[]),public.admin_demo_delete(uuid[],text,text,uuid),public.admin_demo_cleanup_files(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('admin_demo_mark','admin_demo_registry','admin_demo_preview','admin_demo_delete','admin_demo_cleanup_files'))) WHERE singleton;
