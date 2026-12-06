DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF;
 IF EXISTS(SELECT 1 FROM delivery_jobs WHERE wholesale_order_id IS NOT NULL AND status NOT IN ('cancelled','failed','returned') GROUP BY wholesale_order_id,pickup_branch_id HAVING count(*)>1) THEN RAISE EXCEPTION 'Review duplicate active deliveries before installing the shipment uniqueness rule'; END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS wholesale_warehouse_active_delivery ON delivery_jobs(wholesale_order_id,pickup_branch_id) NULLS NOT DISTINCT WHERE wholesale_order_id IS NOT NULL AND status NOT IN ('cancelled','failed','returned');

-- Supplier riders can read and act on their assignments only. Existing pharmacy
-- delivery offers retain their original authorization and workflow.
DO $$ DECLARE definition text; signature text; BEGIN
 FOREACH signature IN ARRAY ARRAY['afyadawa_auth_impl.source_ddd7ba41a9c4e8fc9afc(uuid)','afyadawa_auth_impl.source_fa24c2972d1b5109f629(uuid)'] LOOP
  definition:=pg_get_functiondef(signature::regprocedure);
  IF strpos(definition,'supplier_rider_assignment')=0 THEN
   definition:=replace(definition,'WHERE j.id=_job AND (','WHERE j.id=_job AND (/* supplier_rider_assignment */ NOT EXISTS(SELECT 1 FROM pharmacies p WHERE p.id=j.pharmacy_id AND p.business_type=''supplier'' AND public.is_active_delivery_rider(p.id,auth.uid())) OR j.rider_id=auth.uid()) AND (');
   IF strpos(definition,'supplier_rider_assignment')=0 THEN RAISE EXCEPTION 'Review delivery visibility definition before migration'; END IF;
   EXECUTE definition;
  END IF;
 END LOOP;
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_586b3736bea7bb5b91c2(uuid,text,double precision,double precision,text,text,text)'::regprocedure);
 IF strpos(definition,'supplier_delivery_order_lock')=0 THEN
  definition:=replace(definition,'SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE;', 'PERFORM 1 FROM public.wholesale_orders WHERE id=(SELECT wholesale_order_id FROM public.delivery_jobs WHERE id=_job) FOR UPDATE; /* supplier_delivery_order_lock */ SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE;');
  definition:=replace(definition,'SET status=_status,updated_at=now(),','SET status=_status,updated_at=now(),accepted_at=CASE WHEN _status=''pickup'' THEN coalesce(accepted_at,now()) ELSE accepted_at END,');
  IF strpos(definition,'supplier_delivery_order_lock')=0 THEN RAISE EXCEPTION 'Review rider progression definition before migration'; END IF;
  EXECUTE definition;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_dispatch_riders(_pharmacy uuid,_branch uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'dispatch.manage',false);
 IF _branch IS NULL THEN RAISE EXCEPTION 'Select the pickup warehouse'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.full_name) ORDER BY p.full_name,m.user_id),'[]') INTO result FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id
 WHERE m.pharmacy_id=_pharmacy AND is_active_delivery_rider(_pharmacy,m.user_id)
 AND CASE WHEN cardinality(m.branch_ids)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=_branch ELSE true END;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.dispatch_supplier_order(_order uuid,_pickup_branch uuid,_rider uuid,_note text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; pickup branches; buyer branches; company pharmacies; existing delivery_jobs; shipment_id uuid; address text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Sign in to assign a shipment'; END IF;
 IF _pickup_branch IS NULL OR _rider IS NULL OR length(coalesce(_note,''))>2000 THEN RAISE EXCEPTION 'Select a pickup warehouse and active driver'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Order unavailable in your assigned supplier scope'; END IF;
 PERFORM require_business_permission(o.supplier_id,_pickup_branch,'dispatch.manage',true);
 PERFORM require_business_permission(o.supplier_id,_pickup_branch,'deliveries.manage',true);
 IF NOT pharmacy_has_plan_feature(o.supplier_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF;
 SELECT * INTO pickup FROM branches WHERE id=_pickup_branch AND pharmacy_id=o.supplier_id AND is_active;
 IF pickup.id IS NULL OR NOT is_active_delivery_rider(o.supplier_id,_rider) OR NOT EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=o.supplier_id AND m.user_id=_rider AND CASE WHEN cardinality(m.branch_ids)>0 THEN _pickup_branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=_pickup_branch ELSE true END) THEN RAISE EXCEPTION 'Driver and pickup warehouse must belong to this supplier and assignment'; END IF;
 SELECT * INTO existing FROM delivery_jobs WHERE wholesale_order_id=o.id AND pickup_branch_id=_pickup_branch AND status NOT IN ('cancelled','failed','returned') FOR UPDATE;
 IF existing.id IS NOT NULL AND existing.rider_id IS NOT NULL THEN
  IF existing.rider_id IS DISTINCT FROM _rider THEN RAISE EXCEPTION 'This fulfillment already has a different assigned driver; review the existing delivery'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN existing.id;
 END IF;
 IF o.status NOT IN ('confirmed','preparing','dispatched') THEN RAISE EXCEPTION 'This order is not available for a new dispatch'; END IF;
 PERFORM 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch ORDER BY a.id FOR UPDATE OF a,b;
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch) OR EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch AND (a.warehouse_status NOT IN ('packed','legacy') OR a.quality_status NOT IN ('approved','legacy') OR b.quality_status<>'released' OR a.expiry_date IS NULL OR a.expiry_date<current_date)) THEN RAISE EXCEPTION 'Verify packing, batch identity and quality for this warehouse before dispatch'; END IF;
 SELECT * INTO buyer FROM branches WHERE id=o.branch_id AND pharmacy_id=o.buyer_pharmacy_id;
 SELECT * INTO company FROM pharmacies WHERE id=o.buyer_pharmacy_id;
 address:=coalesce(nullif(trim(o.delivery_address),''),nullif(trim(buyer.address),''),nullif(trim(company.address),''));
 IF address IS NULL THEN RAISE EXCEPTION 'The receiving address is missing. Ask the order owner to confirm it before dispatch'; END IF;
 IF existing.id IS NOT NULL THEN
  IF delivery_workflow_status(existing.status)<>'in_process' THEN RAISE EXCEPTION 'Review the existing delivery before assigning a driver'; END IF;
  UPDATE delivery_jobs SET rider_id=_rider,assignment_state='assigned',updated_at=now(),note=coalesce(nullif(trim(_note),''),note) WHERE delivery_jobs.id=existing.id RETURNING delivery_jobs.id INTO shipment_id;
 ELSE
 INSERT INTO delivery_jobs(tracking_number,pharmacy_id,buyer_pharmacy_id,wholesale_order_id,pickup_branch_id,pickup_address,dropoff_address,recipient_name,recipient_phone,rider_id,assignment_state,note,created_by)
 VALUES(next_tracking_number(o.supplier_id),o.supplier_id,o.buyer_pharmacy_id,o.id,pickup.id,coalesce(nullif(pickup.address,''),(SELECT p.address FROM pharmacies p WHERE p.id=o.supplier_id)),address,coalesce(o.contact_name,company.name),coalesce(o.contact_phone,company.phone),_rider,'assigned',nullif(trim(_note),''),auth.uid()) RETURNING delivery_jobs.id INTO shipment_id;
 END IF;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,note) VALUES(shipment_id,coalesce(existing.status,'in_process'),auth.uid(),'driver_assigned','Assigned to an authorized driver for order '||o.order_number);
 -- One physical delivery per warehouse fulfillment; the parent order advances
 -- only after every allocated warehouse has its own verified shipment.
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a LEFT JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND (b.id IS NULL OR NOT EXISTS(SELECT 1 FROM delivery_jobs j WHERE j.wholesale_order_id=o.id AND j.pickup_branch_id=b.branch_id AND j.status NOT IN ('cancelled','failed','returned')))) THEN
  UPDATE wholesale_orders SET status='dispatched' WHERE wholesale_orders.id=o.id AND status IN ('confirmed','preparing');
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(o.supplier_id,auth.uid(),'shipment_assigned','delivery_job',shipment_id::text,jsonb_build_object('order_id',o.id,'pickup_branch',pickup.id,'rider_id',_rider));
 INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(_rider,o.supplier_id,'delivery','Delivery assigned','Open your assigned delivery to confirm pickup.','/pharmacy?id='||o.supplier_id||'#deliveries');
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN shipment_id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.shipment_order_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('dispatched','in_transit','delivered','completed') AND EXISTS(SELECT 1 FROM wholesale_order_allocations WHERE order_id=NEW.id AND warehouse_status<>'legacy') THEN
  IF EXISTS(SELECT 1 FROM wholesale_order_allocations a LEFT JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=NEW.id AND (b.id IS NULL OR NOT EXISTS(SELECT 1 FROM delivery_jobs j WHERE j.wholesale_order_id=NEW.id AND j.pickup_branch_id=b.branch_id AND CASE WHEN NEW.status IN ('delivered','completed') THEN j.status='delivered' WHEN NEW.status='in_transit' THEN j.status IN ('in_transit','arrived','delivered') ELSE j.status NOT IN ('cancelled','failed','returned') END))) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Every warehouse shipment must reach the required delivery stage before the whole order can advance'; END IF;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shipment_order_guard ON wholesale_orders;
CREATE TRIGGER shipment_order_guard BEFORE UPDATE OF status ON wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.shipment_order_guard();

CREATE OR REPLACE FUNCTION afyadawa_private.shipment_quality_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.wholesale_order_id IS NOT NULL AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('pickup','in_transit','arrived','delivered') AND EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=NEW.wholesale_order_id AND b.branch_id=NEW.pickup_branch_id AND (a.quality_status NOT IN ('approved','legacy') OR b.quality_status<>'released' OR a.expiry_date IS NULL OR a.expiry_date<current_date)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Shipment has a quality hold. Contact the manager and use the exception or return workflow'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shipment_quality_guard ON delivery_jobs;
CREATE TRIGGER shipment_quality_guard BEFORE UPDATE OF status ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION afyadawa_private.shipment_quality_guard();

CREATE OR REPLACE FUNCTION afyadawa_private.sync_supplier_delivery_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); o wholesale_orders; next_status text;
BEGIN
 IF NEW.wholesale_order_id IS NULL OR NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status NOT IN ('in_transit','arrived','delivered') THEN RETURN NEW; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=NEW.wholesale_order_id FOR UPDATE;
 IF o.status IN ('completed','cancelled','rejected') THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND NOT EXISTS(SELECT 1 FROM delivery_jobs j WHERE j.wholesale_order_id=o.id AND j.pickup_branch_id=b.branch_id AND j.status='delivered')) THEN next_status:='delivered';
 ELSIF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND NOT EXISTS(SELECT 1 FROM delivery_jobs j WHERE j.wholesale_order_id=o.id AND j.pickup_branch_id=b.branch_id AND j.status IN ('in_transit','arrived','delivered'))) THEN next_status:='in_transit'; END IF;
 IF next_status IS NOT NULL AND o.status IS DISTINCT FROM next_status THEN UPDATE wholesale_orders SET status=next_status WHERE id=o.id; END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
DROP TRIGGER IF EXISTS sync_supplier_delivery_order ON delivery_jobs;
CREATE TRIGGER sync_supplier_delivery_order AFTER UPDATE OF status ON delivery_jobs FOR EACH ROW EXECUTE FUNCTION afyadawa_private.sync_supplier_delivery_order();
REVOKE ALL ON FUNCTION public.supplier_dispatch_riders(uuid,uuid),public.dispatch_supplier_order(uuid,uuid,uuid,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('supplier_dispatch_riders','dispatch_supplier_order'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_dispatch_riders','dispatch_supplier_order'))) WHERE singleton;

