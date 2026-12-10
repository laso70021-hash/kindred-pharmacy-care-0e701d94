-- Order responsibility and per-user popup dismissal do not change order/payment/stock state.
CREATE TABLE afyadawa_private.supplier_pos_order_assignments (
 order_id uuid PRIMARY KEY REFERENCES public.wholesale_orders(id) ON DELETE CASCADE,
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 assigned_by uuid NOT NULL REFERENCES auth.users(id),
 assigned_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE afyadawa_private.supplier_pos_order_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.supplier_pos_order_assignments FROM PUBLIC;

CREATE FUNCTION public.supplier_pos_order_inbox(_supplier uuid,_warehouse uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb; active boolean; BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM require_business_permission(_supplier,NULL,'procurement.view',false);
 PERFORM require_business_permission(_supplier,NULL,'prices.selling',false);
 PERFORM require_business_permission(_supplier,_warehouse,'sales.pos',false);
 IF _warehouse IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type='supplier') OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_warehouse AND pharmacy_id=_supplier AND is_active) OR NOT can_access_branch(_supplier,_warehouse) THEN RAISE EXCEPTION 'Supplier warehouse unavailable' USING ERRCODE='42501'; END IF;
 active:=EXISTS(SELECT 1 FROM employee_shifts WHERE pharmacy_id=_supplier AND branch_id=_warehouse AND user_id=auth.uid() AND status='active' AND ended_at IS NULL);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'revision',o.revision,'status',o.status,
  'assigned_to',a.user_id,'eligible',CASE WHEN a.order_id IS NOT NULL THEN a.user_id=auth.uid() AND a.branch_id=_warehouse ELSE active END,
  'opened',v.order_id IS NOT NULL AND v.revision=o.revision AND v.status=o.status) ORDER BY o.created_at),'[]') INTO result
 FROM wholesale_orders o LEFT JOIN afyadawa_private.supplier_pos_order_assignments a ON a.order_id=o.id
 LEFT JOIN afyadawa_private.wholesale_order_views v ON v.order_id=o.id AND v.user_id=auth.uid()
 WHERE o.supplier_id=_supplier AND o.supplier_customer_id IS NULL AND o.status IN ('quote_requested','quoted','payment_submitted');
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.supplier_pos_order_handlers(_supplier uuid,_warehouse uuid,_order uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM require_business_permission(_supplier,NULL,'procurement.manage',true);
 IF NOT EXISTS(SELECT 1 FROM wholesale_orders WHERE id=_order AND supplier_id=_supplier) OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_warehouse AND pharmacy_id=_supplier AND is_active) OR NOT can_access_branch(_supplier,_warehouse) THEN RAISE EXCEPTION 'Supplier order or warehouse unavailable' USING ERRCODE='42501';END IF;
 SELECT jsonb_build_object('assigned_to',(SELECT user_id FROM afyadawa_private.supplier_pos_order_assignments WHERE order_id=_order AND branch_id=_warehouse),
 'staff',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(p.full_name,'Staff member')) ORDER BY p.full_name)
 FROM pharmacy_memberships m LEFT JOIN profiles p ON p.id=m.user_id WHERE m.pharmacy_id=_supplier AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND (CASE WHEN cardinality(m.branch_ids)>0 THEN _warehouse=ANY(m.branch_ids) ELSE m.branch_id IS NULL OR m.branch_id=_warehouse END)), '[]')) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.assign_supplier_pos_order(_supplier uuid,_warehouse uuid,_order uuid,_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM require_business_permission(_supplier,NULL,'procurement.manage',true);
 IF NOT EXISTS(SELECT 1 FROM wholesale_orders WHERE id=_order AND supplier_id=_supplier AND supplier_customer_id IS NULL AND status IN ('quote_requested','quoted','payment_submitted') FOR UPDATE)
 OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_warehouse AND pharmacy_id=_supplier AND is_active) OR NOT can_access_branch(_supplier,_warehouse) THEN RAISE EXCEPTION 'Choose an incoming sales order and authorized warehouse' USING ERRCODE='42501';END IF;
 IF _user IS NULL THEN DELETE FROM afyadawa_private.supplier_pos_order_assignments WHERE order_id=_order;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_supplier AND m.user_id=_user AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
   AND (CASE WHEN cardinality(m.branch_ids)>0 THEN _warehouse=ANY(m.branch_ids) ELSE m.branch_id IS NULL OR m.branch_id=_warehouse END)) THEN RAISE EXCEPTION 'Choose active staff assigned to this warehouse' USING ERRCODE='42501';END IF;
  IF NOT EXISTS(SELECT 1 FROM afyadawa_private.supplier_pos_order_assignments WHERE order_id=_order AND user_id=_user AND branch_id=_warehouse) THEN
   DELETE FROM afyadawa_private.wholesale_order_views WHERE order_id=_order AND user_id=_user;
  END IF;
  INSERT INTO afyadawa_private.supplier_pos_order_assignments VALUES(_order,_supplier,_warehouse,_user,auth.uid(),now())
  ON CONFLICT(order_id) DO UPDATE SET branch_id=excluded.branch_id,user_id=excluded.user_id,assigned_by=excluded.assigned_by,assigned_at=excluded.assigned_at;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_supplier,auth.uid(),'pos_order_assignment','wholesale_order',_order::text,jsonb_build_object('staff',_user,'warehouse',_warehouse));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.supplier_pos_order_inbox(uuid,uuid),public.supplier_pos_order_handlers(uuid,uuid,uuid),public.assign_supplier_pos_order(uuid,uuid,uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_pos_order_inbox','supplier_pos_order_handlers','assign_supplier_pos_order'))) WHERE singleton;
