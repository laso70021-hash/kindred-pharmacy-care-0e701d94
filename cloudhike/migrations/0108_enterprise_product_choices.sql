CREATE FUNCTION public.enterprise_product_choices(_business uuid,_branch uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) OR NOT can_access_branch(_business,_branch) OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_business AND is_active) THEN RAISE EXCEPTION 'Branch access denied' USING ERRCODE='42501';END IF;
 IF NOT afyadawa_private.enterprise_active(_business) OR NOT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations WHERE business_id=_business AND 'custom_pricing'=ANY(features)) THEN RAISE EXCEPTION 'Custom pricing service required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_business,_branch,'inventory.receive',false);
 PERFORM require_business_permission(_business,_branch,'products.edit',false);
 PERFORM require_business_permission(_business,_branch,'prices.buying',false);
 PERFORM require_business_permission(_business,_branch,'prices.selling',false);
 SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.name,p.id),'[]') INTO answer FROM(SELECT p.id,p.name,p.sku,p.cost_price,p.selling_price,p.wholesale_price,coalesce((SELECT sum(quantity) FROM inventory_batches b WHERE b.product_id=p.id AND b.branch_id=_branch),0) quantity FROM products p WHERE p.pharmacy_id=_business AND p.is_active AND(NOT EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=p.id) OR EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=p.id AND b.branch_id=_branch)))p;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.enterprise_product_choices(uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_build_array(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.enterprise_product_choices(uuid,uuid)'::regprocedure)) WHERE singleton;
