-- A delegated cashier may confirm the existing shared order. Never create a
-- second POS sale, allocation, invoice or buyer receipt for that order.
CREATE TABLE afyadawa_private.supplier_pos_checkouts(
 order_id uuid PRIMARY KEY REFERENCES public.wholesale_orders,
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies,
 branch_id uuid NOT NULL REFERENCES public.branches, actor_id uuid NOT NULL REFERENCES auth.users,
 request_id uuid NOT NULL, revision integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(pharmacy_id,request_id)
);
ALTER TABLE afyadawa_private.supplier_pos_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.supplier_pos_checkouts FROM PUBLIC;

-- Existing finance permission and independent-review checks remain authoritative.
CREATE FUNCTION public.checkout_supplier_pos_order(_supplier uuid,_warehouse uuid,_order uuid,_revision integer,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');o wholesale_orders;c afyadawa_private.supplier_pos_checkouts;BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _request IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type='supplier') OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_warehouse AND pharmacy_id=_supplier AND is_active) OR NOT can_access_branch(_supplier,_warehouse) THEN RAISE EXCEPTION 'Choose an authorized supplier warehouse' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_supplier,NULL,'procurement.manage',true);
 PERFORM require_business_permission(_supplier,NULL,'sales.pos',true);
 PERFORM require_business_permission(_supplier,NULL,'sales.payments',true);PERFORM require_business_permission(_supplier,NULL,'finance.reconcile',true);
 PERFORM require_business_permission(_supplier,NULL,'prices.selling',false);
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||_supplier::text,481));
 SELECT * INTO c FROM afyadawa_private.supplier_pos_checkouts WHERE pharmacy_id=_supplier AND request_id=_request;
 IF FOUND AND (c.order_id<>_order OR c.branch_id<>_warehouse OR c.revision<>_revision OR c.actor_id<>auth.uid()) THEN RAISE EXCEPTION 'Checkout retry differs from its original order'; END IF;
 SELECT * INTO o FROM wholesale_orders WHERE id=_order AND supplier_id=_supplier FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Customer order unavailable' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM afyadawa_private.supplier_pos_checkouts WHERE order_id=o.id) THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN o.id; END IF;
 IF o.revision IS DISTINCT FROM _revision OR o.status<>'payment_submitted' OR o.supplier_customer_id IS NOT NULL THEN RAISE EXCEPTION 'Reload this order; only customer-submitted payment proofs can be confirmed here'; END IF;
 PERFORM afyadawa_private.supplier_sale_shift(_supplier,_warehouse);
 PERFORM review_wholesale_order(o.id,'accept','Payment proof confirmed through supplier POS; original order retained');
 INSERT INTO afyadawa_private.supplier_pos_checkouts VALUES(o.id,_supplier,_warehouse,auth.uid(),_request,_revision,now());
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_supplier,auth.uid(),'supplier_pos_order_confirmed','wholesale_order',o.id::text,jsonb_build_object('warehouse',_warehouse,'request',_request));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN o.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.checkout_supplier_pos_order(uuid,uuid,uuid,integer,uuid) FROM PUBLIC;
CREATE FUNCTION public.supplier_pos_customers(_supplier uuid,_warehouse uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.require_supplier_sales(_supplier,_warehouse,true);
 PERFORM require_business_permission(_supplier,_warehouse,'sales.pos',true);PERFORM require_business_permission(_supplier,NULL,'crm.view',false);
 IF NOT can_access_branch(_supplier,_warehouse) THEN RAISE EXCEPTION 'Warehouse access denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',full_name,'phone',phone,'address',address,'connected',connected_pharmacy_id IS NOT NULL) ORDER BY full_name),'[]') INTO result FROM customers WHERE pharmacy_id=_supplier AND is_active;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_pos_customers(uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('checkout_supplier_pos_order','supplier_pos_customers'))) WHERE singleton;
