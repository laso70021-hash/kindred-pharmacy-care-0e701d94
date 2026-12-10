CREATE FUNCTION public.set_delivery_tracking_number(_job uuid,_expected_number text,_tracking_number text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); j delivery_jobs; value text:=trim(coalesce(_tracking_number,''));
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to update a tracking number' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL THEN RAISE EXCEPTION 'Shipment unavailable' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',true);
 IF length(value) NOT BETWEEN 1 AND 100 OR value ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'Enter a tracking number of 1 to 100 characters without line breaks'; END IF;
 IF value=j.tracking_number THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF j.tracking_number IS DISTINCT FROM _expected_number THEN RAISE EXCEPTION 'Tracking number changed. Reload shipments before editing it'; END IF;
 BEGIN
  UPDATE delivery_jobs SET tracking_number=value,updated_at=now() WHERE id=j.id;
 EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'This tracking number is already in use. Enter a unique tracking number'; END;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,note) VALUES(j.id,j.status,auth.uid(),'tracking_number_updated','Tracking number changed from '||j.tracking_number||' to '||value);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(j.pharmacy_id,auth.uid(),'tracking_number_updated','delivery_job',j.id::text,jsonb_build_object('previous_number',j.tracking_number,'tracking_number',value));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.set_delivery_tracking_number(uuid,text,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.set_delivery_tracking_number(uuid,text,text)'::regprocedure)) WHERE singleton;
