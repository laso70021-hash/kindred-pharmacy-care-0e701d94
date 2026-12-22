-- Attendance stops independently of a blind cash declaration. The manager's
-- overtime approval is separate from the employee's choice to keep working.
CREATE INDEX shift_end_events ON public.shift_events(shift_id,action)
 WHERE action IN ('end_now','auto_end','continue_shift');

CREATE FUNCTION afyadawa_private.shift_deadline(_shift uuid,_start timestamptz,_approved integer)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT _start + make_interval(mins=>750+coalesce(_approved,0)+
   coalesce((SELECT sum(minutes)::int FROM shift_events WHERE shift_id=_shift AND action='continue_shift'),0))
$$;
CREATE FUNCTION afyadawa_private.awaiting_declaration(_shift uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM shift_events WHERE shift_id=_shift AND action IN ('end_now','auto_end'))
    AND NOT EXISTS(SELECT 1 FROM shift_declarations WHERE shift_id=_shift)
$$;

CREATE FUNCTION public.extend_own_shift(_shift uuid,_deadline timestamptz) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 s employee_shifts; deadline timestamptz; t timestamptz; maximum timestamptz;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL OR NOT coalesce(user_belongs_to_pharmacy(s.pharmacy_id),false)
    OR (s.branch_id IS NOT NULL AND NOT coalesce(can_access_branch(s.pharmacy_id,s.branch_id),false))
 THEN RAISE EXCEPTION 'Own assigned shift required' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
 deadline:=afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes);
 t:=clock_timestamp();
 IF deadline IS DISTINCT FROM _deadline OR t<deadline-interval '30 minutes' OR t>=deadline THEN
   RAISE EXCEPTION 'This extension window has changed. Refresh your shift.';
 END IF;
 maximum:=s.started_at+make_interval(hours=>coalesce((afyadawa_private.operation_policy(
   s.pharmacy_id,s.user_id,s.branch_id)->>'maximum_hours')::int,24),mins=>s.extended_minutes);
 IF deadline+interval '30 minutes'>maximum THEN RAISE EXCEPTION 'tell manager to extend time'; END IF;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,created_at,note,details)
 VALUES(s.id,s.pharmacy_id,auth.uid(),'continue_shift',30,t,'Employee continued during the closing window',
    jsonb_build_object('previous_deadline',deadline,'deadline',deadline+interval '30 minutes'));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN deadline+interval '30 minutes';
END $$;

CREATE FUNCTION afyadawa_private.stop_attendance(_shift uuid,_actor uuid,_rollout boolean DEFAULT false)
RETURNS timestamptz LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; deadline timestamptz; t timestamptz; stopped timestamptz;
BEGIN
 SELECT * INTO STRICT s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF s.ended_at IS NOT NULL THEN RETURN s.ended_at; END IF;
 deadline:=afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes);
 t:=clock_timestamp();
 IF _actor IS NULL AND t<deadline THEN RETURN NULL; END IF;
 -- Never backdate a shift that predates the rollout beyond recorded business.
 stopped:=CASE WHEN _rollout THEN t ELSE least(t,deadline) END;
 UPDATE employee_shifts SET status='ended',ended_at=stopped,
   break_seconds=break_seconds+CASE WHEN break_started_at IS NULL THEN 0 ELSE
     greatest(0,floor(extract(epoch FROM stopped-break_started_at))::int) END,break_started_at=NULL,
   review_status='pending',review_note='Attendance ended. Cash declaration pending.',updated_at=t
 WHERE id=s.id;
 INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note,created_at,details)
 VALUES(s.id,s.pharmacy_id,_actor,CASE WHEN _actor IS NULL THEN 'auto_end' ELSE 'end_now' END,
    'Attendance ended. Cash declaration pending.',t,
    jsonb_build_object('ended_at',stopped,'deadline',deadline,'rollout',_rollout,'cashier',s.user_id));
 RETURN stopped;
END $$;

CREATE FUNCTION public.end_shift_now(_shift uuid) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 s employee_shifts; stopped timestamptz;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF auth.uid() IS NULL OR s.id IS NULL THEN RAISE EXCEPTION 'Shift unavailable' USING ERRCODE='42501'; END IF;
 IF NOT coalesce(is_platform_admin(),false) THEN
   IF NOT coalesce(user_belongs_to_pharmacy(s.pharmacy_id),false) OR
     (s.branch_id IS NOT NULL AND NOT coalesce(can_access_branch(s.pharmacy_id,s.branch_id),false)) THEN
     RAISE EXCEPTION 'Assigned branch required' USING ERRCODE='42501';
   END IF;
   PERFORM require_business_permission(s.pharmacy_id,s.branch_id,
     CASE WHEN s.user_id=auth.uid() THEN 'shifts.view' ELSE 'shifts.manage' END,true);
 END IF;
 stopped:=afyadawa_private.stop_attendance(s.id,auth.uid());
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN stopped;
END $$;

CREATE TABLE afyadawa_private.shift_timer (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 last_run timestamptz NOT NULL, last_closed integer NOT NULL, last_blocked integer NOT NULL
);
REVOKE ALL ON afyadawa_private.shift_timer FROM PUBLIC;
CREATE FUNCTION afyadawa_private.end_due_shifts(_rollout boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 item record; closed integer:=0; blocked integer:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('afyadawa.shift_timer')) THEN RETURN 0; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 FOR item IN SELECT s.id FROM employee_shifts s WHERE s.ended_at IS NULL
   AND s.started_at<=clock_timestamp()-interval '12 hours 30 minutes'
   AND afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes)<=clock_timestamp()
   ORDER BY started_at FOR UPDATE SKIP LOCKED LOOP
   BEGIN
     IF afyadawa_private.stop_attendance(item.id,NULL,_rollout) IS NOT NULL THEN closed:=closed+1; END IF;
   EXCEPTION WHEN SQLSTATE 'PST03' THEN
     -- Outstanding signed outage certificates retain their reconciliation barrier.
     blocked:=blocked+1;
   END;
 END LOOP;
 INSERT INTO afyadawa_private.shift_timer VALUES(true,clock_timestamp(),closed,blocked)
 ON CONFLICT(singleton) DO UPDATE SET last_run=excluded.last_run,last_closed=excluded.last_closed,last_blocked=excluded.last_blocked;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN closed;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.end_due_shifts(boolean),afyadawa_private.stop_attendance(uuid,uuid,boolean),
 afyadawa_private.shift_deadline(uuid,timestamptz,integer),afyadawa_private.awaiting_declaration(uuid),
 public.extend_own_shift(uuid,timestamptz),public.end_shift_now(uuid) FROM PUBLIC;

-- Retain the same permission-filtered shift snapshot for both sides of
-- reconciliation, including the cashier's request after their clock stops.
CREATE OR REPLACE FUNCTION afyadawa_private.shift_closing_request(_row jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT CASE WHEN _row->>'id' IS NULL THEN _row
   WHEN _row->>'ended_at' IS NOT NULL AND NOT afyadawa_private.awaiting_declaration((_row->>'id')::uuid) THEN _row
   ELSE _row || jsonb_build_object('awaiting_declaration',_row->>'ended_at' IS NOT NULL,
     'auto_end_at',afyadawa_private.shift_deadline((_row->>'id')::uuid,(_row->>'started_at')::timestamptz,(_row->>'extended_minutes')::int))
   || coalesce((SELECT jsonb_build_object('closing_extension',jsonb_build_object(
       'id',e.id,'receipts',e.details->'receipts','deadline',e.details->>'deadline',
       'approved',EXISTS(SELECT 1 FROM shift_events a WHERE a.shift_id=e.shift_id
         AND a.action='close_extension_authorized' AND a.details->>'request'=e.id::text)))
     FROM shift_events e WHERE e.shift_id=(_row->>'id')::uuid AND e.action='close_extension_requested'
       AND (e.actor_id=auth.uid() OR has_business_permission(e.pharmacy_id,(_row->>'branch_id')::uuid,'shifts.manage'))
     ORDER BY e.created_at DESC LIMIT 1),'{}'::jsonb) END
$$;

-- An ended till can accept only a pre-end, explicitly authorized receipt
-- with the original actor, business, branch and shift, even during a later shift.
DO $migration$
DECLARE d text; needle text;
BEGIN
 d:=pg_get_functiondef('public.resolve_shift_close_extension(uuid,jsonb,uuid,text)'::regprocedure);
 needle:='WHERE id=_shift AND ended_at IS NULL FOR UPDATE;';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Extension boundary changed'; END IF;
 d:=replace(d,needle,'WHERE id=_shift FOR UPDATE;
 IF s.ended_at IS NOT NULL AND NOT afyadawa_private.awaiting_declaration(s.id) THEN
   RAISE EXCEPTION ''Shift already reconciled''; END IF;');
 d:=replace(d,'IF clock_timestamp()<=deadline THEN',
   'deadline:=least(deadline,s.ended_at,afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes));
    IF s.ended_at IS NULL AND clock_timestamp()<deadline THEN');
 EXECUTE d;

 d:=pg_get_functiondef('public.link_sale_to_shift()'::regprocedure);
 needle:='policy:=afyadawa_private.operation_policy(NEW.pharmacy_id,NEW.cashier_id,NEW.branch_id);';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Sale assignment boundary changed'; END IF;
 d:=replace(d,needle,$patch$
   IF nullif(current_setting('afyadawa.expected_shift',true),'') IS NOT NULL THEN
     SELECT * INTO s FROM employee_shifts WHERE id=current_setting('afyadawa.expected_shift')::uuid
       AND user_id=auth.uid() AND user_id=NEW.cashier_id AND branch_id=NEW.branch_id
       AND pharmacy_id=NEW.pharmacy_id FOR UPDATE;
     IF NOT FOUND THEN RAISE EXCEPTION 'The original shift is no longer active. Ask a manager to reconcile this receipt.'; END IF;
     IF s.ended_at IS NOT NULL THEN
       IF NOT afyadawa_private.awaiting_declaration(s.id)
          OR NOT coalesce(current_setting('afyadawa.receipt_time',true)::timestamptz BETWEEN s.started_at AND s.ended_at,false)
          OR (NEW.shift_id IS NOT NULL AND NEW.shift_id<>s.id) THEN
         RAISE EXCEPTION 'Receipt outside the original shift. Ask a manager to verify it.';
       END IF;
       INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,details,created_at)
       SELECT s.id,s.pharmacy_id,auth.uid(),'close_extension_used',
         jsonb_build_object('approval',a.id,'receipt',current_setting('afyadawa.close_receipt',true),'sale',NEW.id),
         clock_timestamp()
       FROM shift_events a WHERE a.shift_id=s.id AND a.action='close_extension_authorized'
         AND a.pharmacy_id=s.pharmacy_id AND a.details->>'cashier'=s.user_id::text
         AND a.details->>'branch'=s.branch_id::text
         AND (a.details->'receipts') ? current_setting('afyadawa.close_receipt',true)
       ORDER BY a.created_at DESC LIMIT 1;
       IF NOT FOUND THEN RAISE EXCEPTION 'Shift ended. Request receipt approval in Shifts.'; END IF;
       NEW.shift_id:=s.id;
       PERFORM set_config('afyadawa.settled_shift',s.id::text,true);
       RETURN NEW;
     END IF;
   END IF;
 $patch$||needle);
 needle:='IF s.status=''on_break'' THEN';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Sale time guard changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   IF clock_timestamp()>=afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes) THEN
     RAISE EXCEPTION 'Shift ended. Request receipt approval in Shifts.';
   END IF;
 $patch$||needle);

 d:=pg_get_functiondef('afyadawa_private.supplier_sale_shift(uuid,uuid)'::regprocedure);
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Supplier time guard changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   IF clock_timestamp()>=afyadawa_private.shift_deadline(s.id,s.started_at,s.extended_minutes) THEN
     RAISE EXCEPTION 'Shift ended. Start a new shift to continue.';
   END IF;
 $patch$||needle);

 -- Reuse all blind validation, permissions, locking, payment and retry checks.
 -- The declaration time may be later, but attendance and approved hours stay fixed.
 d:=pg_get_functiondef('afyadawa_auth_impl.source_26e7f8ac52147eda5a62(uuid,numeric,numeric,numeric,numeric,text,uuid,uuid,numeric)'::regprocedure);
 needle:='IF s.ended_at IS NOT NULL THEN RAISE EXCEPTION ''This shift is already closed''; END IF;';
 IF strpos(d,needle)=0 OR strpos(d,'ended_at=t,')=0 OR strpos(d,'IF FOUND THEN')=0 THEN
   RAISE EXCEPTION 'Declaration boundary changed'; END IF;
 d:=replace(d,needle,$patch$
   IF s.ended_at IS NOT NULL AND (_to IS NOT NULL OR NOT afyadawa_private.awaiting_declaration(s.id)) THEN
     RAISE EXCEPTION 'This shift is already closed';
   END IF;
   IF s.ended_at IS NOT NULL AND EXISTS(
     SELECT 1 FROM shift_events e CROSS JOIN LATERAL jsonb_array_elements_text(e.details->'receipts') r(id)
     WHERE e.shift_id=s.id AND e.action='close_extension_requested' AND NOT EXISTS(
       SELECT 1 FROM offline_operations o JOIN sales v ON v.id=(o.result->>'id')::uuid
       WHERE o.id=r.id::uuid AND o.user_id=s.user_id AND o.kind='sale' AND o.pharmacy_id=s.pharmacy_id
         AND o.branch_id=s.branch_id AND v.shift_id=s.id AND v.cashier_id=s.user_id)
   ) THEN RAISE EXCEPTION 'Sync the approved receipts on the original device before submitting cash counts.'; END IF;
 $patch$);
 d:=replace(d,'IF FOUND THEN','IF FOUND AND s.ended_at IS NULL THEN');
 d:=replace(d,'ended_at=t,','ended_at=coalesce(s.ended_at,t),
   review_note=CASE WHEN s.ended_at IS NOT NULL THEN ''Cash declaration submitted after attendance ended.'' ELSE s.review_note END,');
 EXECUTE d;
END $migration$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,
 'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),
 'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),
 'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated')))
 FROM pg_proc p WHERE p.oid IN ('public.extend_own_shift(uuid,timestamptz)'::regprocedure,
 'public.end_shift_now(uuid)'::regprocedure))) WHERE singleton;
