DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.can_read_shipment_logo(_path text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result boolean;
BEGIN
 IF auth.uid() IS NULL OR length(_path)>1024 THEN RETURN false; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT EXISTS(SELECT 1 FROM business_documents d JOIN delivery_jobs j ON j.id=d.source_delivery_id JOIN wholesale_orders o ON o.id=j.wholesale_order_id WHERE d.pharmacy_id=j.pharmacy_id AND d.source_order_id=o.id AND d.doc_type IN ('delivery_note','label') AND d.shipping#>>'{supplier,logo_path}'=_path AND split_part(_path,'/',1)=j.pharmacy_id::text AND (
  (j.rider_id=auth.uid() AND is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND can_see_delivery(j.id)) OR
  (has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.view',false) AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.delivery_note',false) AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.label',false)) OR
  (has_business_permission(o.buyer_pharmacy_id,o.branch_id,'documents.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false))
 )) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.can_read_shipment_logo(text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'can_read_shipment_logo')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='can_read_shipment_logo')) WHERE singleton;
