-- Scheduler-only entitlement read; no configuration/notes/prices are exposed.
CREATE FUNCTION public.enterprise_service_features(_business uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 IF current_setting('request.jwt.claim.role',true) IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Server worker required' USING ERRCODE='42501';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT to_jsonb(features) INTO answer FROM afyadawa_private.enterprise_configurations WHERE business_id=_business AND afyadawa_private.enterprise_active(_business);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN coalesce(answer,'[]'::jsonb);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.enterprise_service_features(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_build_array(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('service_role'))) FROM pg_proc p WHERE p.oid='public.enterprise_service_features(uuid)'::regprocedure)) WHERE singleton;
