-- Every display-only stage must satisfy the same plan, assignment and branch
-- checks as the existing proof/stock lifecycle, including stages without a core transition.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.advance_delivery_tracking_stage(uuid,text,text,text)'::regprocedure) INTO d;
 d:=replace(d,'current_stage:=coalesce', 'IF j.assignment_state<>''assigned'' OR NOT can_manage_delivery(_job) OR NOT pharmacy_has_plan_feature(j.pharmacy_id,''delivery'') THEN RAISE EXCEPTION ''Delivery requires an assigned rider, permitted branch and current delivery plan'' USING ERRCODE=''42501'';END IF; current_stage:=coalesce');
 EXECUTE d;
 SELECT pg_get_functiondef('public.delivery_tracking_details(uuid)'::regprocedure) INTO d;
 d:=replace(d,'AND j.rider_id IS NOT NULL AND is_active_delivery_rider','AND j.assignment_state=''assigned'' AND j.rider_id IS NOT NULL AND is_active_delivery_rider');
 d:=replace(d,'''can_message'',j.rider_id IS NOT NULL','''can_message'',j.assignment_state=''assigned'' AND j.rider_id IS NOT NULL');
 EXECUTE d;
 SELECT pg_get_functiondef('public.record_delivery_interaction(uuid,text,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'OR j.rider_id IS NULL OR NOT is_active_delivery_rider','OR j.assignment_state<>''assigned'' OR j.rider_id IS NULL OR NOT is_active_delivery_rider');
 EXECUTE d;
END $$;
