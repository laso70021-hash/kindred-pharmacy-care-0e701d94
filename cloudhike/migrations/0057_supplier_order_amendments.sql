-- Owner-authorized supplier handoff and revisioned, supplier-reviewed changes.
-- This migration is additive; payment, FIFO allocation and receiving retain their existing RPCs.
CREATE TABLE public.wholesale_order_amendments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES public.wholesale_orders(id),
 buyer_pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 supplier_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id),
 base_revision integer NOT NULL,
 items jsonb NOT NULL, previous_items jsonb NOT NULL,
 note text NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','withdrawn')),
 requested_by uuid NOT NULL, reviewed_by uuid, review_note text,
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz
);
CREATE UNIQUE INDEX wholesale_one_pending_amendment ON public.wholesale_order_amendments(order_id) WHERE status='pending';
CREATE INDEX wholesale_amendment_history ON public.wholesale_order_amendments(order_id,created_at);
ALTER TABLE public.wholesale_order_amendments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wholesale_order_amendments FORCE ROW LEVEL SECURITY;
CREATE POLICY trusted_order_amendments ON public.wholesale_order_amendments FOR ALL
 USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON public.wholesale_order_amendments FROM PUBLIC;

CREATE FUNCTION public.submit_procurement_order(_id uuid,_expected_revision integer,_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); r public.procurement_requests; fingerprint text; result jsonb; supplier uuid;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO r FROM public.procurement_requests WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Purchase request not found'; END IF;
 PERFORM afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 IF r.status<>'approved' AND NOT (public.is_pharmacy_owner(r.pharmacy_id) OR public.is_platform_admin()) THEN
  RAISE EXCEPTION 'Staff requests require independent approval before supplier submission' USING ERRCODE='42501';
 END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'revision',_expected_revision)::text,'UTF8')),'hex');
 result:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'submit_order',_id,fingerprint);
 IF result IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result; END IF;
 SELECT * INTO r FROM public.procurement_requests WHERE id=_id FOR UPDATE;
 IF r.revision IS DISTINCT FROM _expected_revision THEN RAISE EXCEPTION 'Purchase request changed. Reload before submitting'; END IF;
 IF r.status NOT IN ('draft','pending_approval','approved') THEN RAISE EXCEPTION 'This purchase request cannot be sent'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.procurement_request_items WHERE request_id=_id) THEN RAISE EXCEPTION 'Choose at least one supplier product'; END IF;
 IF r.status<>'approved' THEN
  IF NOT (public.is_pharmacy_owner(r.pharmacy_id) OR public.is_platform_admin()) THEN RAISE EXCEPTION 'Owner authorization required' USING ERRCODE='42501'; END IF;
  UPDATE public.procurement_requests SET status='approved',approver_id=auth.uid(),revision=revision+1,updated_at=now() WHERE id=_id;
  INSERT INTO public.procurement_request_events(request_id,pharmacy_id,branch_id,actor_id,action,note)
   VALUES(_id,r.pharmacy_id,r.branch_id,auth.uid(),'owner_authorized','Owner authorized submission to the selected suppliers');
 END IF;
 FOR supplier IN SELECT DISTINCT supplier_id FROM public.procurement_request_items WHERE request_id=_id ORDER BY supplier_id LOOP
  PERFORM public.send_procurement_supplier(_id,supplier,gen_random_uuid());
 END LOOP;
 result:=public._procurement_request_json(_id);
 INSERT INTO public.procurement_idempotency(pharmacy_id,request_key,operation,target_id,result,created_by,payload_hash)
  VALUES(r.pharmacy_id,_request,'submit_order',_id,result,auth.uid(),fingerprint);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE FUNCTION afyadawa_private.checked_amendment_items(_supplier uuid,_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE item jsonb; p public.products; result jsonb:='[]'; qty integer;
BEGIN
 IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Choose 1 to 500 products'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pharmacies WHERE id=_supplier AND business_type='supplier' AND public.pharmacy_is_current(id)) THEN RAISE EXCEPTION 'Supplier catalogue unavailable'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_items) LOOP
  IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR item-array['product_id','quantity']<>'{}'::jsonb OR coalesce(item->>'quantity','')!~'^[1-9][0-9]{0,5}$' THEN RAISE EXCEPTION 'Choose products and whole positive quantities; prices are server-owned'; END IF;
  SELECT * INTO p FROM public.products WHERE id=public.try_uuid(item->>'product_id') AND pharmacy_id=_supplier AND is_active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product is outside the chosen supplier catalogue'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(result) x WHERE x->>'product_id'=p.id::text) THEN RAISE EXCEPTION 'Choose each supplier product once'; END IF;
  qty:=(item->>'quantity')::integer;
  result:=result||jsonb_build_array(jsonb_build_object('product_id',p.id,'product_name',p.name||coalesce(' '||nullif(p.strength,''),''),'quantity',qty,'unit_price',p.selling_price,'total_price',qty*p.selling_price));
 END LOOP;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.checked_amendment_items(uuid,jsonb) FROM PUBLIC;

CREATE FUNCTION public.request_wholesale_amendment(_order uuid,_revision integer,_items jsonb,_note text,_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o public.wholesale_orders; fingerprint text; cached jsonb; proposal jsonb; previous jsonb; result jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM public.wholesale_orders WHERE id=_order;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='42501'; END IF;
 PERFORM afyadawa_private.require_procurement_actor(o.buyer_pharmacy_id,o.branch_id);
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('order',_order,'revision',_revision,'items',_items,'note',_note)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(o.buyer_pharmacy_id,_request,'order_amendment',_order,fingerprint);
 IF cached IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN cached; END IF;
 SELECT * INTO o FROM public.wholesale_orders WHERE id=_order FOR UPDATE;
 IF o.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Order changed. Reload before requesting changes'; END IF;
 IF o.status NOT IN ('quote_requested','quoted') THEN RAISE EXCEPTION 'Product changes are available before payment. Contact the supplier for paid or dispatched orders'; END IF;
 IF length(trim(coalesce(_note,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Add a change reason, up to 2000 characters'; END IF;
 IF EXISTS(SELECT 1 FROM public.wholesale_order_amendments WHERE order_id=_order AND status='pending') THEN RAISE EXCEPTION 'An order change is already awaiting review'; END IF;
 proposal:=afyadawa_private.checked_amendment_items(o.supplier_id,_items);
 SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]') INTO previous FROM public.wholesale_order_items i WHERE order_id=_order;
 INSERT INTO public.wholesale_order_amendments(order_id,buyer_pharmacy_id,supplier_id,branch_id,base_revision,items,previous_items,note,requested_by)
  VALUES(o.id,o.buyer_pharmacy_id,o.supplier_id,o.branch_id,o.revision,proposal,previous,trim(_note),auth.uid()) RETURNING to_jsonb(wholesale_order_amendments.*) INTO result;
 INSERT INTO public.procurement_idempotency(pharmacy_id,request_key,operation,target_id,result,created_by,payload_hash)
  VALUES(o.buyer_pharmacy_id,_request,'order_amendment',_order,result,auth.uid(),fingerprint);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE FUNCTION public.review_wholesale_amendment(_id uuid,_decision text,_note text,_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); a public.wholesale_order_amendments; o public.wholesale_orders; fingerprint text; result jsonb; proposal jsonb; item jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO a FROM public.wholesale_order_amendments WHERE id=_id;
 IF NOT FOUND OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Change request not found' USING ERRCODE='42501'; END IF;
 IF _decision='withdraw' THEN PERFORM afyadawa_private.require_procurement_actor(a.buyer_pharmacy_id,a.branch_id);
 ELSE PERFORM public.require_business_permission(a.supplier_id,NULL,'procurement.manage',true);
  IF NOT public.pharmacy_is_current(a.supplier_id) THEN RAISE EXCEPTION 'Current supplier subscription required' USING ERRCODE='42501'; END IF;
 END IF;
 IF _decision IS NULL OR _decision NOT IN ('accept','reject','withdraw') OR length(coalesce(_note,''))>2000 OR (_decision='reject' AND nullif(trim(_note),'') IS NULL) THEN RAISE EXCEPTION 'Choose a valid decision and provide a reason for rejection'; END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'decision',_decision,'note',_note)::text,'UTF8')),'hex');
 result:=afyadawa_private.procurement_cached(a.buyer_pharmacy_id,_request,'review_order_amendment',_id,fingerprint);
 IF result IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result; END IF;
 SELECT * INTO o FROM public.wholesale_orders WHERE id=a.order_id FOR UPDATE;
 SELECT * INTO a FROM public.wholesale_order_amendments WHERE id=_id FOR UPDATE;
 IF a.status<>'pending' THEN RAISE EXCEPTION 'This change request was already reviewed'; END IF;
 IF _decision='accept' AND (o.revision<>a.base_revision OR o.status NOT IN ('quote_requested','quoted')) THEN RAISE EXCEPTION 'Order changed or payment started. Reject this change and reload'; END IF;
 IF _decision='accept' THEN
  SELECT jsonb_agg(jsonb_build_object('product_id',x->>'product_id','quantity',x->'quantity')) INTO proposal FROM jsonb_array_elements(a.items) x;
  proposal:=afyadawa_private.checked_amendment_items(a.supplier_id,proposal);
 ELSE proposal:=a.items; END IF;
 UPDATE public.wholesale_order_amendments SET status=CASE _decision WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected' ELSE 'withdrawn' END,
  items=proposal,reviewed_by=auth.uid(),review_note=_note,reviewed_at=now() WHERE id=_id;
 IF _decision='accept' THEN
  IF EXISTS(SELECT 1 FROM public.wholesale_order_allocations WHERE order_id=o.id) THEN RAISE EXCEPTION 'Reserved stock cannot be amended'; END IF;
  DELETE FROM public.wholesale_order_items WHERE order_id=o.id;
  FOR item IN SELECT value FROM jsonb_array_elements(proposal) LOOP
   INSERT INTO public.wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price)
    VALUES(o.id,(item->>'product_id')::uuid,item->>'product_name',(item->>'quantity')::integer,(item->>'unit_price')::numeric,(item->>'total_price')::numeric);
  END LOOP;
  UPDATE public.wholesale_orders SET status='quote_requested',total_amount=(SELECT sum((x->>'total_price')::numeric) FROM jsonb_array_elements(proposal) x),supplier_note=NULL WHERE id=o.id;
 END IF;
 SELECT to_jsonb(x) INTO result FROM public.wholesale_order_amendments x WHERE id=_id;
 INSERT INTO public.procurement_idempotency(pharmacy_id,request_key,operation,target_id,result,created_by,payload_hash)
  VALUES(a.buyer_pharmacy_id,_request,'review_order_amendment',_id,result,auth.uid(),fingerprint);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE FUNCTION public.wholesale_amendment_snapshot(_pharmacy uuid,_side text,_branch uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _side IS NULL OR _side NOT IN ('buyer','supplier') THEN RAISE EXCEPTION 'Choose the order side'; END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to view orders' USING ERRCODE='42501'; END IF;
 PERFORM public.require_business_permission(_pharmacy,CASE WHEN _side='buyer' THEN _branch ELSE NULL END,'procurement.view',false);
 SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]') INTO result FROM public.wholesale_order_amendments a
 WHERE CASE WHEN _side='buyer' THEN a.buyer_pharmacy_id=_pharmacy AND (_branch IS NULL OR a.branch_id=_branch) AND public.can_access_branch(_pharmacy,a.branch_id) ELSE a.supplier_id=_pharmacy END;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE FUNCTION public.guard_pending_order_amendment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.wholesale_order_amendments WHERE order_id=OLD.id AND status='pending') THEN RAISE EXCEPTION 'Review or withdraw the pending order change before updating this order'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_pending_order_amendment BEFORE UPDATE ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION public.guard_pending_order_amendment();

CREATE FUNCTION public.notify_order_amendment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE recipient record; number text;
BEGIN
 SELECT order_number INTO number FROM public.wholesale_orders WHERE id=NEW.order_id;
 FOR recipient IN SELECT u.user_id,s.pharmacy_id FROM (VALUES(NEW.buyer_pharmacy_id,NEW.branch_id,'prices.buying'::text),(NEW.supplier_id,NULL::uuid,'prices.selling'::text)) s(pharmacy_id,branch_id,price)
 CROSS JOIN LATERAL (SELECT owner_id user_id FROM public.pharmacies WHERE id=s.pharmacy_id UNION SELECT user_id FROM public.pharmacy_memberships WHERE pharmacy_id=s.pharmacy_id) u
 WHERE afyadawa_private.order_recipient(u.user_id,s.pharmacy_id,s.branch_id,s.price) LOOP
  PERFORM public.notify_user(recipient.user_id,recipient.pharmacy_id,'info','Order '||number||' · change '||NEW.status,
   CASE WHEN NEW.status='pending' THEN 'The pharmacy requested product or quantity changes. Review the proposal before continuing.' ELSE 'The order change was '||NEW.status||'. Open the shared order for details.' END,'/pharmacy?id='||recipient.pharmacy_id||'#orders');
 END LOOP;
 INSERT INTO public.wholesale_order_events(order_id,status,actor_id,note) SELECT NEW.order_id,status,auth.uid(),'Change request '||NEW.status||': '||NEW.note FROM public.wholesale_orders WHERE id=NEW.order_id;
 RETURN NEW;
END $$;
CREATE TRIGGER notify_order_amendment AFTER INSERT OR UPDATE OF status ON public.wholesale_order_amendments FOR EACH ROW EXECUTE FUNCTION public.notify_order_amendment();

-- Register only the caller-authenticated RPC surface in the native grant ledger.
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (document->'functions') || (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,
 'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role')))
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('submit_procurement_order','request_wholesale_amendment','review_wholesale_amendment','wholesale_amendment_snapshot'))) WHERE singleton;
REVOKE ALL ON FUNCTION public.submit_procurement_order(uuid,integer,uuid),public.request_wholesale_amendment(uuid,integer,jsonb,text,uuid),public.review_wholesale_amendment(uuid,text,text,uuid),public.wholesale_amendment_snapshot(uuid,text,uuid) FROM PUBLIC;
