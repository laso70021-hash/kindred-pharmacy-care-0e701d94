CREATE INDEX wholesale_messages_supplier_inbox ON public.wholesale_messages(supplier_id,buyer_pharmacy_id,sender_side,id);
CREATE INDEX wholesale_messages_buyer_inbox ON public.wholesale_messages(buyer_pharmacy_id,supplier_id,sender_side,id);

CREATE FUNCTION public.business_chat_unread(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'procurement.view',false);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 WITH pairs AS (
  SELECT DISTINCT buyer_pharmacy_id buyer,supplier_id supplier,CASE WHEN buyer_pharmacy_id=_pharmacy THEN 'buyer' ELSE 'supplier' END side
  FROM wholesale_messages WHERE buyer_pharmacy_id=_pharmacy OR supplier_id=_pharmacy
 ), counts AS (
  SELECT p.buyer,p.supplier,p.side,count(*)::integer unread FROM pairs p JOIN wholesale_messages m
   ON m.buyer_pharmacy_id=p.buyer AND m.supplier_id=p.supplier AND m.sender_side<>p.side
  WHERE afyadawa_private.business_chat_access(p.buyer,p.supplier,p.side)
   AND NOT EXISTS(SELECT 1 FROM afyadawa_private.business_chat_reads r WHERE r.message_id=m.id AND r.user_id=auth.uid() AND r.side=p.side)
  GROUP BY p.buyer,p.supplier,p.side
 ) SELECT jsonb_build_object('total',coalesce(sum(unread),0),'conversations',coalesce(jsonb_agg(jsonb_build_object('buyerId',buyer,'supplierId',supplier,'side',side,'unread',unread)),'[]'::jsonb)) INTO answer FROM counts;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.business_chat_unread(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.oid='public.business_chat_unread(uuid)'::regprocedure)) WHERE singleton;
