-- Public RPCs must reject explicit SQL NULL, not merely default missing arguments.
DO $$ DECLARE n text;definition text;BEGIN
 FOREACH n IN ARRAY ARRAY['datamap_save','datamap_store_sources','datamap_store_analysis','datamap_set_status','datamap_post_transaction','datamap_merge_documents','datamap_separate_documents'] LOOP
  SELECT pg_get_functiondef(oid) INTO definition FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=n;
  IF strpos(definition,'d.work_revision<>_expected')=0 THEN RAISE EXCEPTION 'Expected revision guard missing for %',n; END IF;
  definition:=replace(definition,'d.work_revision<>_expected','(_expected IS NULL OR d.work_revision<>_expected)');
  IF n='datamap_post_transaction' THEN definition:=replace(definition,'IF NOT _confirmed OR d.validation IS NULL','IF _confirmed IS DISTINCT FROM true OR d.validation IS NULL'); END IF;
  IF n='datamap_merge_documents' THEN definition:=replace(definition,'IF _confirmed IS DISTINCT FROM true OR cardinality(_children)','IF _confirmed IS DISTINCT FROM true OR _children IS NULL OR cardinality(_children)'); END IF;
  EXECUTE definition;
 END LOOP;
 SELECT pg_get_functiondef('public.datamap_post(uuid,integer,boolean,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'BEGIN'||chr(10),'BEGIN'||chr(10)||' IF _dry_run IS NULL OR _confirmed IS NULL OR _expected IS NULL OR (NOT _dry_run AND _confirmed IS DISTINCT FROM true) THEN RAISE EXCEPTION ''Explicit mode, current revision and human confirmation are required''; END IF;'||chr(10));
 EXECUTE definition;
END $$;
