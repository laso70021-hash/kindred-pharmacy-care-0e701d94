-- Editing one assigned branch must not require organization-wide branch control.
-- Creating branches and changing the main branch remain organization operations.
CREATE OR REPLACE FUNCTION public.save_branch_details(_pharmacy uuid,_row jsonb,_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result uuid; current_main boolean;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _id IS NULL THEN
  PERFORM require_business_permission(_pharmacy,NULL,'branches.create',true);
 ELSE
  SELECT is_main INTO current_main FROM branches WHERE id=_id AND pharmacy_id=_pharmacy FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Branch not found' USING ERRCODE='42501'; END IF;
  PERFORM require_business_permission(_pharmacy,_id,'branches.manage',true);
 END IF;
 IF NOT can_write_pharmacy(_pharmacy,ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Branch management is not permitted' USING ERRCODE='42501'; END IF;
 IF btrim(coalesce(_row->>'name',''))='' THEN RAISE EXCEPTION 'Branch name is required'; END IF;
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF _id IS NULL THEN
  INSERT INTO branches(pharmacy_id,name,code,address,phone,is_main,is_active,manager_id)
  VALUES(_pharmacy,_row->>'name',nullif(_row->>'code',''),_row->>'address',_row->>'phone',false,coalesce(nullif(_row->>'is_active','')::boolean,true),nullif(_row->>'manager_id','')::uuid) RETURNING id INTO result;
 ELSE
  UPDATE branches SET name=_row->>'name',code=nullif(_row->>'code',''),address=_row->>'address',phone=_row->>'phone',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true),manager_id=nullif(_row->>'manager_id','')::uuid,updated_at=now()
  WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO result;
 END IF;
 IF coalesce(nullif(_row->>'is_main','')::boolean,false) AND NOT coalesce(current_main,false) THEN
  PERFORM require_business_permission(_pharmacy,NULL,'branches.manage',true);
  UPDATE branches SET is_main=false WHERE pharmacy_id=_pharmacy AND id<>result;
  UPDATE branches SET is_main=true,is_active=true WHERE id=result;
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.save_branch_details(uuid,jsonb,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]'::jsonb) FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'save_branch_details') ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.save_branch_details(uuid,jsonb,uuid)'::regprocedure)) WHERE singleton;
