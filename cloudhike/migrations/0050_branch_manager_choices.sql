-- Branch editors need manager IDs/names, not access to the staff directory.
CREATE OR REPLACE FUNCTION public.branch_manager_choices(_pharmacy uuid)
RETURNS TABLE(value uuid,label text) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR NOT has_any_business_permission(_pharmacy,'branches.manage') THEN
  RAISE EXCEPTION 'Branch management access required' USING ERRCODE='42501';
 END IF;
 RETURN QUERY SELECT DISTINCT m.user_id,coalesce(nullif(p.full_name,''),'Branch manager')
 FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id
 WHERE m.pharmacy_id=_pharmacy AND m.role='manager' AND m.is_active
 AND coalesce(m.employment_status,'active')<>'inactive'
 ORDER BY 2,1;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.branch_manager_choices(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]'::jsonb) FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'branch_manager_choices') ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.branch_manager_choices(uuid)'::regprocedure)) WHERE singleton;
