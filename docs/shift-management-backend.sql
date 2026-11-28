-- Reviewed supporting changes for the existing shift system. Applied via Supabase MCP.
-- No historical shifts are rewritten by this migration.
ALTER TABLE public.employee_shifts ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;
ALTER TABLE public.shift_events ADD COLUMN IF NOT EXISTS details jsonb;

CREATE OR REPLACE FUNCTION public.shift_rules(_pharmacy uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('timezone','Africa/Dar_es_Salaam','overtime_minutes',60,'manager_review_minutes',120,
 'forgotten_hours',24,'inactivity_minutes',30,'closing_reminder_minutes',30,'days',jsonb_build_array(0,1,2,3,4,5,6),
 'open','08:00','close','20:00','always_open',false,'branches','{}'::jsonb)
 || coalesce((SELECT settings->'shifts' FROM pharmacies WHERE id=_pharmacy),'{}'::jsonb)
 WHERE user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()
$$;
REVOKE ALL ON FUNCTION public.shift_rules(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_rules(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.save_shift_rules(_pharmacy uuid,_rules jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r jsonb; item jsonb;
BEGIN
 IF NOT is_pharmacy_owner(_pharmacy) THEN RAISE EXCEPTION 'Only the business owner can configure operating hours'; END IF;
 IF NOT pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Current subscription required'; END IF;
 IF jsonb_typeof(_rules)<>'object' OR NOT (_rules ?& ARRAY['timezone','overtime_minutes','manager_review_minutes','forgotten_hours','inactivity_minutes','closing_reminder_minutes','days','open','close','always_open','branches']) OR jsonb_typeof(_rules->'branches')<>'object' OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_rules->>'timezone') THEN RAISE EXCEPTION 'Valid business timezone and all shift settings required'; END IF;
 IF (_rules->>'overtime_minutes')::int NOT BETWEEN 1 AND 1440 OR (_rules->>'manager_review_minutes')::int NOT BETWEEN 1 AND 2880
 OR (_rules->>'manager_review_minutes')::int < (_rules->>'overtime_minutes')::int
 OR (_rules->>'forgotten_hours')::int NOT BETWEEN 8 AND 168 OR (_rules->>'inactivity_minutes')::int NOT BETWEEN 1 AND 480
 OR (_rules->>'closing_reminder_minutes')::int NOT BETWEEN 0 AND 240 THEN RAISE EXCEPTION 'Invalid shift reminder thresholds'; END IF;
 FOR r IN SELECT _rules UNION ALL SELECT value FROM jsonb_each(coalesce(_rules->'branches','{}'::jsonb)) LOOP
  IF coalesce(r->>'open','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(r->>'close','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  OR jsonb_typeof(r->'days') IS DISTINCT FROM 'array' OR jsonb_array_length(r->'days')>7 OR jsonb_typeof(r->'always_open') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid operating hours'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(r->'days') LOOP
   IF item::text !~ '^[0-6]$' THEN RAISE EXCEPTION 'Invalid operating day'; END IF;
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(coalesce(_rules->'branches','{}'::jsonb)) k WHERE NOT EXISTS(SELECT 1 FROM branches WHERE id::text=k AND pharmacy_id=_pharmacy)) THEN RAISE EXCEPTION 'Branch override belongs to another business'; END IF;
 UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'),'{shifts}',_rules),updated_at=now() WHERE id=_pharmacy;
END $$;
REVOKE ALL ON FUNCTION public.save_shift_rules(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_shift_rules(uuid,jsonb) TO authenticated;

-- A member may inspect their own legacy branchless shift; no other branch access is granted.
DROP POLICY IF EXISTS shift_permission ON public.employee_shifts;
CREATE POLICY shift_permission ON public.employee_shifts AS RESTRICTIVE FOR SELECT TO authenticated USING (
 has_business_permission(pharmacy_id,branch_id,'shifts.view') OR
 (user_id=auth.uid() AND branch_id IS NULL AND user_belongs_to_pharmacy(pharmacy_id))
);

CREATE OR REPLACE FUNCTION public.shift_snapshot(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE uid uuid:=auth.uid(); r jsonb; mine jsonb; rules jsonb;
BEGIN
 IF uid IS NULL OR NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 IF _branch IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy) OR NOT can_access_branch(_pharmacy,_branch)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 rules:=shift_rules(_pharmacy);
 SELECT to_jsonb(s) INTO mine FROM employee_shifts s WHERE s.user_id=uid AND s.pharmacy_id=_pharmacy AND s.ended_at IS NULL
 AND (s.branch_id IS NULL OR can_access_branch(_pharmacy,s.branch_id));
 WITH visible AS (
  SELECT s.* FROM employee_shifts s WHERE s.pharmacy_id=_pharmacy AND (_branch IS NULL OR s.branch_id=_branch)
  AND (has_business_permission(_pharmacy,s.branch_id,'shifts.view') OR (s.user_id=uid AND s.branch_id IS NULL))
  AND (s.user_id=uid OR s.handover_to=uid OR is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR has_business_permission(_pharmacy,s.branch_id,'shifts.manage'))
  ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC LIMIT 500
 ) SELECT coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object(
   'employee_name',pr.full_name,'avatar_url',pr.avatar_url,'employee_role',coalesce(m.job_title,m.role::text,CASE WHEN p.owner_id=s.user_id THEN 'Business owner' END),
   'branch_name',b.name,'handover_name',hp.full_name,
   'first_transaction',a.first_at,'last_transaction',a.last_at,'sales_count',coalesce(a.n,0),'net_sales',coalesce(a.net,0),
   'daily_sales',coalesce(a.daily,'[]'::jsonb),
   'last_activity_at',greatest(s.last_activity_at,a.last_at,e.last_at),
   'requires_review',nullif(trim(pr.full_name),'') IS NULL OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR
     (coalesce(s.review_status,'none')<>'approved' AND (coalesce(s.ended_at,now())-s.started_at>make_interval(hours=>(rules->>'forgotten_hours')::int)
       OR extract(epoch from(coalesce(s.ended_at,now())-s.started_at))-s.break_seconds-
        CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END >=
        (s.scheduled_minutes+s.extended_minutes+(rules->>'manager_review_minutes')::int)*60)),
   'events',(SELECT coalesce(jsonb_agg(jsonb_build_object('action',x.action,'at',x.created_at,'note',x.note,'details',x.details) ORDER BY x.created_at),'[]'::jsonb) FROM shift_events x WHERE x.shift_id=s.id)
  ) ORDER BY (s.ended_at IS NULL) DESC,s.started_at DESC),'[]'::jsonb) INTO r
 FROM visible s JOIN pharmacies p ON p.id=s.pharmacy_id LEFT JOIN profiles pr ON pr.id=s.user_id
 LEFT JOIN profiles hp ON hp.id=s.handover_to LEFT JOIN branches b ON b.id=s.branch_id
 LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=s.pharmacy_id AND m.user_id=s.user_id
 LEFT JOIN LATERAL (SELECT min(z.first_at) first_at,max(z.last_at) last_at,sum(z.n) n,sum(z.net) net,
  jsonb_agg(jsonb_build_object('day',z.sale_day,'transactions',z.n,'net',z.net) ORDER BY z.sale_day) daily FROM
   (SELECT (created_at AT TIME ZONE (rules->>'timezone'))::date AS sale_day,min(created_at) first_at,max(created_at) last_at,count(*) n,sum(total) net
    FROM sales WHERE shift_id=s.id AND pharmacy_id=_pharmacy GROUP BY 1) z) a ON true
 LEFT JOIN LATERAL (SELECT max(created_at) last_at FROM shift_events WHERE shift_id=s.id AND action NOT IN ('reminder','activity')) e ON true;
 RETURN jsonb_build_object('server_time',clock_timestamp(),'mine',mine,'shifts',r,'rules',rules,
 'owner',is_pharmacy_owner(_pharmacy),'can_manage',is_pharmacy_owner(_pharmacy) OR has_business_permission(_pharmacy,_branch,'shifts.manage'),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'is_active',b.is_active)),'[]'::jsonb) FROM branches b WHERE pharmacy_id=_pharmacy AND (_branch IS NULL OR b.id=_branch) AND can_access_branch(_pharmacy,b.id)),
 'email_history',(SELECT '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.shift_snapshot(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_snapshot(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.shift_heartbeat(_pharmacy uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Business access denied'; END IF;
 UPDATE employee_shifts SET last_activity_at=now() WHERE pharmacy_id=_pharmacy AND user_id=auth.uid() AND ended_at IS NULL
 AND (last_activity_at IS NULL OR last_activity_at<now()-interval '1 minute');
END $$;
REVOKE ALL ON FUNCTION public.shift_heartbeat(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_heartbeat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.my_open_shift() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT jsonb_build_object('shift',to_jsonb(s),'business',p.name,'business_type',p.business_type,'status',p.status)
 INTO result FROM employee_shifts s JOIN pharmacies p ON p.id=s.pharmacy_id WHERE s.user_id=auth.uid() AND s.ended_at IS NULL;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.my_open_shift() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_open_shift() TO authenticated;

CREATE OR REPLACE FUNCTION public.shift_report_activity(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; ending timestamptz;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.id IS NULL OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Shift access denied'; END IF;
 PERFORM shift_summary(_shift); -- Reuse the existing authoritative permission checks.
 ending:=coalesce(s.ended_at,now());
 RETURN jsonb_build_object(
 'sales',(SELECT count(*) FROM sales WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id),
 'revenue',(SELECT coalesce(sum(total),0) FROM sales WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id),
 'rx',(SELECT count(*) FROM prescriptions WHERE pharmacy_id=s.pharmacy_id AND dispensed_by=s.user_id AND dispensed_at>=s.started_at AND dispensed_at<=ending AND branch_id IS NOT DISTINCT FROM s.branch_id),
 'stock',(SELECT count(*) FROM stock_movements WHERE pharmacy_id=s.pharmacy_id AND created_by=s.user_id AND created_at>=s.started_at AND created_at<=ending AND (s.branch_id IS NULL OR batch_id IN (SELECT id FROM inventory_batches WHERE branch_id=s.branch_id))),
 'unlinkedSales',EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=s.pharmacy_id AND cashier_id=s.user_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND created_at>=s.started_at AND created_at<=ending AND shift_id IS DISTINCT FROM s.id));
END $$;
REVOKE ALL ON FUNCTION public.shift_report_activity(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_report_activity(uuid) TO authenticated;

-- Server-side contract for reports and future performance/rewards integrations.
CREATE OR REPLACE FUNCTION public.shift_time_metrics(_shift uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; rules jsonb; worked numeric; elapsed numeric; approved numeric; overtime numeric; needs_review boolean;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift;
 IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
 PERFORM shift_summary(_shift);
 rules:=shift_rules(s.pharmacy_id);
 elapsed:=greatest(0,extract(epoch from(coalesce(s.ended_at,now())-s.started_at)));
 worked:=greatest(0,floor(elapsed-s.break_seconds-CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(coalesce(s.ended_at,now())-s.break_started_at)) END));
 approved:=least(greatest(0,worked-s.scheduled_minutes*60),s.extended_minutes*60);
 overtime:=greatest(0,worked-(s.scheduled_minutes+s.extended_minutes)*60);
 needs_review:=NOT EXISTS(SELECT 1 FROM profiles WHERE id=s.user_id AND nullif(trim(full_name),'') IS NOT NULL)
 OR coalesce(s.review_status,'none') IN ('pending','flagged','explanation_requested') OR (coalesce(s.review_status,'none')<>'approved' AND (elapsed>(rules->>'forgotten_hours')::int*3600 OR overtime>=(rules->>'manager_review_minutes')::int*60));
 RETURN jsonb_build_object('server_time',now(),'elapsed_seconds',elapsed,'worked_seconds',worked,'approved_overtime_seconds',approved,'unapproved_overtime_seconds',overtime,
 'requires_review',needs_review,'confirmed_seconds',CASE WHEN s.ended_at IS NOT NULL AND NOT needs_review THEN worked ELSE 0 END,
 'provisional_seconds',CASE WHEN s.ended_at IS NULL AND NOT needs_review THEN worked ELSE 0 END,'review_seconds',CASE WHEN needs_review THEN worked ELSE 0 END);
END $$;
REVOKE ALL ON FUNCTION public.shift_time_metrics(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.shift_time_metrics(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_shift_extension(_shift uuid,_minutes int,_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL OR _minutes NOT BETWEEN 1 AND 720 OR coalesce(trim(_note),'')='' THEN RAISE EXCEPTION 'Active shift, minutes and reason required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,note) VALUES(s.id,s.pharmacy_id,auth.uid(),'extension_requested',_minutes,_note);
 PERFORM notify_user(p.owner_id,s.pharmacy_id,'warning','Shift extension requested',_minutes||' minutes requested: '||_note,NULL) FROM pharmacies p WHERE p.id=s.pharmacy_id;
END $$;
CREATE OR REPLACE FUNCTION public.approve_shift_extension(_shift uuid,_minutes int,_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL OR _minutes NOT BETWEEN 1 AND 720 OR coalesce(trim(_note),'')='' THEN RAISE EXCEPTION 'Active shift, minutes and approval reason required'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true);
 UPDATE employee_shifts SET extended_minutes=extended_minutes+_minutes,updated_at=now() WHERE id=s.id;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,note) VALUES(s.id,s.pharmacy_id,auth.uid(),'extension_approved',_minutes,_note);
END $$;
REVOKE ALL ON FUNCTION public.request_shift_extension(uuid,int,text),public.approve_shift_extension(uuid,int,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_shift_extension(uuid,int,text),public.approve_shift_extension(uuid,int,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.administratively_close_shift(_shift uuid,_end timestamptz,_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; latest timestamptz; after_row jsonb;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF s.id IS NULL OR NOT is_pharmacy_owner(s.pharmacy_id) THEN RAISE EXCEPTION 'Business owner review required'; END IF;
 IF coalesce(trim(_reason),'')='' THEN RAISE EXCEPTION 'Verified end time and correction reason required'; END IF;
 IF _end IS NULL OR _end<s.started_at OR _end>now() THEN RAISE EXCEPTION 'End time must be between shift start and server time'; END IF;
 IF s.ended_at IS NOT NULL THEN RAISE EXCEPTION 'This shift is already closed. Use the existing review workflow.'; END IF;
 SELECT max(t) INTO latest FROM (
  SELECT max(created_at) t FROM sales WHERE shift_id=s.id
  UNION ALL SELECT max(created_at) FROM shift_events WHERE shift_id=s.id AND action IN ('start','break','resume','extend','extension_approved')
  UNION ALL SELECT s.break_started_at
  UNION ALL SELECT max(created_at) FROM shift_cash_movements WHERE shift_id=s.id
  UNION ALL SELECT max(created_at) FROM stock_movements WHERE pharmacy_id=s.pharmacy_id AND created_by=s.user_id AND created_at>=s.started_at AND (s.branch_id IS NULL OR batch_id IN (SELECT id FROM inventory_batches WHERE branch_id=s.branch_id))
  UNION ALL SELECT max(dispensed_at) FROM prescriptions WHERE pharmacy_id=s.pharmacy_id AND dispensed_by=s.user_id AND dispensed_at>=s.started_at
 ) v;
 IF _end<latest THEN RAISE EXCEPTION 'End time precedes a recorded transaction, break, or shift event'; END IF;
 UPDATE employee_shifts SET ended_at=_end,status='ended',break_seconds=break_seconds+CASE WHEN break_started_at IS NULL THEN 0 ELSE greatest(0,extract(epoch from(_end-break_started_at)))::int END,
 break_started_at=NULL,review_status='approved',review_note=_reason,reviewed_by=auth.uid(),reviewed_at=now(),updated_at=now()
 WHERE id=s.id RETURNING to_jsonb(employee_shifts.*) INTO after_row;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note,details) VALUES(s.id,s.pharmacy_id,auth.uid(),'administrative_close',_reason,jsonb_build_object('original',to_jsonb(s),'corrected',after_row,'reviewer',auth.uid(),'corrected_at',now()));
END $$;
REVOKE ALL ON FUNCTION public.administratively_close_shift(uuid,timestamptz,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.administratively_close_shift(uuid,timestamptz,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.close_shift_checked(_shift uuid,_counted numeric,_note text,_to_user uuid DEFAULT NULL,_handover_cash numeric DEFAULT 0,_handover jsonb DEFAULT '{}') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() FOR UPDATE;
 IF s.id IS NULL OR NOT user_belongs_to_pharmacy(s.pharmacy_id) THEN RAISE EXCEPTION 'Own shift required'; END IF;
 IF s.ended_at IS NOT NULL THEN RETURN s.id; END IF;
 RETURN close_shift(_counted,_note,_to_user,_handover_cash,_handover);
END $$;
REVOKE ALL ON FUNCTION public.close_shift_checked(uuid,numeric,text,uuid,numeric,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.close_shift_checked(uuid,numeric,text,uuid,numeric,jsonb) TO authenticated;

-- Explicit manual entry point; cached clients cannot use the old automatic start call.
CREATE OR REPLACE FUNCTION public.manual_start_shift(_pharmacy uuid,_branch uuid,_minutes integer,_opening_cash numeric DEFAULT 0,_drawer text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 RETURN start_shift(_pharmacy,_branch,_minutes,_opening_cash,_drawer);
END $$;
REVOKE ALL ON FUNCTION public.manual_start_shift(uuid,uuid,integer,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manual_start_shift(uuid,uuid,integer,numeric,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.start_shift(uuid,uuid,integer,numeric,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_shift_auto_started(uuid) FROM authenticated;

-- Durable, private email outbox. No new shift or role system is introduced.
CREATE TABLE IF NOT EXISTS public.shift_report_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), shift_id uuid NOT NULL REFERENCES employee_shifts(id),
 pharmacy_id uuid NOT NULL REFERENCES pharmacies(id), revision int NOT NULL, payload jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','sent','failed','uncertain')),
 attempts int NOT NULL DEFAULT 0, lease_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 last_error text, sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(shift_id,revision)
);
ALTER TABLE public.shift_report_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shift_report_deliveries FROM anon,authenticated;
GRANT SELECT ON public.shift_report_deliveries TO authenticated;
GRANT ALL ON public.shift_report_deliveries TO service_role;
CREATE POLICY owner_shift_email_history ON public.shift_report_deliveries FOR SELECT TO authenticated USING(is_pharmacy_owner(pharmacy_id));

CREATE OR REPLACE FUNCTION public.queue_shift_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE revision int;
BEGIN
 IF NEW.ended_at IS NOT NULL AND (OLD.ended_at IS DISTINCT FROM NEW.ended_at OR OLD.review_status IS DISTINCT FROM NEW.review_status OR OLD.review_note IS DISTINCT FROM NEW.review_note) THEN
  SELECT coalesce(max(d.revision),0)+1 INTO revision FROM shift_report_deliveries d WHERE shift_id=NEW.id;
  INSERT INTO shift_report_deliveries(shift_id,pharmacy_id,revision,payload) VALUES(NEW.id,NEW.pharmacy_id,revision,jsonb_build_object('shift',to_jsonb(NEW),'summary',shift_summary(NEW.id),'administrative',NEW.reviewed_by IS NOT NULL));
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.queue_shift_report() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER queue_closed_shift_report AFTER UPDATE ON public.employee_shifts FOR EACH ROW EXECUTE FUNCTION public.queue_shift_report();

CREATE OR REPLACE FUNCTION public.claim_shift_reports(_shift uuid DEFAULT NULL) RETURNS SETOF jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d shift_report_deliveries; recipient text;
BEGIN
 FOR d IN SELECT * FROM shift_report_deliveries WHERE (_shift IS NULL OR shift_id=_shift) AND attempts<8 AND next_attempt_at<=now()
 AND (status IN ('pending','failed') OR (status='sending' AND lease_until<now())) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 10 LOOP
  -- Resend idempotency retention is 24h; uncertain old sends require review instead of duplicate mail.
  IF d.status='sending' AND d.created_at<now()-interval '23 hours' THEN
   UPDATE shift_report_deliveries SET status='uncertain',last_error='Delivery outcome requires review after idempotency window' WHERE id=d.id; CONTINUE;
  END IF;
  SELECT u.email INTO recipient FROM pharmacies p JOIN auth.users u ON u.id=p.owner_id WHERE p.id=d.pharmacy_id AND u.email_confirmed_at IS NOT NULL;
  IF recipient IS NULL THEN UPDATE shift_report_deliveries SET status='failed',attempts=attempts+1,last_error='Owner has no confirmed email',next_attempt_at=now()+interval '1 hour' WHERE id=d.id; CONTINUE; END IF;
  UPDATE shift_report_deliveries SET status='sending',attempts=attempts+1,lease_until=now()+interval '5 minutes' WHERE id=d.id;
  RETURN NEXT to_jsonb(d)||jsonb_build_object('recipient',recipient,'business',(SELECT name FROM pharmacies WHERE id=d.pharmacy_id),
   'employee',(SELECT full_name FROM profiles WHERE id=(d.payload->'shift'->>'user_id')::uuid),
   'branch',(SELECT name FROM branches WHERE id=(d.payload->'shift'->>'branch_id')::uuid));
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.claim_shift_reports(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_shift_reports(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.shift_reminders() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; rules jsonb; stage text; worked numeric; owner_id uuid;
BEGIN
 FOR s IN SELECT * FROM employee_shifts WHERE ended_at IS NULL FOR UPDATE SKIP LOCKED LOOP
  SELECT p.settings->'shifts',p.owner_id INTO rules,owner_id FROM pharmacies p WHERE p.id=s.pharmacy_id;
  worked:=extract(epoch from(now()-s.started_at))-s.break_seconds-CASE WHEN s.break_started_at IS NULL THEN 0 ELSE extract(epoch from(now()-s.break_started_at)) END;
  stage:=CASE WHEN now()-s.started_at>make_interval(hours=>coalesce((rules->>'forgotten_hours')::int,24)) THEN 'requires_review'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes+coalesce((rules->>'manager_review_minutes')::int,120))*60 THEN 'manager_review'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes+coalesce((rules->>'overtime_minutes')::int,60))*60 THEN 'overtime'
   WHEN worked>=(s.scheduled_minutes+s.extended_minutes)*60 THEN 'planned_complete' END;
  IF stage IS NOT NULL AND NOT EXISTS(SELECT 1 FROM shift_events e WHERE e.shift_id=s.id AND e.action='reminder' AND e.note=stage) THEN
   INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note) VALUES(s.id,s.pharmacy_id,s.user_id,'reminder',stage);
   PERFORM notify_user(s.user_id,s.pharmacy_id,'warning','Shift '||replace(stage,'_',' '),'Your shift stays open. End it or request an extension when appropriate.',NULL);
   IF stage IN ('manager_review','requires_review') THEN PERFORM notify_user(owner_id,s.pharmacy_id,'warning','Shift requires review','Review shift '||s.id||'. No recorded hours have been changed.',NULL); END IF;
  END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.shift_reminders() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shift_reminders() TO service_role;
