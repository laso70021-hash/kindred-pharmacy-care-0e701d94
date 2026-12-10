-- Seven display stages reuse the existing financial lifecycle and proof checks.
CREATE FUNCTION public.advance_delivery_tracking_stage(_job uuid,_stage text,_recipient text DEFAULT '',_signature text DEFAULT '') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;current_stage text;expected text;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR j.carrier_type IS DISTINCT FROM 'staff' OR j.rider_id IS DISTINCT FROM auth.uid() OR NOT is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only the assigned active rider may update this shipment' USING ERRCODE='42501';END IF;
 current_stage:=coalesce(j.carrier_status,CASE j.status WHEN 'pickup' THEN 'ready_for_pickup' WHEN 'in_process' THEN 'pending' WHEN 'accepted' THEN 'pending' ELSE j.status END);
 IF current_stage=_stage THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN;END IF;
 expected:=CASE current_stage WHEN 'pending' THEN 'ready_for_pickup' WHEN 'ready_for_pickup' THEN 'picked_up' WHEN 'picked_up' THEN 'in_transit' WHEN 'in_transit' THEN 'local_facility' WHEN 'local_facility' THEN 'arrived' WHEN 'arrived' THEN 'delivered' END;
 IF _stage IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Complete the current delivery stage before continuing';END IF;
 IF _stage='ready_for_pickup' THEN PERFORM advance_delivery_job(_job,'pickup',NULL,NULL,NULL,NULL,NULL);
 ELSIF _stage='picked_up' THEN PERFORM advance_delivery_job(_job,'in_transit',NULL,NULL,NULL,NULL,NULL);
 ELSIF _stage='arrived' THEN PERFORM advance_delivery_job(_job,'arrived',NULL,NULL,NULL,NULL,NULL);
 ELSIF _stage='delivered' THEN PERFORM advance_delivery_job(_job,'delivered',NULL,NULL,NULL,_signature,_recipient);
 END IF;
 UPDATE delivery_jobs SET carrier_status=_stage,updated_at=now() WHERE id=_job;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,previous_status,new_status) SELECT id,status,auth.uid(),'tracking_stage',j.status,status FROM delivery_jobs WHERE id=_job;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
-- Contact permission is evaluated on every refresh, including reassignment/suspension.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.delivery_tracking_details(uuid)'::regprocedure) INTO d;
 d:=replace(d,'''rider'',contact','''is_assigned_rider'',j.rider_id=auth.uid() AND is_active_delivery_rider(j.pharmacy_id,auth.uid()),''pickup_arrived_at'',j.pickup_arrived_at,''vehicle_registration'',j.vehicle_registration,''rider'',contact');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions') ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='advance_delivery_tracking_stage')) WHERE singleton;
