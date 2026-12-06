-- Operational projection of existing orders. No parallel order table and no
-- wholesale amounts, payment references or invoice data for warehouse/support.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.supplier_operational_orders(_pharmacy uuid,_branch uuid DEFAULT NULL,_search text DEFAULT '',_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT can_access_branch(_pharmacy,_branch) OR NOT (
  has_business_permission(_pharmacy,_branch,'orders.support',false) OR has_business_permission(_pharmacy,_branch,'orders.process',false) OR has_business_permission(_pharmacy,_branch,'warehouse.fulfill',false) OR has_business_permission(_pharmacy,_branch,'dispatch.manage',false) OR has_business_permission(_pharmacy,_branch,'quality.manage',false)) THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Assigned supplier operations permission is required for this warehouse';
 END IF;
 IF length(_search)>200 OR _offset<0 THEN RAISE EXCEPTION 'Invalid search or page'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier workspace required'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC,r.id),'[]') INTO result FROM (
  SELECT o.id,o.order_number,o.status,o.created_at,o.supplier_id,o.buyer_pharmacy_id,o.branch_id,
   p.name supplier_name,buyer.name buyer_name,b.name branch_name,o.contact_name,o.contact_phone,o.delivery_address,o.delivery_note,
   (SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'product_name',i.product_name,'quantity',i.quantity) ORDER BY i.created_at,i.id),'[]') FROM wholesale_order_items i WHERE i.order_id=o.id) items,
   (SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'product_name',i.product_name,'batch_number',a.batch_number,'expiry_date',a.expiry_date,'quantity',a.quantity) ORDER BY a.created_at,a.id),'[]') FROM wholesale_order_allocations a JOIN wholesale_order_items i ON i.id=a.item_id WHERE a.order_id=o.id) allocations
  FROM wholesale_orders o JOIN pharmacies p ON p.id=o.supplier_id JOIN pharmacies buyer ON buyer.id=o.buyer_pharmacy_id LEFT JOIN branches b ON b.id=o.branch_id
  WHERE o.supplier_id=_pharmacy AND (o.order_number ILIKE '%'||_search||'%' OR buyer.name ILIKE '%'||_search||'%')
   AND (has_business_permission(_pharmacy,_branch,'orders.support',false) OR has_business_permission(_pharmacy,_branch,'orders.process',false) OR o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed'))
   AND (_branch IS NULL OR (EXISTS(SELECT 1 FROM stock_movements m JOIN inventory_batches ib ON ib.id=m.batch_id WHERE m.reference_id=o.id AND m.pharmacy_id=_pharmacy AND ib.branch_id=_branch AND m.movement_type='wholesale_out')
    AND NOT EXISTS(SELECT 1 FROM stock_movements m JOIN inventory_batches ib ON ib.id=m.batch_id WHERE m.reference_id=o.id AND m.pharmacy_id=_pharmacy AND ib.branch_id<>_branch AND m.movement_type='wholesale_out')))
  ORDER BY o.created_at DESC,o.id LIMIT 50 OFFSET _offset
 ) r;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_operational_orders(uuid,uuid,text,integer) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'supplier_operational_orders')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='supplier_operational_orders')) WHERE singleton;
