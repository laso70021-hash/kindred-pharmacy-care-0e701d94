-- Read-only, order-scoped diagnostic. Confirmation and receipts retain their
-- existing atomic stock, tenant, branch, expiry and reservation checks.
CREATE FUNCTION public.wholesale_order_stock_check(_order uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; result jsonb; lines jsonb; locations jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to check order stock' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=_order;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Order unavailable' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(o.supplier_id,NULL,'procurement.manage',true);
 IF NOT can_access_branch(o.supplier_id,NULL) OR NOT can_write_pharmacy(o.supplier_id,ARRAY['manager','inventory_manager']::user_role[]) THEN RAISE EXCEPTION 'Business-wide source procurement access required' USING ERRCODE='42501'; END IF;
 IF o.status NOT IN ('quote_requested','quoted','payment_submitted') THEN RAISE EXCEPTION 'This order is no longer awaiting stock confirmation'; END IF;
 WITH requested AS (
  SELECT supplier_product_id,sum(quantity)::integer quantity FROM wholesale_order_items WHERE order_id=o.id GROUP BY supplier_product_id
 ), availability AS (
  SELECT p.id,p.name,p.sku,p.unit_of_measurement,r.quantity,
   coalesce((SELECT sum(transfer_available_qty(p.id,b.id,NULL)) FROM branches b WHERE b.pharmacy_id=o.supplier_id AND b.is_active),0)::integer available,
   coalesce((SELECT sum(b.quantity) FROM inventory_batches b JOIN branches br ON br.id=b.branch_id AND br.is_active WHERE b.product_id=p.id AND b.pharmacy_id=o.supplier_id AND b.quantity>0 AND b.expiry_date>=current_date),0)::integer unexpired
  FROM requested r JOIN products p ON p.id=r.supplier_product_id AND p.pharmacy_id=o.supplier_id
 ) SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',id,'name',name,'sku',coalesce(sku,''),'unit',coalesce(unit_of_measurement,''),'requested',quantity,'available',available,'reserved',greatest(0,unexpired-available),'shortfall',greatest(0,quantity-available)) ORDER BY name,id),'[]') INTO lines FROM availability;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'name',name) ORDER BY name,id),'[]') INTO locations FROM branches WHERE pharmacy_id=o.supplier_id AND is_active AND can_access_branch(o.supplier_id,id) AND has_business_permission(o.supplier_id,id,'inventory.receive',true);
 result:=jsonb_build_object('order_id',o.id,'revision',o.revision,'lines',lines,'branches',locations);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.wholesale_order_stock_check(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.oid='public.wholesale_order_stock_check(uuid)'::regprocedure)) WHERE singleton;
