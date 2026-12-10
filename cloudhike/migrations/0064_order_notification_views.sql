-- Per-user acknowledgements preserve orders and allow subsequent updates to alert again.
CREATE TABLE afyadawa_private.wholesale_order_views (
 user_id uuid NOT NULL, order_id uuid NOT NULL REFERENCES public.wholesale_orders(id) ON DELETE CASCADE,
 revision bigint NOT NULL, status text NOT NULL, viewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,order_id)
);
REVOKE ALL ON afyadawa_private.wholesale_order_views FROM PUBLIC;

CREATE FUNCTION public.incoming_supplier_order_count(_supplier uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result integer;
BEGIN
 IF auth.uid() IS NULL OR NOT has_business_permission(_supplier,NULL,'procurement.view') OR NOT has_business_permission(_supplier,NULL,'prices.selling') THEN RAISE EXCEPTION 'Order alerts unavailable' USING ERRCODE='42501'; END IF;
 SELECT count(*)::integer INTO result FROM wholesale_orders o
 LEFT JOIN afyadawa_private.wholesale_order_views v ON v.order_id=o.id AND v.user_id=auth.uid()
 WHERE o.supplier_id=_supplier AND o.status NOT IN ('completed','cancelled','rejected')
 AND (v.order_id IS NULL OR v.revision IS DISTINCT FROM o.revision OR v.status IS DISTINCT FROM o.status);
 RETURN result;
END $$;

CREATE FUNCTION public.acknowledge_supplier_orders(_supplier uuid,_orders jsonb DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');o wholesale_orders;
BEGIN
 IF auth.uid() IS NULL OR NOT has_business_permission(_supplier,NULL,'procurement.view') OR NOT has_business_permission(_supplier,NULL,'prices.selling') THEN RAISE EXCEPTION 'Order alerts unavailable' USING ERRCODE='42501'; END IF;
 IF _orders IS NOT NULL AND (jsonb_typeof(_orders)<>'array' OR jsonb_array_length(_orders)>500) THEN RAISE EXCEPTION 'Choose valid order alerts'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _orders IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(_orders) e LEFT JOIN wholesale_orders w ON w.id=(e->>'id')::uuid AND w.supplier_id=_supplier WHERE w.id IS NULL) THEN RAISE EXCEPTION 'Order unavailable' USING ERRCODE='42501'; END IF;
 FOR o IN SELECT w.* FROM wholesale_orders w WHERE w.supplier_id=_supplier
 AND (_orders IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(_orders) e WHERE (e->>'id')::uuid=w.id AND (e->>'revision')::bigint=w.revision AND e->>'status'=w.status))
 ORDER BY w.id FOR SHARE LOOP
  INSERT INTO afyadawa_private.wholesale_order_views(user_id,order_id,revision,status) VALUES(auth.uid(),o.id,o.revision,o.status)
  ON CONFLICT(user_id,order_id) DO UPDATE SET revision=excluded.revision,status=excluded.status,viewed_at=now();
  UPDATE notifications SET read_at=coalesce(read_at,now()) WHERE user_id=auth.uid() AND pharmacy_id=_supplier
   AND (strpos(coalesce(body,''),o.order_number)>0 OR strpos(coalesce(link,''),o.id::text)>0);
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.incoming_supplier_order_count(uuid),public.acknowledge_supplier_orders(uuid,jsonb) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.oid IN ('public.incoming_supplier_order_count(uuid)'::regprocedure,'public.acknowledge_supplier_orders(uuid,jsonb)'::regprocedure))) WHERE singleton;
