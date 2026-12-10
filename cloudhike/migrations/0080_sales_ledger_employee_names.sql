-- Sales Details may show the recorded employee's name, without granting access
-- to profiles, contact information or the staff administration module.
CREATE FUNCTION public.sales_ledger_employee_names(_pharmacy uuid,_branches uuid[],_actors uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT(user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Sales business access denied' USING ERRCODE='42501'; END IF;
 IF coalesce(cardinality(_actors),0)>500 OR coalesce(cardinality(_branches),0)>500 THEN RAISE EXCEPTION 'Sales scope is too large'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_object_agg(p.id,p.full_name),'{}') INTO result FROM profiles p WHERE p.id=ANY(_actors) AND nullif(trim(p.full_name),'') IS NOT NULL AND (
  EXISTS(SELECT 1 FROM sales s WHERE s.pharmacy_id=_pharmacy AND s.cashier_id=p.id AND (_branches IS NULL OR s.branch_id=ANY(_branches)) AND can_access_branch(_pharmacy,s.branch_id) AND has_business_permission(_pharmacy,s.branch_id,'sales.history',false) AND has_business_permission(_pharmacy,s.branch_id,'prices.selling',false) AND (s.cashier_id=auth.uid() OR has_business_permission(_pharmacy,s.branch_id,'reports.finance',false)))
  OR EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.supplier_id=_pharmacy AND o.reviewed_by=p.id AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') AND has_business_permission(_pharmacy,NULL,'procurement.view',false) AND has_business_permission(_pharmacy,NULL,'prices.selling',false) AND (o.reviewed_by=auth.uid() OR has_business_permission(_pharmacy,NULL,'reports.finance',false)))
 );
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.sales_ledger_employee_names(uuid,uuid[],uuid[]) FROM PUBLIC;
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('public.dashboard_pos_records(uuid,uuid[],timestamptz,timestamptz,boolean)'::regprocedure) INTO d;
 needle:='''total_price'',i.total_price';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review POS sales-detail price projection'; END IF;
 EXECUTE replace(d,needle,'''unit_price'',i.unit_price,'||needle);
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='dashboard_pos_records' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef((f->>'signature')::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.sales_ledger_employee_names(uuid,uuid[],uuid[])'::regprocedure)) WHERE singleton;
