ALTER TABLE public.wholesale_messages ADD COLUMN reply_to uuid REFERENCES public.wholesale_messages(id);
CREATE TABLE afyadawa_private.business_chat_activity(
 buyer_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 supplier_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 side text NOT NULL CHECK(side IN ('buyer','supplier')),client_id uuid NOT NULL,
 typing_until timestamptz NOT NULL,PRIMARY KEY(buyer_id,supplier_id,user_id,side,client_id)
);
CREATE TABLE afyadawa_private.business_chat_reads(
 message_id uuid NOT NULL REFERENCES public.wholesale_messages(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 side text NOT NULL CHECK(side IN ('buyer','supplier')),read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(message_id,user_id,side)
);
REVOKE ALL ON afyadawa_private.business_chat_activity,afyadawa_private.business_chat_reads FROM PUBLIC;

CREATE FUNCTION public.business_chat_snapshot(_buyer uuid,_supplier uuid,_side text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 IF NOT afyadawa_private.business_chat_access(_buyer,_supplier,_side) THEN RAISE EXCEPTION 'Conversation access required' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT jsonb_build_object(
 'online',EXISTS(SELECT 1 FROM afyadawa_private.business_chat_presence p WHERE p.pharmacy_id=CASE WHEN _side='buyer' THEN _supplier ELSE _buyer END AND p.seen_at>clock_timestamp()-interval '90 seconds'),
 'typing',EXISTS(SELECT 1 FROM afyadawa_private.business_chat_activity a WHERE a.buyer_id=_buyer AND a.supplier_id=_supplier AND a.side<>_side AND a.typing_until>clock_timestamp()),
 'messages',coalesce((SELECT jsonb_agg(to_jsonb(m)||jsonb_build_object(
   'seen',EXISTS(SELECT 1 FROM afyadawa_private.business_chat_reads r WHERE r.message_id=m.id AND r.side<>m.sender_side),
   'reply',CASE WHEN parent.id IS NOT NULL THEN jsonb_build_object('id',parent.id,'body',left(parent.body,160),'sender_name',parent.sender_name) END
 ) ORDER BY m.created_at,m.id) FROM (SELECT * FROM wholesale_messages WHERE buyer_pharmacy_id=_buyer AND supplier_id=_supplier ORDER BY created_at DESC,id DESC LIMIT 300) m
 LEFT JOIN wholesale_messages parent ON parent.id=m.reply_to AND parent.buyer_pharmacy_id=_buyer AND parent.supplier_id=_supplier),'[]'::jsonb)) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.update_business_chat_activity(_buyer uuid,_supplier uuid,_side text,_client uuid,_typing boolean DEFAULT false,_seen uuid[] DEFAULT '{}') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF NOT afyadawa_private.business_chat_access(_buyer,_supplier,_side) THEN RAISE EXCEPTION 'Conversation access required' USING ERRCODE='42501'; END IF;
 IF _client IS NULL OR cardinality(_seen)>300 THEN RAISE EXCEPTION 'Valid chat session and up to 300 viewed messages required'; END IF;
 IF _typing AND NOT afyadawa_private.business_chat_access(_buyer,_supplier,_side,true) THEN RAISE EXCEPTION 'Message permission required to type' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF EXISTS(SELECT 1 FROM unnest(_seen) AS seen(message_id) LEFT JOIN wholesale_messages m ON m.id=seen.message_id AND m.buyer_pharmacy_id=_buyer AND m.supplier_id=_supplier WHERE m.id IS NULL) THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO afyadawa_private.business_chat_activity VALUES(_buyer,_supplier,auth.uid(),_side,_client,CASE WHEN _typing THEN clock_timestamp()+interval '8 seconds' ELSE clock_timestamp() END)
 ON CONFLICT(buyer_id,supplier_id,user_id,side,client_id) DO UPDATE SET typing_until=excluded.typing_until;
 INSERT INTO afyadawa_private.business_chat_reads(message_id,user_id,side)
 SELECT m.id,auth.uid(),_side FROM wholesale_messages m WHERE m.id=ANY(_seen) AND m.sender_side<>_side
 ON CONFLICT DO NOTHING;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.send_business_chat_message(_buyer uuid,_supplier uuid,_side text,_body text,_request uuid,_reply uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');previous wholesale_messages;answer uuid;
BEGIN
 IF NOT afyadawa_private.business_chat_access(_buyer,_supplier,_side,true) THEN RAISE EXCEPTION 'Message permission required' USING ERRCODE='42501'; END IF;
 IF _request IS NULL THEN RAISE EXCEPTION 'Message request required'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_request::text,0));
 IF _reply IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wholesale_messages WHERE id=_reply AND buyer_pharmacy_id=_buyer AND supplier_id=_supplier) THEN RAISE EXCEPTION 'Reply must belong to this conversation' USING ERRCODE='42501'; END IF;
 SELECT * INTO previous FROM wholesale_messages WHERE sender_id=auth.uid() AND client_request=_request;
 IF previous.id IS NOT NULL AND previous.reply_to IS DISTINCT FROM _reply THEN RAISE EXCEPTION 'This retry changed its reply target'; END IF;
 answer:=send_business_message(_buyer,_supplier,_side,_body,_request);
 IF previous.id IS NULL THEN UPDATE wholesale_messages SET reply_to=_reply WHERE id=answer; END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.business_chat_snapshot(uuid,uuid,text),public.update_business_chat_activity(uuid,uuid,text,uuid,boolean,uuid[]),public.send_business_chat_message(uuid,uuid,text,text,uuid,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('business_chat_snapshot','update_business_chat_activity','send_business_chat_message'))) WHERE singleton;
