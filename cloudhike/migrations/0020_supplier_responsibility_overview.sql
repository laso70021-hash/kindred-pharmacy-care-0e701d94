DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.business_permission_codes() RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT ARRAY(SELECT DISTINCT code FROM unnest(afyadawa_private.legacy_permission_codes_v1()||ARRAY['orders.process','orders.support','quotations.manage','finance.reconcile','warehouse.fulfill','dispatch.manage','quality.manage','crm.view','crm.manage','crm.assign','crm.organization','documents.invoice','documents.receipt','documents.proforma','documents.delivery_note','documents.label','messages.view','messages.send','inventory.approve_adjustment'])code ORDER BY code)
$$;
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_dfe10b6b339311549aab(uuid,uuid,text,boolean)'::regprocedure);
 IF strpos(definition,'supplier_communication_scope')=0 THEN
  definition:=replace(definition,'and public.has_business_permission(case when _side=''buyer'' then _buyer else _supplier end,null,case when _write then ''procurement.manage'' else ''procurement.view'' end,_write)',
  'and (public.has_business_permission(case when _side=''buyer'' then _buyer else _supplier end,null,case when _write then ''procurement.manage'' else ''procurement.view'' end,_write) OR /* supplier_communication_scope */ (_side=''supplier'' AND exists(select 1 from pharmacies where id=_supplier and business_type=''supplier'') AND public.has_business_permission(_supplier,null,case when _write then ''messages.send'' else ''messages.view'' end,_write)))');
  IF strpos(definition,'supplier_communication_scope')=0 THEN RAISE EXCEPTION 'Review conversation authorization before migration'; END IF;EXECUTE definition;
 END IF;
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_7c71c2dde15a1fec5650(uuid,uuid,boolean)'::regprocedure);
 IF strpos(definition,'supplier_presence_scope')=0 THEN
  definition:=replace(definition,'perform public.require_business_permission(_pharmacy,null,''procurement.view'',false);',
  '/* supplier_presence_scope */ IF NOT(public.has_business_permission(_pharmacy,null,''procurement.view'',false) OR (EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''supplier'') AND public.has_business_permission(_pharmacy,null,''messages.view'',false))) THEN RAISE EXCEPTION ''Assigned business communication permission required'' USING ERRCODE=''42501''; END IF;');
  IF strpos(definition,'supplier_presence_scope')=0 THEN RAISE EXCEPTION 'Review presence authorization before migration'; END IF;EXECUTE definition;
 END IF;
END $$;
-- Only defaults created from this point gain the listed responsibility grants;
-- assigned/customized profiles remain an explicit owner decision.
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('public.install_supplier_role_profiles(uuid)'::regprocedure);
 definition:=replace(definition,'''orders.support'',''crm.view''','''orders.support'',''messages.view'',''messages.send'',''crm.view''');
 definition:=replace(definition,'ARRAY[''products.view'',''products.catalogue'',''products.create''','ARRAY[''products.view'',''inventory.view'',''inventory.batches'',''products.catalogue'',''products.create''');
 definition:=replace(definition,'ARRAY[''orders.support'',''dashboard.organization'']','ARRAY[''orders.support'',''messages.view'',''messages.send'']');
 EXECUTE definition;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_responsibility_metrics(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb:='[]';n bigint;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'dashboard.view',false);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier business required'; END IF;
 IF has_business_permission(_pharmacy,_branch,'orders.process',false) OR has_business_permission(_pharmacy,_branch,'orders.support',false) OR has_business_permission(_pharmacy,_branch,'quotations.manage',false) THEN
  SELECT count(*) INTO n FROM wholesale_orders o WHERE supplier_id=_pharmacy AND status='quote_requested' AND (_branch IS NULL OR (EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_branch) AND NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id<>_branch)));
  result:=result||jsonb_build_array(jsonb_build_object('key','quote_requests','label','Quotation requests','value',n,'tab',CASE WHEN has_business_permission(_pharmacy,null,'procurement.view',false) THEN 'orders' ELSE 'supplier-operations' END));
  SELECT count(*) INTO n FROM wholesale_orders o WHERE supplier_id=_pharmacy AND status='quoted' AND (_branch IS NULL OR EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_branch));
  result:=result||jsonb_build_array(jsonb_build_object('key','quotes_pending','label','Quotations awaiting customer','value',n,'tab','orders'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'products.catalogue',false) THEN
  SELECT count(*) INTO n FROM products WHERE pharmacy_id=_pharmacy AND is_active;
  result:=result||jsonb_build_array(jsonb_build_object('key','catalogue_products','label','Active catalogue products','value',n,'tab','inventory'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'warehouse.fulfill',false) THEN
  SELECT count(*) INTO n FROM wholesale_order_allocations a JOIN wholesale_orders o ON o.id=a.order_id JOIN inventory_batches b ON b.id=a.source_batch_id WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','preparing') AND a.warehouse_status IN ('pending','picked') AND (_branch IS NULL OR b.branch_id=_branch);
  result:=result||jsonb_build_array(jsonb_build_object('key','packing_lines','label','Batch lines awaiting packing','value',n,'tab','supplier-operations'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'quality.manage',false) THEN
  SELECT count(*) INTO n FROM inventory_batches WHERE pharmacy_id=_pharmacy AND quality_status<>'released' AND (_branch IS NULL OR branch_id=_branch);
  result:=result||jsonb_build_array(jsonb_build_object('key','quality_holds','label','Batches on quality hold','value',n,'tab','supplier-operations'));
  SELECT count(*) INTO n FROM wholesale_order_allocations a JOIN wholesale_orders o ON o.id=a.order_id JOIN inventory_batches b ON b.id=a.source_batch_id WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered') AND a.warehouse_status='packed' AND a.quality_status IN ('pending','blocked') AND (_branch IS NULL OR b.branch_id=_branch);
  result:=result||jsonb_build_array(jsonb_build_object('key','quality_pending','label','Packed lines awaiting quality review','value',n,'tab','supplier-operations'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'dispatch.manage',false) THEN
  SELECT count(DISTINCT o.id) INTO n FROM wholesale_orders o WHERE o.supplier_id=_pharmacy AND o.status IN ('confirmed','preparing') AND EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND (_branch IS NULL OR b.branch_id=_branch)) AND NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND (_branch IS NULL OR b.branch_id=_branch) AND (a.warehouse_status NOT IN ('packed','legacy') OR a.quality_status NOT IN ('approved','legacy') OR b.quality_status<>'released'));
  result:=result||jsonb_build_array(jsonb_build_object('key','ready_dispatch','label','Orders ready for warehouse dispatch','value',n,'tab','supplier-operations'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'deliveries.view',false) THEN
  SELECT count(*) INTO n FROM delivery_jobs j WHERE j.pharmacy_id=_pharmacy AND (_branch IS NULL OR j.pickup_branch_id=_branch) AND j.status NOT IN ('delivered','cancelled','returned','failed') AND can_see_delivery(j.id);
  result:=result||jsonb_build_array(jsonb_build_object('key','active_deliveries','label','Active authorized deliveries','value',n,'tab','deliveries'));
 END IF;
 IF has_business_permission(_pharmacy,_branch,'finance.reconcile',false) THEN
  SELECT count(*) INTO n FROM wholesale_orders o WHERE o.supplier_id=_pharmacy AND o.status='payment_submitted' AND (_branch IS NULL OR (EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_branch) AND NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id<>_branch)));
  result:=result||jsonb_build_array(jsonb_build_object('key','payment_checks','label','Payments awaiting verification','value',n,'tab','orders'));
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_responsibility_metrics(uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'supplier_responsibility_metrics')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='supplier_responsibility_metrics')) WHERE singleton;
