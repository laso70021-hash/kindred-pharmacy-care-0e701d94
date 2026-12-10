-- Extend the existing shipment. Private children are communication and GPS evidence,
-- never another order, shipment, stock movement or payment.
ALTER TABLE public.delivery_jobs ADD COLUMN estimated_arrival_at timestamptz,
 ADD COLUMN vehicle_kind text CHECK(vehicle_kind IN ('motorcycle','bicycle','car','van','truck')),
 ADD COLUMN vehicle_registration text;
ALTER TABLE public.delivery_job_events ADD COLUMN tracking_stage text;
CREATE TABLE afyadawa_private.delivery_rider_contacts (
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id), rider_id uuid NOT NULL REFERENCES public.profiles(id),
 phone text NOT NULL CHECK(phone ~ '^\+[1-9][0-9]{7,14}$'), verified_by uuid NOT NULL,
 verified_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(pharmacy_id,rider_id)
);
CREATE TABLE afyadawa_private.delivery_gps_points (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,job_id uuid NOT NULL REFERENCES public.delivery_jobs(id),
 lat double precision NOT NULL,lng double precision NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX delivery_gps_points_job ON afyadawa_private.delivery_gps_points(job_id,id);
CREATE TABLE afyadawa_private.delivery_interactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job_id uuid NOT NULL REFERENCES public.delivery_jobs(id),
 author_id uuid NOT NULL REFERENCES public.profiles(id),kind text NOT NULL CHECK(kind IN ('message','help','rating')),
 body text NOT NULL CHECK(length(body)<=2000),rating integer CHECK(rating BETWEEN 1 AND 5),
 request_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(author_id,request_id),
 CHECK((kind='rating')=(rating IS NOT NULL))
);
CREATE UNIQUE INDEX delivery_one_customer_rating ON afyadawa_private.delivery_interactions(job_id,author_id) WHERE kind='rating';
REVOKE ALL ON afyadawa_private.delivery_rider_contacts,afyadawa_private.delivery_gps_points,afyadawa_private.delivery_interactions FROM PUBLIC;

CREATE FUNCTION afyadawa_private.delivery_tracking_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE j uuid;BEGIN
 IF TG_TABLE_NAME='delivery_job_events' THEN
  SELECT coalesce(carrier_status,status) INTO NEW.tracking_stage FROM delivery_jobs WHERE id=NEW.job_id;RETURN NEW;
 END IF;
 IF TG_TABLE_NAME='delivery_jobs' THEN j:=NEW.id;ELSE j:=NEW.job_id;END IF;
 IF TG_TABLE_NAME='delivery_jobs' AND TG_OP='UPDATE' THEN
  IF NEW.rider_id IS NOT DISTINCT FROM OLD.rider_id AND NEW.rider_seen_at IS DISTINCT FROM OLD.rider_seen_at
   AND NEW.rider_lat BETWEEN -90 AND 90 AND NEW.rider_lng BETWEEN -180 AND 180
   AND NEW.status NOT IN ('delivered','cancelled','returned','failed') THEN
   INSERT INTO afyadawa_private.delivery_gps_points(job_id,lat,lng,recorded_at) VALUES(NEW.id,NEW.rider_lat,NEW.rider_lng,NEW.rider_seen_at);
  END IF;
 END IF;
 PERFORM pg_notify('afyadawa_delivery_changes',j::text);RETURN NEW;
END $$;
CREATE TRIGGER delivery_stage_evidence BEFORE INSERT ON public.delivery_job_events FOR EACH ROW EXECUTE FUNCTION afyadawa_private.delivery_tracking_change();
CREATE TRIGGER delivery_tracking_push AFTER INSERT OR UPDATE ON public.delivery_jobs FOR EACH ROW EXECUTE FUNCTION afyadawa_private.delivery_tracking_change();
CREATE TRIGGER delivery_interaction_push AFTER INSERT OR UPDATE ON afyadawa_private.delivery_interactions FOR EACH ROW EXECUTE FUNCTION afyadawa_private.delivery_tracking_change();

CREATE FUNCTION public.configure_delivery_tracking(_job uuid,_eta timestamptz,_vehicle text,_registration text,_verified_phone text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true); SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL THEN RAISE EXCEPTION 'Shipment unavailable';END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',true);
 IF j.status IN ('delivered','cancelled','returned','failed') THEN RAISE EXCEPTION 'Closed shipment details cannot be changed';END IF;
 IF length(coalesce(_registration,''))>80 THEN RAISE EXCEPTION 'Vehicle registration is too long';END IF;
 IF _verified_phone IS NOT NULL THEN
  IF NOT is_pharmacy_owner(j.pharmacy_id) OR j.rider_id IS NULL OR NOT is_active_delivery_rider(j.pharmacy_id,j.rider_id) THEN RAISE EXCEPTION 'Only the business owner can verify an assigned active rider contact' USING ERRCODE='42501';END IF;
  -- Explicit owner attestation, not an SMS or identity verification claim.
  INSERT INTO afyadawa_private.delivery_rider_contacts(pharmacy_id,rider_id,phone,verified_by)
   VALUES(j.pharmacy_id,j.rider_id,_verified_phone,auth.uid()) ON CONFLICT(pharmacy_id,rider_id)
   DO UPDATE SET phone=excluded.phone,verified_by=excluded.verified_by,verified_at=now();
 END IF;
 UPDATE delivery_jobs SET estimated_arrival_at=_eta,vehicle_kind=nullif(_vehicle,''),vehicle_registration=nullif(trim(_registration),''),updated_at=now() WHERE id=j.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(j.pharmacy_id,auth.uid(),'configure_delivery_tracking','delivery_job',j.id::text,jsonb_build_object('eta',_eta,'vehicle',_vehicle,'contact_verified',_verified_phone IS NOT NULL));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.delivery_tracking_details(_job uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;result jsonb; contact jsonb;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO j FROM delivery_jobs WHERE id=_job;
 IF j.id IS NULL OR NOT can_see_delivery(_job) THEN RAISE EXCEPTION 'Shipment access denied' USING ERRCODE='42501';END IF;
 IF j.status NOT IN ('delivered','cancelled','returned','failed') AND j.rider_id IS NOT NULL AND is_active_delivery_rider(j.pharmacy_id,j.rider_id) THEN
  SELECT jsonb_build_object('name',p.full_name,'avatar_url',CASE WHEN p.avatar_url ~ '^https://' THEN p.avatar_url END,'phone',c.phone,'verified_at',c.verified_at,'verification','Business owner verified') INTO contact
  FROM profiles p LEFT JOIN afyadawa_private.delivery_rider_contacts c ON c.rider_id=p.id AND c.pharmacy_id=j.pharmacy_id WHERE p.id=j.rider_id;
 END IF;
 result:=jsonb_build_object('rider',contact,'can_message',j.rider_id IS NOT NULL AND is_active_delivery_rider(j.pharmacy_id,j.rider_id) AND j.status NOT IN ('delivered','cancelled','returned','failed'),
  'can_rate',j.status='delivered' AND auth.uid() IS DISTINCT FROM j.rider_id AND NOT user_belongs_to_pharmacy(j.pharmacy_id),
  'interactions',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'kind',i.kind,'body',i.body,'rating',i.rating,'mine',i.author_id=auth.uid(),'created_at',i.created_at) ORDER BY i.created_at),'[]') FROM afyadawa_private.delivery_interactions i WHERE i.job_id=_job));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.record_delivery_interaction(_job uuid,_kind text,_body text,_rating integer,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;answer uuid;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR NOT can_see_delivery(_job) THEN RAISE EXCEPTION 'Shipment access denied' USING ERRCODE='42501';END IF;
 IF _request IS NULL OR _kind NOT IN ('message','help','rating') OR length(trim(coalesce(_body,'')))>2000 THEN RAISE EXCEPTION 'Invalid feedback';END IF;
 SELECT id INTO answer FROM afyadawa_private.delivery_interactions WHERE author_id=auth.uid() AND request_id=_request;
 IF answer IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;END IF;
 IF _kind='message' AND (j.status IN ('delivered','cancelled','returned','failed') OR j.rider_id IS NULL OR NOT is_active_delivery_rider(j.pharmacy_id,j.rider_id)) THEN RAISE EXCEPTION 'Rider messaging is not available';END IF;
 IF _kind='rating' AND (j.status<>'delivered' OR auth.uid()=j.rider_id OR user_belongs_to_pharmacy(j.pharmacy_id) OR _rating IS NULL OR _rating NOT BETWEEN 1 AND 5) THEN RAISE EXCEPTION 'Only the receiving customer can rate a delivered shipment';END IF;
 IF _kind<>'rating' AND (length(trim(coalesce(_body,'')))<1 OR _rating IS NOT NULL) THEN RAISE EXCEPTION 'Enter a message';END IF;
 IF _kind='rating' THEN
  INSERT INTO afyadawa_private.delivery_interactions(job_id,author_id,kind,body,rating,request_id) VALUES(_job,auth.uid(),_kind,trim(coalesce(_body,'')),_rating,_request)
   ON CONFLICT(job_id,author_id) WHERE kind='rating' DO UPDATE SET body=excluded.body,rating=excluded.rating,request_id=excluded.request_id RETURNING id INTO answer;
 ELSE
  INSERT INTO afyadawa_private.delivery_interactions(job_id,author_id,kind,body,rating,request_id) VALUES(_job,auth.uid(),_kind,trim(_body),NULL,_request) RETURNING id INTO answer;
 END IF;
 PERFORM notify_user(CASE WHEN auth.uid()=j.rider_id OR _kind='help' THEN (SELECT owner_id FROM pharmacies WHERE id=j.pharmacy_id) ELSE j.rider_id END,j.pharmacy_id,'info','Delivery '||j.tracking_number,CASE WHEN _kind='help' THEN 'Customer requested delivery help' ELSE 'New delivery feedback or message' END,'/track/'||j.id);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

-- Preserve the public allowlisted projection and add only non-identifying evidence.
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_eee366289b07ba4a7d5a(_job uuid) RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT json_build_object('id',j.id,'tracking_number',j.tracking_number,'status',j.status,'carrier_status',j.carrier_status,
 'workflow_status',public.delivery_workflow_status(j.status),'pickup_started_at',j.pickup_started_at,'pickup_arrived_at',j.pickup_arrived_at,'collected_at',j.collected_at,'destination_arrived_at',j.destination_arrived_at,'cancelled_at',j.cancelled_at,'failed_at',j.failed_at,'returned_at',j.returned_at,
 'pickup_address',j.pickup_address,'dropoff_address',j.dropoff_address,'pickup_lat',j.pickup_lat,'pickup_lng',j.pickup_lng,'dropoff_lat',j.dropoff_lat,'dropoff_lng',j.dropoff_lng,
 'rider_lat',CASE WHEN j.status NOT IN ('delivered','cancelled','returned','failed') AND (j.carrier_type<>'staff' OR is_active_delivery_rider(j.pharmacy_id,j.rider_id)) THEN j.rider_lat END,
 'rider_lng',CASE WHEN j.status NOT IN ('delivered','cancelled','returned','failed') AND (j.carrier_type<>'staff' OR is_active_delivery_rider(j.pharmacy_id,j.rider_id)) THEN j.rider_lng END,
 'rider_seen_at',j.rider_seen_at,'created_at',j.created_at,'updated_at',j.updated_at,'delivered_at',j.delivered_at,'estimated_arrival_at',j.estimated_arrival_at,'vehicle_kind',j.vehicle_kind,
 'stages',jsonb_build_object('pending',j.created_at,'ready_for_pickup',j.pickup_started_at,'picked_up',j.collected_at,'arrived',j.destination_arrived_at,'delivered',j.delivered_at) ||
  coalesce((SELECT jsonb_object_agg(stage,at) FROM (SELECT coalesce(e.tracking_stage,e.new_status,e.status) stage,min(e.created_at) at FROM delivery_job_events e WHERE e.job_id=j.id AND e.action IS DISTINCT FROM 'note' AND coalesce(e.tracking_stage,e.new_status,e.status) IN ('ready_for_pickup','picked_up','in_transit','local_facility','arrived','delivered') GROUP BY 1)t),'{}'),
 'route_points',CASE WHEN j.status IN ('cancelled','failed','returning','returned') THEN '[]'::jsonb ELSE
  (SELECT coalesce(jsonb_agg(jsonb_build_array(lng,lat) ORDER BY id),'[]') FROM (SELECT id,lng,lat FROM afyadawa_private.delivery_gps_points WHERE job_id=j.id ORDER BY id DESC LIMIT 2000)p) END)
 FROM delivery_jobs j WHERE j.id=_job LIMIT 1
$$;
REVOKE ALL ON FUNCTION afyadawa_private.delivery_tracking_change() FROM PUBLIC;
-- Native query allowlist is generated from the actual functions, with explicit grants.
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions') ||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated','service_role'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('configure_delivery_tracking','delivery_tracking_details','record_delivery_interaction'))) WHERE singleton;
