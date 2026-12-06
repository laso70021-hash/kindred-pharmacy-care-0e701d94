CREATE FUNCTION public.can_read_order_payment_receipt(_path text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result boolean; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL THEN RETURN false; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.receipt_path=_path AND (
  afyadawa_private.order_case_access(o.id,'buyer',false) OR afyadawa_private.order_case_access(o.id,'supplier',false))) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.can_read_order_payment_receipt(text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name'<>'can_read_order_payment_receipt')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='can_read_order_payment_receipt')) WHERE singleton;
