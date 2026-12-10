-- Explicit owner attestation of physical checks already performed. Reuse the
-- established per-allocation audit functions and their permission/quality rules.
CREATE FUNCTION public.confirm_wholesale_packing(_order uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; a record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to confirm completed packing' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL OR NOT (is_pharmacy_owner(o.supplier_id) OR is_platform_admin()) THEN RAISE EXCEPTION 'The supplier owner or platform administrator must confirm completed packing' USING ERRCODE='42501'; END IF;
 IF o.status NOT IN ('confirmed','preparing') THEN RAISE EXCEPTION 'This order is not awaiting packing confirmation'; END IF;
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations WHERE order_id=o.id) THEN RAISE EXCEPTION 'This order has no allocated batches'; END IF;
 PERFORM 1 FROM wholesale_order_allocations WHERE order_id=o.id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM inventory_batches WHERE id IN (SELECT source_batch_id FROM wholesale_order_allocations WHERE order_id=o.id) ORDER BY id FOR UPDATE;
 FOR a IN SELECT x.*,b.branch_id,b.pharmacy_id source_pharmacy,b.quality_status source_quality,b.batch_number source_number,b.expiry_date source_expiry FROM wholesale_order_allocations x LEFT JOIN inventory_batches b ON b.id=x.source_batch_id WHERE x.order_id=o.id ORDER BY x.id LOOP
  IF a.source_batch_id IS NULL OR a.source_pharmacy IS DISTINCT FROM o.supplier_id OR a.source_number IS DISTINCT FROM a.batch_number THEN RAISE EXCEPTION 'A source batch needs identity review before packing can be recorded'; END IF;
  PERFORM require_business_permission(o.supplier_id,a.branch_id,'warehouse.fulfill',true);
  PERFORM require_business_permission(o.supplier_id,a.branch_id,'quality.manage',true);
  IF a.source_quality<>'released' OR a.quality_status='blocked' OR a.expiry_date IS NULL OR a.expiry_date<current_date OR a.source_expiry IS DISTINCT FROM a.expiry_date THEN RAISE EXCEPTION 'Batch % needs expiry or quality resolution before transit',a.batch_number; END IF;
 END LOOP;
 FOR a IN SELECT * FROM wholesale_order_allocations WHERE order_id=o.id ORDER BY id LOOP
  IF a.warehouse_status='pending' THEN PERFORM review_supplier_allocation(a.id,'pick','Owner confirms products were physically picked and checked.'); END IF;
  IF a.warehouse_status IN ('pending','picked') THEN PERFORM review_supplier_allocation(a.id,'pack','Owner confirms products were physically packed for transit.'); END IF;
  IF a.quality_status NOT IN ('approved','legacy') THEN PERFORM review_supplier_allocation(a.id,'approve_quality','Owner confirms the allocated products passed the physical quality checks before transit.'); END IF;
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN true;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.confirm_wholesale_packing(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.oid='public.confirm_wholesale_packing(uuid)'::regprocedure)) WHERE singleton;
