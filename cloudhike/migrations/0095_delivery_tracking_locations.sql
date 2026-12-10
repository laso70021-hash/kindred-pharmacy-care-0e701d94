CREATE FUNCTION public.configure_delivery_tracking_locations(_job uuid,_eta timestamptz,_vehicle text,_registration text,_verified_phone text,_pickup_lat double precision,_pickup_lng double precision,_dropoff_lat double precision,_dropoff_lng double precision) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');BEGIN
 -- The existing configuration operation checks tenant/branch, plan and owner attestation.
 PERFORM configure_delivery_tracking(_job,_eta,_vehicle,_registration,_verified_phone);
 PERFORM validate_delivery_coordinates(_pickup_lat,_pickup_lng);PERFORM validate_delivery_coordinates(_dropoff_lat,_dropoff_lng);
 IF (_pickup_lat IS NULL)<>(_pickup_lng IS NULL) OR (_dropoff_lat IS NULL)<>(_dropoff_lng IS NULL) THEN RAISE EXCEPTION 'Enter both latitude and longitude for a location';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 UPDATE delivery_jobs SET pickup_lat=_pickup_lat,pickup_lng=_pickup_lng,dropoff_lat=_dropoff_lat,dropoff_lng=_dropoff_lng,updated_at=now() WHERE id=_job;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
-- The completion time belongs to the current canonical shipment, not an older
-- delivery report that was subsequently corrected by an authorized operator.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_eee366289b07ba4a7d5a(uuid)'::regprocedure) INTO d;
 d:=replace(d,'''local_facility'',''arrived'',''delivered'')','''local_facility'',''arrived'')');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions') ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='configure_delivery_tracking_locations')) WHERE singleton;
