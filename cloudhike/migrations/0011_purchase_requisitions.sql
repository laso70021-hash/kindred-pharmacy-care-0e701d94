-- A requisition is an internal approval record, never an order or stock movement.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN
  RAISE EXCEPTION 'Apply this upgrade to the verified local/development workspace first';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS afyadawa_private.purchase_requisitions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id),
 requested_by uuid NOT NULL REFERENCES auth.users(id),
 request_key uuid NOT NULL,
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','rejected','ordered')),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 200),
 note text NOT NULL DEFAULT '', review_note text NOT NULL DEFAULT '',
 reviewed_by uuid REFERENCES auth.users(id), order_id uuid REFERENCES public.wholesale_orders(id),
 revision integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(requested_by,request_key), CHECK((status='ordered')=(order_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS purchase_requisitions_scope ON afyadawa_private.purchase_requisitions(pharmacy_id,branch_id,created_at DESC);
ALTER TABLE afyadawa_private.purchase_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.purchase_requisitions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.purchase_requisitions FROM PUBLIC;
DROP POLICY IF EXISTS trusted_rpc ON afyadawa_private.purchase_requisitions;
CREATE POLICY trusted_rpc ON afyadawa_private.purchase_requisitions USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');

CREATE OR REPLACE FUNCTION public.purchase_requisition_list(_pharmacy uuid,_branch uuid,_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'products.view',false);
 IF _branch IS NULL OR _offset<0 THEN RAISE EXCEPTION 'Select an assigned branch'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC),'[]') INTO result FROM (
  SELECT q.*,coalesce(p.full_name,'Employee') requester_name FROM afyadawa_private.purchase_requisitions q
  LEFT JOIN profiles p ON p.id=q.requested_by
  WHERE q.pharmacy_id=_pharmacy AND q.branch_id=_branch
   AND (q.requested_by=auth.uid() OR has_business_permission(_pharmacy,_branch,'procurement.manage',false))
  ORDER BY q.created_at DESC,q.id LIMIT 50 OFFSET _offset
 ) r;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.submit_purchase_requisition(_pharmacy uuid,_branch uuid,_items jsonb,_note text,_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result uuid; item jsonb; normalized jsonb:='[]'; existing afyadawa_private.purchase_requisitions; product public.products; recipient uuid;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'products.view',true);
 IF _branch IS NULL OR _key IS NULL OR length(coalesce(_note,''))>2000 OR jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Select a branch and 1–200 products with quantities'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Receiving branch is unavailable'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_items) LOOP
  IF coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,5}$' THEN RAISE EXCEPTION 'Enter whole quantities between 1 and 999999'; END IF;
  SELECT * INTO product FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=_pharmacy AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Requested product is not in this business catalogue'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(normalized) x WHERE x->>'product_id'=product.id::text) THEN RAISE EXCEPTION 'Select each product once'; END IF;
  IF item->>'recommendation_id' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM ai_recommendations WHERE id=(item->>'recommendation_id')::uuid AND pharmacy_id=_pharmacy AND status='pending' AND category='inventory' AND (product_id IS NULL OR product_id=product.id)) THEN RAISE EXCEPTION 'Recommendation is unavailable or belongs to a different product'; END IF;
  normalized:=normalized||jsonb_build_array(jsonb_build_object('product_id',product.id,'name',product.name,'quantity',(item->>'quantity')::integer,'recommendation_id',item->>'recommendation_id'));
 END LOOP;
 -- Serializes retries, including concurrent first submissions.
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_key::text,0));
 SELECT * INTO existing FROM afyadawa_private.purchase_requisitions WHERE requested_by=auth.uid() AND request_key=_key;
 IF FOUND THEN
  IF existing.pharmacy_id<>_pharmacy OR existing.branch_id<>_branch OR existing.items<>normalized OR existing.note<>coalesce(_note,'') THEN RAISE EXCEPTION 'Request key already used for different contents'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN existing.id;
 END IF;
 INSERT INTO afyadawa_private.purchase_requisitions(pharmacy_id,branch_id,requested_by,request_key,items,note) VALUES(_pharmacy,_branch,auth.uid(),_key,normalized,coalesce(_note,'')) RETURNING id INTO result;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'submitted','purchase_requisition',result::text,jsonb_build_object('branch_id',_branch,'items',normalized));
 FOR recipient IN
  SELECT owner_id FROM pharmacies WHERE id=_pharmacy AND owner_id IS NOT NULL
  UNION SELECT m.user_id FROM pharmacy_memberships m JOIN pharmacy_access_roles a ON a.id=m.access_role_id AND a.pharmacy_id=m.pharmacy_id
   WHERE m.pharmacy_id=_pharmacy AND m.is_active AND coalesce(m.employment_status,'active')='active'
   AND CASE WHEN cardinality(m.branch_ids)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=_branch ELSE true END
   AND 'procurement.manage'=ANY(CASE WHEN m.branch_permissions ? _branch::text THEN ARRAY(SELECT jsonb_array_elements_text(m.branch_permissions->_branch::text)) ELSE a.permissions END)
 LOOP
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(recipient,_pharmacy,'order','Stock request awaiting approval','Review the requested products and quantities.', '/pharmacy?id='||_pharmacy||'#purchase-requests');
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.review_purchase_requisition(_id uuid,_revision integer,_approve boolean,_items jsonb,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); r afyadawa_private.purchase_requisitions; item jsonb; normalized jsonb:='[]'; product public.products;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to review stock requests'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO r FROM afyadawa_private.purchase_requisitions WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Stock request is unavailable in your scope'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'procurement.manage',true);
 IF r.requested_by=auth.uid() AND NOT (is_pharmacy_owner(r.pharmacy_id) OR is_platform_admin()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Another authorized approver must review your request'; END IF;
 IF r.revision<>_revision OR r.status NOT IN ('submitted','approved') THEN RAISE EXCEPTION 'Request changed or was already finalized; reload it'; END IF;
 IF _approve IS NULL OR length(coalesce(_note,''))>2000 OR (NOT _approve AND length(trim(coalesce(_note,'')))=0) THEN RAISE EXCEPTION 'Choose approval or rejection and add a review reason, up to 2000 characters'; END IF;
 IF _approve THEN
  IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Choose 1–200 products'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(_items) LOOP
   IF coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,5}$' THEN RAISE EXCEPTION 'Enter whole quantities between 1 and 999999'; END IF;
   SELECT * INTO product FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=r.pharmacy_id AND is_active;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Product is outside this business catalogue'; END IF;
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.items) x WHERE x->>'product_id'=product.id::text) OR EXISTS(SELECT 1 FROM jsonb_array_elements(normalized) x WHERE x->>'product_id'=product.id::text) THEN RAISE EXCEPTION 'Review the existing requested products; select each once'; END IF;
   normalized:=normalized||jsonb_build_array(jsonb_build_object('product_id',product.id,'name',product.name,'quantity',(item->>'quantity')::integer));
  END LOOP;
 ELSE normalized:=r.items; END IF;
 UPDATE afyadawa_private.purchase_requisitions SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,items=normalized,review_note=coalesce(_note,''),reviewed_by=auth.uid(),revision=revision+1,updated_at=now() WHERE id=_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,'purchase_requisition',_id::text,jsonb_build_object('branch_id',r.branch_id,'before',r.items,'after',normalized,'reason',_note));
 INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(r.requested_by,r.pharmacy_id,'order',CASE WHEN _approve THEN 'Stock request approved' ELSE 'Stock request rejected' END,coalesce(nullif(_note,''),'Your stock request was reviewed.'),'/pharmacy?id='||r.pharmacy_id||'#purchase-requests');
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.order_purchase_requisition(_id uuid,_revision integer,_supplier uuid,_items jsonb,_target uuid,_target_revision integer,_key uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); r afyadawa_private.purchase_requisitions; result uuid; mapped jsonb; actual jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to submit an approved request'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO r FROM afyadawa_private.purchase_requisitions WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Stock request is unavailable in your scope'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'procurement.manage',true);
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'prices.buying',false);
 IF r.status='ordered' THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN r.order_id; END IF;
 IF r.status<>'approved' OR r.revision<>_revision THEN RAISE EXCEPTION 'An unchanged, approved request is required'; END IF;
 -- Only exact, unique catalogue identities are mapped automatically. SQL rechecks
 -- quantities and current catalogue visibility; frontend selections are not trusted.
 SELECT jsonb_agg(jsonb_build_object('product_id',q->>'product_id','quantity',(q->>'quantity')::integer) ORDER BY q->>'product_id') INTO actual FROM jsonb_array_elements(r.items) q;
 SELECT jsonb_agg(jsonb_build_object('product_id',c.buyer_stock->>'product_id','quantity',(x->>'quantity')::integer) ORDER BY c.buyer_stock->>'product_id') INTO mapped
 FROM jsonb_array_elements(_items) x JOIN stock_order_catalogue(r.pharmacy_id,r.branch_id) c ON c.product_id=(x->>'product_id')::uuid AND c.supplier_id=_supplier;
 IF mapped IS DISTINCT FROM actual OR jsonb_array_length(_items)<>jsonb_array_length(r.items) THEN RAISE EXCEPTION 'Supplier products and quantities must match the approved request; review any changes first'; END IF;
 result:=submit_restock_order(r.pharmacy_id,_supplier,r.branch_id,_items,r.note,_target,_target_revision,_key);
 UPDATE afyadawa_private.purchase_requisitions SET status='ordered',order_id=result,revision=revision+1,updated_at=now() WHERE id=_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),'ordered','purchase_requisition',_id::text,jsonb_build_object('order_id',result,'branch_id',r.branch_id));
 INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(r.requested_by,r.pharmacy_id,'order','Stock request sent to supplier','Your approved request is linked to a supplier order.','/pharmacy?id='||r.pharmacy_id||'#orders');
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.purchase_requisition_catalogue(_pharmacy uuid,_branch uuid,_search text DEFAULT '',_filter text DEFAULT 'all',_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'products.view',false);
 IF _branch IS NULL OR _offset<0 OR length(_search)>200 OR _filter NOT IN ('all','low','out','recommended') THEN RAISE EXCEPTION 'Invalid catalogue filter or branch'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 WITH suggestions AS (SELECT DISTINCT ON (product_id) product_id,id FROM ai_recommendations WHERE pharmacy_id=_pharmacy AND status='pending' AND category='inventory' AND product_id IS NOT NULL ORDER BY product_id,created_at DESC),
 rows AS (SELECT p.id,p.name,public.transfer_available_qty(p.id,_branch,null) stock,p.min_stock_level minimum,s.id recommendation_id,
  coalesce((SELECT sum(i.quantity) FROM wholesale_order_items i JOIN wholesale_orders o ON o.id=i.order_id JOIN products source ON source.id=i.supplier_product_id
   WHERE o.buyer_pharmacy_id=_pharmacy AND o.branch_id=_branch AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered')
   AND lower(source.name)=lower(p.name) AND lower(coalesce(source.strength,''))=lower(coalesce(p.strength,'')) AND lower(coalesce(source.dosage_form,''))=lower(coalesce(p.dosage_form,''))
   AND lower(coalesce(source.unit_of_measurement,''))=lower(coalesce(p.unit_of_measurement,'')) AND lower(coalesce(source.packaging,''))=lower(coalesce(p.packaging,''))),0)
  +coalesce((SELECT sum(CASE WHEN t.status='approved' THEN i.approved_qty ELSE i.dispatched_qty END) FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id WHERE t.pharmacy_id=_pharmacy AND t.to_branch_id=_branch AND i.product_id=p.id AND t.status IN ('approved','in_transit')),0) incoming
  FROM products p LEFT JOIN suggestions s ON s.product_id=p.id WHERE p.pharmacy_id=_pharmacy AND p.is_active AND (p.name ILIKE '%'||_search||'%' OR coalesce(p.generic_name,'') ILIKE '%'||_search||'%'))
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.name,r.id),'[]') INTO result FROM (SELECT * FROM rows WHERE _filter='all' OR (_filter='out' AND stock=0) OR (_filter='low' AND stock<minimum) OR (_filter='recommended' AND recommendation_id IS NOT NULL) ORDER BY name,id LIMIT 50 OFFSET _offset) r;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.purchase_requisition_catalogue(uuid,uuid,text,text,integer),public.purchase_requisition_list(uuid,uuid,integer),public.submit_purchase_requisition(uuid,uuid,jsonb,text,uuid),public.review_purchase_requisition(uuid,integer,boolean,jsonb,text),public.order_purchase_requisition(uuid,integer,uuid,jsonb,uuid,integer,uuid) FROM PUBLIC;
-- Register only the four authorized RPCs with the native source-grant gate.
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('purchase_requisition_catalogue','purchase_requisition_list','submit_purchase_requisition','review_purchase_requisition','order_purchase_requisition')) ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('purchase_requisition_catalogue','purchase_requisition_list','submit_purchase_requisition','review_purchase_requisition','order_purchase_requisition'))) WHERE singleton;
