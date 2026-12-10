-- Carrier reports keep detailed tracking separate from financial/stock order states.
ALTER TABLE delivery_jobs ADD COLUMN carrier_status text CHECK(carrier_status IN ('pending','ready_for_pickup','picked_up','in_transit','local_facility','arrived','delivered','delivery_attempted','failed','delayed','returning','returned'));
CREATE FUNCTION afyadawa_private.external_shipment_next_statuses(_status text,_carrier text) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT array_remove((CASE WHEN _carrier='delayed' THEN ARRAY[_status] ELSE ARRAY[]::text[] END)||CASE CASE WHEN _carrier='delayed' THEN _status ELSE coalesce(_carrier,_status) END
 WHEN 'pending' THEN ARRAY['ready_for_pickup','picked_up','in_transit','delayed']
 WHEN 'in_process' THEN ARRAY['ready_for_pickup','picked_up','in_transit','delayed']
 WHEN 'accepted' THEN ARRAY['ready_for_pickup','picked_up','in_transit','delayed']
 WHEN 'pickup' THEN ARRAY['ready_for_pickup','picked_up','in_transit','delayed']
 WHEN 'ready_for_pickup' THEN ARRAY['picked_up','in_transit','delayed']
 WHEN 'picked_up' THEN ARRAY['in_transit','delayed']
 WHEN 'in_transit' THEN ARRAY['local_facility','arrived','delivered','delayed','delivery_attempted','failed']
 WHEN 'local_facility' THEN ARRAY['arrived','delivered','delayed','delivery_attempted','failed']
 WHEN 'arrived' THEN ARRAY['delivered','delivery_attempted','failed','delayed']
 WHEN 'delivery_attempted' THEN ARRAY['arrived','in_transit','delayed','failed','returning']
 WHEN 'failed' THEN ARRAY['returning']
 WHEN 'returning' THEN ARRAY['returned'] ELSE ARRAY[]::text[] END,_carrier)
$$;
CREATE OR REPLACE FUNCTION public.update_external_shipment(_job uuid,_status text,_note text,_recipient text DEFAULT '',_proof text DEFAULT '') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;o wholesale_orders; canonical text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to record a transport update' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=(SELECT wholesale_order_id FROM delivery_jobs WHERE id=_job) FOR UPDATE;
 SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR j.carrier_type='staff' THEN RAISE EXCEPTION 'External shipment unavailable'; END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',true);
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'dispatch.manage',true);
 IF length(trim(coalesce(_note,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Record the transport update details'; END IF;
 IF _status=coalesce(j.carrier_status,j.status) THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF o.id IS NOT NULL AND o.status IN ('completed','cancelled','rejected') THEN RAISE EXCEPTION 'Received, completed or closed orders cannot be changed. Use the returns workflow'; END IF;
 IF NOT (_status=ANY(afyadawa_private.external_shipment_next_statuses(j.status,j.carrier_status))) THEN RAISE EXCEPTION 'This status is not available from the current delivery stage. Reload shipments'; END IF;
 IF _status='delivered' AND (length(trim(coalesce(_recipient,''))) NOT BETWEEN 1 AND 200 OR length(trim(coalesce(_proof,''))) NOT BETWEEN 1 AND 1000) THEN RAISE EXCEPTION 'Enter the recipient name and delivery proof or consignment reference'; END IF;
 canonical:=CASE _status WHEN 'ready_for_pickup' THEN j.status WHEN 'local_facility' THEN 'in_transit' WHEN 'delivery_attempted' THEN j.status WHEN 'delayed' THEN j.status ELSE _status END;
 UPDATE delivery_jobs SET status=canonical,carrier_status=_status,updated_at=now(),
 collected_at=CASE WHEN _status='picked_up' THEN coalesce(collected_at,now()) ELSE collected_at END,
 destination_arrived_at=CASE WHEN _status='arrived' THEN now() ELSE destination_arrived_at END,
 failed_at=CASE WHEN _status IN ('delivery_attempted','failed') THEN now() ELSE failed_at END,
 returned_at=CASE WHEN _status='returned' THEN now() ELSE returned_at END,
 exception_reason=CASE WHEN _status IN ('delivery_attempted','failed','delayed','returning','returned') THEN trim(_note) ELSE NULL END,
 delivered_at=CASE WHEN _status='delivered' THEN now() ELSE delivered_at END,
 signed_name=CASE WHEN _status='delivered' THEN trim(_recipient) ELSE signed_name END WHERE id=j.id;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,note) VALUES(j.id,canonical,auth.uid(),'external_transport_update',j.status,canonical,trim(_note)||CASE WHEN _status='delivered' THEN ' · Received by '||trim(_recipient)||' · Proof: '||trim(_proof) ELSE '' END);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(j.pharmacy_id,auth.uid(),'external_transport_update','delivery_job',j.id::text,jsonb_build_object('previous_carrier_status',coalesce(j.carrier_status,j.status),'carrier_status',_status,'status',canonical,'note',_note,'recipient',_recipient,'proof',_proof));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
-- Keep the correction action and anonymous tracking projection consistent.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.correct_external_delivery_status(uuid,text,text,text)'::regprocedure) INTO d;
 d:=replace(d,'''in_transit'',''arrived''','''in_transit'',''arrived'',''local_facility''');
 d:=replace(d,'SET status=_status,delivered_at=NULL','SET status=CASE WHEN _status=''local_facility'' THEN ''in_transit'' ELSE _status END,carrier_status=_status,delivered_at=NULL');
 EXECUTE d;
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_eee366289b07ba4a7d5a(uuid)'::regprocedure) INTO d;
 IF strpos(d,'''status'',j.status')=0 THEN RAISE EXCEPTION 'Review public tracking projection'; END IF;
 EXECUTE replace(d,'''status'',j.status','''status'',j.status,''carrier_status'',j.carrier_status');
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.external_shipment_next_statuses(text,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('update_external_shipment','correct_external_delivery_status') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(CASE f->>'name' WHEN 'update_external_shipment' THEN 'public.update_external_shipment(uuid,text,text,text,text)'::regprocedure ELSE 'public.correct_external_delivery_status(uuid,text,text,text)'::regprocedure END))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
