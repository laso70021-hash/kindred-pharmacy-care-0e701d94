ALTER TABLE delivery_jobs ADD COLUMN carrier_type text NOT NULL DEFAULT 'staff' CHECK(carrier_type IN ('staff','external_driver','transport_company'));
ALTER TABLE delivery_jobs ADD COLUMN carrier_name text;
ALTER TABLE delivery_jobs ADD COLUMN carrier_phone text;
ALTER TABLE delivery_jobs ADD CONSTRAINT delivery_carrier_identity CHECK(
 (carrier_type='staff' AND carrier_name IS NULL AND carrier_phone IS NULL) OR
 (carrier_type IN ('external_driver','transport_company') AND rider_id IS NULL AND wholesale_order_id IS NOT NULL AND pickup_branch_id IS NOT NULL AND carrier_name IS NOT NULL AND length(trim(carrier_name)) BETWEEN 2 AND 200 AND length(coalesce(carrier_phone,''))<=80)
);
CREATE OR REPLACE FUNCTION public.validate_delivery_job_workflow() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.status NOT IN ('pending','accepted','picked_up','in_process','pickup','in_transit','arrived','delivered','cancelled','failed','returning','returned') THEN RAISE EXCEPTION 'Unknown delivery status'; END IF;
 IF NEW.assignment_state NOT IN ('available','assigned') OR (NEW.assignment_state='available' AND (NEW.rider_id IS NOT NULL OR NEW.carrier_type<>'staff')) OR (NEW.assignment_state='assigned' AND NEW.rider_id IS NULL AND NEW.carrier_type='staff') THEN RAISE EXCEPTION 'Invalid driver or carrier assignment'; END IF;
 PERFORM validate_delivery_coordinates(NEW.pickup_lat,NEW.pickup_lng);PERFORM validate_delivery_coordinates(NEW.dropoff_lat,NEW.dropoff_lng);PERFORM validate_delivery_coordinates(NEW.rider_lat,NEW.rider_lng);
 RETURN NEW;
END $$;

CREATE FUNCTION public.dispatch_external_supplier_shipment(_order uuid,_pickup_branch uuid,_kind text,_name text,_phone text DEFAULT '',_note text DEFAULT '',_packages integer DEFAULT 1,_instructions text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');o wholesale_orders;pickup branches;buyer branches;company pharmacies;existing delivery_jobs;job uuid;address text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to assign transport' USING ERRCODE='42501'; END IF;
 IF _kind NOT IN ('external_driver','transport_company') OR length(trim(coalesce(_name,''))) NOT BETWEEN 2 AND 200 OR length(coalesce(_phone,''))>80 OR length(coalesce(_note,''))>2000 THEN RAISE EXCEPTION 'Enter a driver or transport company name (2–200 characters) and a valid contact'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=_order FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Order unavailable' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(o.supplier_id,_pickup_branch,'dispatch.manage',true);
 PERFORM require_business_permission(o.supplier_id,_pickup_branch,'deliveries.manage',true);
 IF NOT pharmacy_has_plan_feature(o.supplier_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF;
 SELECT * INTO pickup FROM branches WHERE id=_pickup_branch AND pharmacy_id=o.supplier_id AND is_active;
 IF pickup.id IS NULL THEN RAISE EXCEPTION 'Choose an active warehouse belonging to this supplier'; END IF;
 SELECT * INTO existing FROM delivery_jobs WHERE wholesale_order_id=o.id AND pickup_branch_id=_pickup_branch AND status NOT IN ('cancelled','failed','returned') FOR UPDATE;
 IF existing.id IS NOT NULL AND existing.assignment_state='assigned' THEN
  IF existing.carrier_type IS DISTINCT FROM _kind OR existing.carrier_name IS DISTINCT FROM trim(_name) OR coalesce(existing.carrier_phone,'')<>trim(coalesce(_phone,'')) THEN RAISE EXCEPTION 'This warehouse already has a different assigned driver or company. Review its existing shipment.'; END IF;
  PERFORM create_shipment_documents(existing.id,_packages,_instructions);
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN existing.id;
 END IF;
 IF o.status NOT IN ('confirmed','preparing','dispatched') THEN RAISE EXCEPTION 'This order is not available for a new dispatch'; END IF;
 PERFORM 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch ORDER BY a.id FOR UPDATE OF a,b;
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch) OR EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=_pickup_branch AND (a.warehouse_status NOT IN ('packed','legacy') OR a.quality_status NOT IN ('approved','legacy') OR b.quality_status<>'released' OR a.expiry_date IS NULL OR a.expiry_date<current_date)) THEN RAISE EXCEPTION 'Record completed batch checks for this warehouse before dispatch'; END IF;
 SELECT * INTO buyer FROM branches WHERE id=o.branch_id AND pharmacy_id=o.buyer_pharmacy_id;
 SELECT * INTO company FROM pharmacies WHERE id=o.buyer_pharmacy_id;
 address:=coalesce(nullif(trim(o.delivery_address),''),nullif(trim(buyer.address),''),nullif(trim(company.address),''));
 IF address IS NULL THEN RAISE EXCEPTION 'Confirm the receiving address before dispatch'; END IF;
 IF existing.id IS NOT NULL THEN
  IF delivery_workflow_status(existing.status)<>'in_process' THEN RAISE EXCEPTION 'Review the existing delivery before assigning transport'; END IF;
  UPDATE delivery_jobs SET carrier_type=_kind,carrier_name=trim(_name),carrier_phone=nullif(trim(_phone),''),assignment_state='assigned',updated_at=now(),note=nullif(trim(_note),'') WHERE id=existing.id RETURNING id INTO job;
 ELSE
  INSERT INTO delivery_jobs(tracking_number,pharmacy_id,buyer_pharmacy_id,wholesale_order_id,pickup_branch_id,pickup_address,dropoff_address,recipient_name,recipient_phone,carrier_type,carrier_name,carrier_phone,assignment_state,note,created_by)
  VALUES(next_tracking_number(o.supplier_id),o.supplier_id,o.buyer_pharmacy_id,o.id,pickup.id,coalesce(nullif(pickup.address,''),(SELECT ph.address FROM pharmacies ph WHERE ph.id=o.supplier_id)),address,coalesce(o.contact_name,company.name),coalesce(o.contact_phone,company.phone),_kind,trim(_name),nullif(trim(_phone),''),'assigned',nullif(trim(_note),''),auth.uid()) RETURNING id INTO job;
 END IF;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,note) VALUES(job,coalesce(existing.status,'in_process'),auth.uid(),'external_transport_assigned',trim(_name)||' assigned to order '||o.order_number);
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a LEFT JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND (b.id IS NULL OR NOT EXISTS(SELECT 1 FROM delivery_jobs j WHERE j.wholesale_order_id=o.id AND j.pickup_branch_id=b.branch_id AND j.status NOT IN ('cancelled','failed','returned')))) THEN UPDATE wholesale_orders SET status='dispatched' WHERE id=o.id AND status IN ('confirmed','preparing'); END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(o.supplier_id,auth.uid(),'external_transport_assigned','delivery_job',job::text,jsonb_build_object('order_id',o.id,'pickup_branch',pickup.id,'carrier_type',_kind,'carrier_name',trim(_name)));
 PERFORM create_shipment_documents(job,_packages,_instructions);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN job;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- External carriers report to the supplier; authenticated dispatch staff record
-- their updates with a reason and recipient/proof reference on delivery.
CREATE FUNCTION public.update_external_shipment(_job uuid,_status text,_note text,_recipient text DEFAULT '',_proof text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a transport update' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM 1 FROM wholesale_orders WHERE id=(SELECT wholesale_order_id FROM delivery_jobs WHERE id=_job) FOR UPDATE;
 SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR j.carrier_type='staff' THEN RAISE EXCEPTION 'External shipment unavailable'; END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',true);
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'dispatch.manage',true);
 IF length(trim(coalesce(_note,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Record the transport update details'; END IF;
 IF _status=j.status THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF NOT ((j.status IN ('in_process','pending','accepted','pickup','picked_up') AND _status='in_transit') OR (j.status='in_transit' AND _status IN ('arrived','delivered')) OR (j.status='arrived' AND _status='delivered')) THEN RAISE EXCEPTION 'Record transit before delivery; closed shipments cannot be changed'; END IF;
 IF _status='delivered' AND (length(trim(coalesce(_recipient,''))) NOT BETWEEN 1 AND 200 OR length(trim(coalesce(_proof,''))) NOT BETWEEN 1 AND 1000) THEN RAISE EXCEPTION 'Enter the recipient name and delivery proof or consignment reference'; END IF;
 UPDATE delivery_jobs SET status=_status,updated_at=now(),delivered_at=CASE WHEN _status='delivered' THEN now() ELSE delivered_at END,signed_name=CASE WHEN _status='delivered' THEN trim(_recipient) ELSE signed_name END WHERE id=j.id;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,note) VALUES(j.id,_status,auth.uid(),'external_transport_update',trim(_note)||CASE WHEN _status='delivered' THEN ' · Received by '||trim(_recipient)||' · Proof: '||trim(_proof) ELSE '' END);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(j.pharmacy_id,auth.uid(),'external_transport_update','delivery_job',j.id::text,jsonb_build_object('status',_status,'note',_note,'recipient',_recipient,'proof',_proof));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

DO $$ DECLARE definition text;needle text;BEGIN
 SELECT pg_get_functiondef('public.dispatch_supplier_order(uuid,uuid,uuid,text)'::regprocedure) INTO definition;
 needle:=' IF existing.id IS NOT NULL AND existing.rider_id IS NOT NULL THEN';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review staff shipment assignment implementation'; END IF;
 EXECUTE replace(definition,needle,' IF existing.id IS NOT NULL AND existing.carrier_type<>''staff'' THEN RAISE EXCEPTION ''This shipment already has external transport assigned''; END IF;'||chr(10)||needle);
END $$;
REVOKE ALL ON FUNCTION public.dispatch_external_supplier_shipment(uuid,uuid,text,text,text,text,integer,text),public.update_external_shipment(uuid,text,text,text,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('dispatch_external_supplier_shipment','update_external_shipment'))) WHERE singleton;
