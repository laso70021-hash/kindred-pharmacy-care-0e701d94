-- Correct an external carrier delivery report without replaying allocation or receiving.
CREATE FUNCTION public.correct_external_delivery_status(_job uuid,_expected_status text,_status text,_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); j delivery_jobs; o wholesale_orders;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to correct a delivery status' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO o FROM wholesale_orders WHERE id=(SELECT wholesale_order_id FROM delivery_jobs WHERE id=_job) FOR UPDATE;
 SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL THEN RAISE EXCEPTION 'Shipment unavailable' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',true);
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'dispatch.manage',true);
 IF j.carrier_type='staff' THEN RAISE EXCEPTION 'Staff deliveries use the assigned rider workflow'; END IF;
 IF length(trim(coalesce(_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Enter the reason for this correction'; END IF;
 IF j.status IS DISTINCT FROM _expected_status THEN RAISE EXCEPTION 'Delivery status changed. Reload shipments before correcting it'; END IF;
 IF j.status<>'delivered' OR _status NOT IN ('in_transit','arrived') THEN RAISE EXCEPTION 'Only an incorrect delivered report can be reopened to in transit or out for delivery'; END IF;
 IF o.id IS NOT NULL AND o.status NOT IN ('dispatched','in_transit','delivered') THEN RAISE EXCEPTION 'Received, completed or closed orders cannot be reopened. Use the returns workflow'; END IF;
 UPDATE delivery_jobs SET status=_status,delivered_at=NULL,signed_name=NULL,signature=NULL,updated_at=now() WHERE id=j.id;
 INSERT INTO delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,note)
 VALUES(j.id,_status,auth.uid(),'delivery_status_corrected',j.status,_status,trim(_reason));
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
 VALUES(j.pharmacy_id,auth.uid(),'delivery_status_corrected','delivery_job',j.id::text,
 jsonb_build_object('previous_status',j.status,'new_status',_status,'reason',trim(_reason),'previous_delivered_at',j.delivered_at,'previous_recipient',j.signed_name));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.correct_external_delivery_status(uuid,text,text,text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.correct_external_delivery_status(uuid,text,text,text)'::regprocedure)) WHERE singleton;
