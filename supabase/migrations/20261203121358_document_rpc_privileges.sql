-- This project has explicit default anon grants: revoke those as well as PUBLIC.
REVOKE ALL ON FUNCTION public.authorize_business_document_action(uuid,text) FROM anon;
REVOKE ALL ON FUNCTION public.authorize_document_action(uuid,uuid,text,uuid) FROM anon;
REVOKE ALL ON FUNCTION public.delete_document_draft(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.document_action_access(uuid,uuid,text) FROM anon;
REVOKE ALL ON FUNCTION afyadawa_private.expand_document_permissions(text[]) FROM anon;
REVOKE ALL ON FUNCTION afyadawa_private.supplier_shared_permissions(text,text[]) FROM anon;
REVOKE ALL ON FUNCTION afyadawa_private.document_profile_defaults() FROM anon;

-- Enforce granular import authorization at the common transactional entry point,
-- including callers of older import screens. Existing stock/role checks still run.
DO $$ DECLARE d text; marker text:=$marker$ PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||_module||_fingerprint,0));$marker$;
BEGIN
 SELECT pg_get_functiondef('public.import_business_rows(uuid,text,jsonb,text,text)'::regprocedure) INTO d;
 IF strpos(d,marker)=0 THEN RAISE EXCEPTION 'Import definition changed; review authorization migration'; END IF;
 d:=replace(d,marker,$guard$
 IF _module IN('products','batches') THEN
  FOR r IN SELECT DISTINCT jsonb_build_object('branch_code',coalesce(nullif(btrim(x->>'branch_code'),''),'')) FROM jsonb_array_elements(_rows) x LOOP
   PERFORM public.require_business_permission(_pharmacy,(SELECT id FROM public.branches WHERE pharmacy_id=_pharmacy AND code=r->>'branch_code'),'documents.import',true);
  END LOOP;
 END IF;
 $guard$||marker);
 EXECUTE d;
END $$;
NOTIFY pgrst,'reload schema';
