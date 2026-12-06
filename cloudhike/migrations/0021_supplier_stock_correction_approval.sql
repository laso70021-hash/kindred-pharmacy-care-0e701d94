DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE TABLE IF NOT EXISTS afyadawa_private.inventory_adjustment_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),branch_id uuid NOT NULL REFERENCES branches(id),batch_id uuid NOT NULL REFERENCES inventory_batches(id),
 previous_quantity integer NOT NULL CHECK(previous_quantity>=0),counted_quantity integer NOT NULL CHECK(counted_quantity>=0),reason text NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 2000),
 requested_by uuid NOT NULL REFERENCES auth.users(id),request_key uuid NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 reviewed_by uuid REFERENCES auth.users(id),review_note text,reviewed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(pharmacy_id,requested_by,request_key));
ALTER TABLE afyadawa_private.inventory_adjustment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.inventory_adjustment_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS server_only ON afyadawa_private.inventory_adjustment_requests;
CREATE POLICY server_only ON afyadawa_private.inventory_adjustment_requests FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
CREATE INDEX IF NOT EXISTS inventory_adjustment_review_scope ON afyadawa_private.inventory_adjustment_requests(pharmacy_id,branch_id,status,created_at DESC);
REVOKE ALL ON afyadawa_private.inventory_adjustment_requests FROM PUBLIC;
CREATE OR REPLACE FUNCTION afyadawa_private.approved_stock_correction(_pharmacy uuid,_batch uuid,_quantity integer) RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT current_setting('afyadawa.rpc_definer',true)='on' AND EXISTS(SELECT 1 FROM afyadawa_private.inventory_adjustment_requests r WHERE r.id=nullif(current_setting('afyadawa.stock_correction',true),'')::uuid AND r.pharmacy_id=_pharmacy AND r.batch_id=_batch AND r.counted_quantity=_quantity AND r.status='approved' AND r.reviewed_by=auth.uid())
$$;
REVOKE ALL ON FUNCTION afyadawa_private.approved_stock_correction(uuid,uuid,integer) FROM PUBLIC;
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_08962093281c8ce6600d(uuid,uuid,integer,text)'::regprocedure);
 IF strpos(definition,'supplier_correction_approval')=0 THEN
  definition:=replace(definition,'PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy),''inventory.adjust'',true);',
  '/* supplier_correction_approval */ IF EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type=''supplier'') AND NOT(is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR afyadawa_private.approved_stock_correction(_pharmacy,_batch,_quantity)) THEN RAISE EXCEPTION ''Submit a stock correction for independent owner or delegated approval'' USING ERRCODE=''42501''; END IF;
  IF NOT afyadawa_private.approved_stock_correction(_pharmacy,_batch,_quantity) THEN PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy),''inventory.adjust'',true); END IF;');
  definition:=replace(definition,'IF NOT public.can_write_pharmacy(_pharmacy,ARRAY[''manager'',''inventory_manager'',''pharmacist'']::user_role[]) THEN','IF NOT(afyadawa_private.approved_stock_correction(_pharmacy,_batch,_quantity) OR public.can_write_pharmacy(_pharmacy,ARRAY[''manager'',''inventory_manager'',''pharmacist'']::user_role[])) THEN');
  IF strpos(definition,'supplier_correction_approval')=0 THEN RAISE EXCEPTION 'Review stock correction definition before migration'; END IF;EXECUTE definition;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.request_supplier_stock_correction(_batch uuid,_quantity integer,_reason text,_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');b inventory_batches;r afyadawa_private.inventory_adjustment_requests;notice record;
BEGIN
 IF auth.uid() IS NULL OR _quantity IS NULL OR _quantity<0 OR _key IS NULL OR length(trim(coalesce(_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'A counted quantity and correction reason are required'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO b FROM inventory_batches WHERE id=_batch;
 IF b.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Batch unavailable'; END IF;
 PERFORM require_business_permission(b.pharmacy_id,b.branch_id,'inventory.adjust',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=b.pharmacy_id AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier stock correction workflow required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(b.pharmacy_id::text||auth.uid()::text||_key::text,0));
 SELECT * INTO r FROM afyadawa_private.inventory_adjustment_requests WHERE pharmacy_id=b.pharmacy_id AND requested_by=auth.uid() AND request_key=_key;
 IF r.id IS NOT NULL THEN
  IF r.batch_id<>b.id OR r.counted_quantity<>_quantity OR r.reason<>trim(_reason) THEN RAISE EXCEPTION 'This correction request key already has different details'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN r.id;
 END IF;
 IF b.quantity=_quantity THEN RAISE EXCEPTION 'The counted quantity matches the current batch; no correction is needed'; END IF;
 INSERT INTO afyadawa_private.inventory_adjustment_requests(pharmacy_id,branch_id,batch_id,previous_quantity,counted_quantity,reason,requested_by,request_key) VALUES(b.pharmacy_id,b.branch_id,b.id,b.quantity,_quantity,trim(_reason),auth.uid(),_key) RETURNING * INTO r;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(b.pharmacy_id,auth.uid(),'stock_correction_requested','inventory_adjustment_request',r.id::text,to_jsonb(r));
 FOR notice IN SELECT owner_id user_id FROM pharmacies WHERE id=b.pharmacy_id AND owner_id IS NOT NULL UNION SELECT m.user_id FROM pharmacy_memberships m JOIN pharmacy_access_roles a ON a.id=m.access_role_id AND a.pharmacy_id=m.pharmacy_id WHERE m.pharmacy_id=b.pharmacy_id AND m.is_active AND m.employment_status='active' AND coalesce(m.branch_permissions->b.branch_id::text,to_jsonb(a.permissions)) ? 'inventory.approve_adjustment' AND CASE WHEN cardinality(m.branch_ids)>0 THEN b.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=b.branch_id ELSE true END
 LOOP
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(notice.user_id,b.pharmacy_id,'inventory','Stock correction needs review','Review the batch count and reason before approving.','/pharmacy?id='||b.pharmacy_id||'#inventory');
 END LOOP;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN r.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.review_supplier_stock_correction(_id uuid,_approve boolean,_note text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');context_prior text:=coalesce(current_setting('afyadawa.stock_correction',true),'');r afyadawa_private.inventory_adjustment_requests;b inventory_batches;
BEGIN
 IF auth.uid() IS NULL OR _approve IS NULL OR length(coalesce(_note,''))>2000 OR (NOT _approve AND trim(coalesce(_note,''))='') THEN RAISE EXCEPTION 'Choose a review decision and explain any rejection'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO r FROM afyadawa_private.inventory_adjustment_requests WHERE id=_id FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Stock correction request unavailable'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,'inventory.approve_adjustment',true);
 IF r.requested_by=auth.uid() AND NOT(is_pharmacy_owner(r.pharmacy_id) OR is_platform_admin()) THEN RAISE EXCEPTION 'A different authorized reviewer must approve your stock correction'; END IF;
 IF r.status<>'pending' THEN IF (r.status='approved')=_approve THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;RAISE EXCEPTION 'This correction already has a different decision'; END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=r.batch_id;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;SELECT * INTO b FROM inventory_batches WHERE id=r.batch_id FOR UPDATE;
 IF _approve AND b.quantity<>r.previous_quantity THEN RAISE EXCEPTION 'Stock changed after this count. Reject it and request a fresh verified count'; END IF;
 IF _approve AND b.expiry_date>=current_date AND b.quality_status='released' AND b.quantity>r.counted_quantity AND transfer_available_qty(b.product_id,b.branch_id,null)<b.quantity-r.counted_quantity THEN RAISE EXCEPTION 'This correction would consume reserved stock. Resolve its reservations first'; END IF;
 UPDATE afyadawa_private.inventory_adjustment_requests SET status=CASE WHEN _approve THEN 'approved' ELSE 'rejected' END,reviewed_by=auth.uid(),reviewed_at=now(),review_note=_note WHERE id=r.id;
 IF _approve THEN
  PERFORM set_config('afyadawa.stock_correction',r.id::text,true);
  PERFORM correct_batch_stock(r.pharmacy_id,r.batch_id,r.counted_quantity,'Approved correction '||r.id||' · '||r.reason||' · '||_note);
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),CASE WHEN _approve THEN 'stock_correction_approved' ELSE 'stock_correction_rejected' END,'inventory_adjustment_request',r.id::text,jsonb_build_object('before_quantity',r.previous_quantity,'after_quantity',CASE WHEN _approve THEN r.counted_quantity ELSE b.quantity END,'requester',r.requested_by,'note',_note));
 INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(r.requested_by,r.pharmacy_id,'inventory','Stock correction reviewed',CASE WHEN _approve THEN 'Your correction was approved and recorded once.' ELSE 'Your correction was rejected. '||_note END,'/pharmacy?id='||r.pharmacy_id||'#inventory');
 PERFORM set_config('afyadawa.stock_correction',context_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.stock_correction',context_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_stock_corrections(_pharmacy uuid,_branch uuid DEFAULT NULL,_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 IF _offset<0 OR NOT(has_business_permission(_pharmacy,_branch,'inventory.adjust',false) OR has_business_permission(_pharmacy,_branch,'inventory.approve_adjustment',false)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Assigned inventory correction permission required'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]') INTO result FROM (SELECT r.*,p.name product_name,b.batch_number,pr.full_name requester_name,has_business_permission(r.pharmacy_id,r.branch_id,'inventory.approve_adjustment',true) AND (r.requested_by<>auth.uid() OR is_pharmacy_owner(r.pharmacy_id) OR is_platform_admin()) can_review FROM afyadawa_private.inventory_adjustment_requests r JOIN inventory_batches b ON b.id=r.batch_id JOIN products p ON p.id=b.product_id LEFT JOIN profiles pr ON pr.id=r.requested_by WHERE r.pharmacy_id=_pharmacy AND (_branch IS NULL OR r.branch_id=_branch) AND can_access_branch(_pharmacy,r.branch_id) AND (r.requested_by=auth.uid() OR has_business_permission(r.pharmacy_id,r.branch_id,'inventory.approve_adjustment',false)) ORDER BY r.created_at DESC LIMIT 50 OFFSET _offset)x;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.request_supplier_stock_correction(uuid,integer,text,uuid),public.review_supplier_stock_correction(uuid,boolean,text),public.supplier_stock_corrections(uuid,uuid,integer) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('request_supplier_stock_correction','review_supplier_stock_correction','supplier_stock_corrections'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('request_supplier_stock_correction','review_supplier_stock_correction','supplier_stock_corrections'))) WHERE singleton;

