DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
ALTER TABLE inventory_batches ADD COLUMN IF NOT EXISTS quality_status text NOT NULL DEFAULT 'released' CHECK(quality_status IN ('released','quarantined','recalled','damaged'));
ALTER TABLE inventory_batches ADD COLUMN IF NOT EXISTS quality_reason text;
ALTER TABLE inventory_batches ADD COLUMN IF NOT EXISTS quality_reviewed_by uuid REFERENCES auth.users(id);
ALTER TABLE inventory_batches ADD COLUMN IF NOT EXISTS quality_reviewed_at timestamptz;
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS source_batch_id uuid REFERENCES inventory_batches(id);
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS warehouse_status text NOT NULL DEFAULT 'pending' CHECK(warehouse_status IN ('pending','picked','packed','legacy'));
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS picked_by uuid REFERENCES auth.users(id);
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS picked_at timestamptz;
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS packed_by uuid REFERENCES auth.users(id);
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS packed_at timestamptz;
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS quality_status text NOT NULL DEFAULT 'pending' CHECK(quality_status IN ('pending','approved','blocked','legacy'));
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS quality_note text;
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS quality_reviewed_by uuid REFERENCES auth.users(id);
ALTER TABLE wholesale_order_allocations ADD COLUMN IF NOT EXISTS quality_reviewed_at timestamptz;
CREATE INDEX IF NOT EXISTS allocations_source_batch ON wholesale_order_allocations(source_batch_id);

DO $$ DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 -- Trace historical allocations only when the movement identifies one actual
 -- source batch. Ambiguous history stays explicitly unlinked for owner review.
 UPDATE wholesale_order_allocations a SET source_batch_id=q.batch_id FROM (
  SELECT a2.id,(array_agg(DISTINCT m.batch_id))[1] batch_id FROM wholesale_order_allocations a2 JOIN wholesale_order_items i ON i.id=a2.item_id JOIN wholesale_orders o ON o.id=a2.order_id
  JOIN stock_movements m ON m.reference_id=o.id AND m.pharmacy_id=o.supplier_id AND m.product_id=i.supplier_product_id AND m.movement_type='wholesale_out'
  JOIN inventory_batches b ON b.id=m.batch_id AND b.batch_number=a2.batch_number AND b.expiry_date=a2.expiry_date
  WHERE a2.source_batch_id IS NULL GROUP BY a2.id HAVING count(DISTINCT m.batch_id)=1
 ) q WHERE a.id=q.id;
 UPDATE wholesale_order_allocations a SET warehouse_status='legacy',quality_status='legacy' FROM wholesale_orders o WHERE o.id=a.order_id AND o.status IN ('dispatched','in_transit','delivered','completed') AND a.warehouse_status='pending' AND a.quality_status='pending';
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
END $$;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_a6bf988a2840abb66882(_pharmacy uuid,_branches uuid[] DEFAULT NULL)
RETURNS TABLE(product_id uuid,branch_id uuid,quantity bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF _branches IS NULL THEN PERFORM require_business_permission(_pharmacy,null,'inventory.organization',false);
 ELSIF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT has_business_permission(_pharmacy,b,'inventory.view',false)) THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
 IF auth.uid() IS NULL OR (NOT user_belongs_to_pharmacy(_pharmacy) AND NOT is_platform_admin()) THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
 IF _branches IS NOT NULL AND EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT can_access_branch(_pharmacy,b)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 RETURN QUERY SELECT r.product_id,r.branch_id,sum(r.quantity)::bigint FROM (
  SELECT i.product_id,t.from_branch_id branch_id,coalesce(i.approved_qty,0)::bigint quantity FROM stock_transfers t JOIN stock_transfer_items i ON i.transfer_id=t.id WHERE t.pharmacy_id=_pharmacy AND t.status='approved'
  UNION ALL SELECT c.product_id,c.branch_id,c.quantity::bigint FROM afyadawa_private.continuity_reservations c JOIN inventory_batches b ON b.id=c.batch_id WHERE c.pharmacy_id=_pharmacy AND c.expiry_date>=current_date AND b.quality_status='released'
 ) r WHERE (_branches IS NULL OR r.branch_id=ANY(_branches)) AND can_access_branch(_pharmacy,r.branch_id) GROUP BY r.product_id,r.branch_id;
END $$;

-- Preserve FIFO, reservation and monetary code; restrict eligible batches and
-- record the actual batch identity on newly created allocations.
DO $$ DECLARE definition text; signature text; BEGIN
 FOREACH signature IN ARRAY ARRAY['afyadawa_auth_impl.source_af74c180c0810788d055(uuid,uuid,uuid)','afyadawa_auth_impl.source_bf538e383d9a5ae5eb5a(uuid,uuid,jsonb,text,numeric,text)','afyadawa_auth_impl.source_ba09caa74d28d3855968(uuid,text,text)','afyadawa_auth_impl.source_2a32017d481c59868faf(uuid,text)'] LOOP
  definition:=pg_get_functiondef(signature::regprocedure);
  IF strpos(definition,'quality_status')=0 THEN
   IF signature LIKE '%source_ba09%' THEN definition:=replace(definition,'b.expiry_date>=current_date','b.expiry_date>=current_date AND b.quality_status=''released''');
   ELSE definition:=replace(definition,'expiry_date>=current_date','expiry_date>=current_date AND quality_status=''released'''); END IF;
   EXECUTE definition;
  END IF;
 END LOOP;
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_ba09caa74d28d3855968(uuid,text,text)'::regprocedure);
 IF strpos(definition,'source_batch_id')=0 THEN
  definition:=replace(definition,'wholesale_order_allocations(order_id,item_id,batch_number,expiry_date,quantity) values(_order,item.id,batch.batch_number,batch.expiry_date,take)','wholesale_order_allocations(order_id,item_id,batch_number,expiry_date,quantity,source_batch_id) values(_order,item.id,batch.batch_number,batch.expiry_date,take,batch.id)');
  IF strpos(definition,'source_batch_id')=0 THEN RAISE EXCEPTION 'Allocation function changed; review its source before migration'; END IF;
  EXECUTE definition;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_813081648bb8f1c38f95(_product uuid,_branch uuid,_exclude uuid DEFAULT NULL)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog SET timezone='Africa/Dar_es_Salaam' AS $$
 SELECT greatest(0,afyadawa_private.transfer_available_without_continuity(_product,_branch,_exclude)-coalesce((SELECT sum(r.quantity)::int FROM afyadawa_private.continuity_reservations r JOIN public.inventory_batches b ON b.id=r.batch_id WHERE r.product_id=_product AND r.branch_id=_branch AND r.expiry_date>=current_date AND b.quality_status='released'),0))
$$;
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_a2f4992a021a2a2b6480()'::regprocedure);
 IF strpos(definition,'transfer_available_qty')=0 THEN
  definition:=replace(definition,'COALESCE((SELECT sum(b.quantity) FROM public.inventory_batches b WHERE b.product_id = p.id AND b.quantity > 0 AND b.expiry_date >= current_date),0)','COALESCE((SELECT sum(public.transfer_available_qty(p.id,sb.id,null)) FROM public.branches sb WHERE sb.pharmacy_id=p.pharmacy_id AND sb.is_active),0)');
  IF strpos(definition,'transfer_available_qty')=0 THEN RAISE EXCEPTION 'Review supplier catalogue availability before migration'; END IF;
  EXECUTE definition;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.quality_stock_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.quantity<OLD.quantity AND OLD.quality_status<>'released' THEN RAISE EXCEPTION USING ERRCODE='PST01',MESSAGE='This batch has a quality hold. It cannot be sold, dispatched or reduced through an ordinary stock operation.'; END IF;
 IF NEW.quality_status IS DISTINCT FROM OLD.quality_status AND current_setting('afyadawa.quality_review',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Use the authorized quality review workflow'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS quality_stock_guard ON inventory_batches;
CREATE TRIGGER quality_stock_guard BEFORE UPDATE OF quantity,quality_status ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.quality_stock_guard();

CREATE OR REPLACE FUNCTION afyadawa_private.fulfillment_dispatch_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('dispatched','in_transit','delivered','completed') THEN
  PERFORM 1 FROM wholesale_order_allocations WHERE order_id=NEW.id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM inventory_batches WHERE id IN (SELECT source_batch_id FROM wholesale_order_allocations WHERE order_id=NEW.id) ORDER BY id FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations WHERE order_id=NEW.id) OR EXISTS(
   SELECT 1 FROM wholesale_order_allocations a LEFT JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=NEW.id
    AND (a.warehouse_status NOT IN ('packed','legacy') OR a.quality_status NOT IN ('approved','legacy') OR coalesce(b.quality_status,'released')<>'released' OR a.expiry_date IS NULL OR a.expiry_date<current_date)
  ) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Packing and quality checks must be completed before dispatch or receipt; resolve held or expired products first'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS fulfillment_dispatch_guard ON wholesale_orders;
CREATE TRIGGER fulfillment_dispatch_guard BEFORE UPDATE OF status ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.fulfillment_dispatch_guard();

CREATE OR REPLACE FUNCTION public.review_supplier_allocation(_allocation uuid,_action text,_note text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); a wholesale_order_allocations; o wholesale_orders; b inventory_batches; permission text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to record fulfillment checks'; END IF;
 IF coalesce(_action,'') NOT IN ('pick','pack','approve_quality','block_quality') OR length(coalesce(_note,''))>2000 THEN RAISE EXCEPTION 'Invalid fulfillment action or note'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO a FROM wholesale_order_allocations WHERE id=_allocation;
 SELECT * INTO o FROM wholesale_orders WHERE id=a.order_id FOR UPDATE;
 SELECT * INTO a FROM wholesale_order_allocations WHERE id=_allocation FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=a.source_batch_id FOR UPDATE;
 IF o.id IS NULL OR b.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A verified source batch is required; ask the owner to review historical allocations'; END IF;
 permission:=CASE WHEN _action IN ('pick','pack') THEN 'warehouse.fulfill' ELSE 'quality.manage' END;
 PERFORM require_business_permission(o.supplier_id,b.branch_id,permission,true);
 IF (_action IN ('pick','pack') AND o.status NOT IN ('confirmed','preparing')) OR (_action IN ('approve_quality','block_quality') AND o.status NOT IN ('confirmed','preparing','dispatched','in_transit','delivered')) THEN RAISE EXCEPTION 'This order is not open for this fulfillment or quality check'; END IF;
 IF _action<>'block_quality' AND (b.quality_status<>'released' OR a.expiry_date IS NULL OR a.expiry_date<current_date) THEN RAISE EXCEPTION 'The source batch is held, expired or missing expiry; resolve its quality status first'; END IF;
 IF _action='pick' THEN
  IF a.warehouse_status IN ('picked','packed') THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN; END IF;
  UPDATE wholesale_order_allocations SET warehouse_status='picked',picked_by=auth.uid(),picked_at=now() WHERE id=_allocation;
 ELSIF _action='pack' THEN
  IF a.warehouse_status='packed' THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN; END IF;
  IF a.warehouse_status<>'picked' THEN RAISE EXCEPTION 'Verify picking before packing'; END IF;
  UPDATE wholesale_order_allocations SET warehouse_status='packed',packed_by=auth.uid(),packed_at=now() WHERE id=_allocation;
 ELSE
  IF length(trim(coalesce(_note,'')))=0 THEN RAISE EXCEPTION 'Record the quality review findings'; END IF;
  IF _action='approve_quality' AND a.warehouse_status NOT IN ('packed','legacy') THEN RAISE EXCEPTION 'Packing must be checked before quality approval'; END IF;
  IF _action='approve_quality' AND a.packed_by=auth.uid() AND NOT (is_pharmacy_owner(o.supplier_id) OR is_platform_admin()) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='A different authorized reviewer must approve packed goods'; END IF;
  UPDATE wholesale_order_allocations SET quality_status=CASE WHEN _action='approve_quality' THEN 'approved' ELSE 'blocked' END,quality_note=_note,quality_reviewed_by=auth.uid(),quality_reviewed_at=now() WHERE id=_allocation;
 END IF;
 IF o.status='confirmed' AND NOT EXISTS(SELECT 1 FROM wholesale_order_allocations WHERE order_id=o.id AND warehouse_status='pending') THEN UPDATE wholesale_orders SET status='preparing' WHERE id=o.id; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(o.supplier_id,auth.uid(),_action,'wholesale_allocation',a.id::text,jsonb_build_object('order_id',o.id,'branch_id',b.branch_id,'batch_id',b.id,'quantity',a.quantity,'note',_note));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.review_batch_quality(_batch uuid,_status text,_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); quality_prior text:=coalesce(current_setting('afyadawa.quality_review',true),'off'); b inventory_batches; notice record;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to review batch quality'; END IF;
 IF coalesce(_status,'') NOT IN ('released','quarantined','recalled','damaged') OR length(trim(coalesce(_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Choose a quality status and record the review reason'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO b FROM inventory_batches WHERE id=_batch;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Batch is unavailable in your assigned scope'; END IF;
 PERFORM require_business_permission(b.pharmacy_id,b.branch_id,'quality.manage',true);
 PERFORM 1 FROM wholesale_orders WHERE id IN (SELECT order_id FROM wholesale_order_allocations WHERE source_batch_id=_batch) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch FOR UPDATE;
 IF _status='released' AND (b.expiry_date IS NULL OR b.expiry_date<current_date) THEN RAISE EXCEPTION 'Stock without a valid future expiry cannot be released for sale'; END IF;
 PERFORM set_config('afyadawa.quality_review','on',true);
 UPDATE inventory_batches SET quality_status=_status,quality_reason=_reason,quality_reviewed_by=auth.uid(),quality_reviewed_at=now() WHERE id=_batch;
 IF _status<>'released' THEN
  UPDATE wholesale_order_allocations a SET quality_status='blocked',quality_note=_reason,quality_reviewed_by=auth.uid(),quality_reviewed_at=now() FROM wholesale_orders o WHERE a.source_batch_id=_batch AND o.id=a.order_id AND o.status NOT IN ('completed','rejected','cancelled');
  INSERT INTO afyadawa_private.continuity_pauses(user_id,branch_id) SELECT user_id,branch_id FROM afyadawa_private.continuity_certificates WHERE pharmacy_id=b.pharmacy_id AND branch_id=b.branch_id AND NOT closed ON CONFLICT DO NOTHING;
  UPDATE afyadawa_private.continuity_certificates SET closed=true WHERE pharmacy_id=b.pharmacy_id AND branch_id=b.branch_id AND NOT closed;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(b.pharmacy_id,auth.uid(),'batch_quality_review','inventory_batch',b.id::text,jsonb_build_object('branch_id',b.branch_id,'before',b.quality_status,'after',_status,'reason',_reason));
 FOR notice IN SELECT owner_id user_id,id pharmacy_id,'supplier-operations' destination FROM pharmacies WHERE id=b.pharmacy_id AND owner_id IS NOT NULL UNION SELECT p.owner_id,p.id,'resolution-center' FROM wholesale_order_allocations a JOIN wholesale_orders o ON o.id=a.order_id JOIN pharmacies p ON p.id=o.buyer_pharmacy_id WHERE a.source_batch_id=b.id AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') AND p.owner_id IS NOT NULL LOOP
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(notice.user_id,notice.pharmacy_id,'inventory','Batch quality status updated','Batch '||b.batch_number||' · '||(SELECT name FROM products WHERE id=b.product_id)||' is now '||_status||'. Review affected stock and orders. Reason: '||_reason,'/pharmacy?id='||notice.pharmacy_id||'#'||notice.destination);
 END LOOP;
 PERFORM set_config('afyadawa.quality_review',quality_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.quality_review',quality_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
CREATE OR REPLACE FUNCTION public.supplier_quality_batches(_pharmacy uuid,_branch uuid DEFAULT NULL,_search text DEFAULT '',_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'quality.manage',false);
 IF _offset<0 OR length(_search)>200 THEN RAISE EXCEPTION 'Invalid quality search'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.expiry_date,r.id),'[]') INTO result FROM (
  SELECT b.id,b.product_id,p.name product_name,b.branch_id,br.name branch_name,b.batch_number,b.expiry_date,b.quantity,b.quality_status,b.quality_reason,b.quality_reviewed_at
  FROM inventory_batches b JOIN products p ON p.id=b.product_id AND p.pharmacy_id=b.pharmacy_id JOIN branches br ON br.id=b.branch_id AND br.pharmacy_id=b.pharmacy_id
  WHERE b.pharmacy_id=_pharmacy AND (_branch IS NULL OR b.branch_id=_branch) AND (p.name ILIKE '%'||_search||'%' OR b.batch_number ILIKE '%'||_search||'%')
  ORDER BY b.expiry_date,b.id LIMIT 50 OFFSET _offset
 ) r;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
-- Extend the existing operational projection after adding the allocation fields.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.supplier_operational_orders(uuid,uuid,text,integer)'::regprocedure);
 IF strpos(definition,'warehouse_status')=0 THEN
  definition:=replace(definition,'''quantity'',a.quantity)', '''quantity'',a.quantity,''source_batch_id'',a.source_batch_id,''warehouse_status'',a.warehouse_status,''quality_status'',a.quality_status,''quality_note'',a.quality_note,''source_quality_status'',(SELECT quality_status FROM inventory_batches WHERE id=a.source_batch_id),''can_fulfill'',has_business_permission(o.supplier_id,(SELECT branch_id FROM inventory_batches WHERE id=a.source_batch_id),''warehouse.fulfill'',true),''can_review_quality'',has_business_permission(o.supplier_id,(SELECT branch_id FROM inventory_batches WHERE id=a.source_batch_id),''quality.manage'',true))');
  IF strpos(definition,'warehouse_status')=0 THEN RAISE EXCEPTION 'Review operational allocation projection before migration'; END IF;
  EXECUTE definition;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.review_supplier_allocation(uuid,text,text),public.review_batch_quality(uuid,text,text),public.supplier_quality_batches(uuid,uuid,text,integer) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('review_supplier_allocation','review_batch_quality','supplier_quality_batches','supplier_operational_orders'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('review_supplier_allocation','review_batch_quality','supplier_quality_batches','supplier_operational_orders'))) WHERE singleton;
