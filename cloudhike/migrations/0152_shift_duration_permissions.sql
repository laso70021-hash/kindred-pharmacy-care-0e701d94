-- The planned duration is captured once, for both manual starts and handovers.
ALTER TABLE public.employee_shifts ALTER COLUMN scheduled_minutes SET DEFAULT 750;
CREATE POLICY shift_updates_require_rpc ON public.employee_shifts AS RESTRICTIVE FOR UPDATE
 USING (current_setting('afyadawa.rpc_definer',true)='on')
 WITH CHECK (current_setting('afyadawa.rpc_definer',true)='on');

-- Platform-wide support access alone is not an assignment to manage working hours.
CREATE FUNCTION afyadawa_private.can_adjust_shift_time(_pharmacy uuid,_branch uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT coalesce(auth.uid() IS NOT NULL AND pharmacy_is_current(_pharmacy)
   AND has_business_permission(_pharmacy,_branch,'shifts.manage',true)
   AND (is_pharmacy_owner(_pharmacy) OR NOT is_platform_admin()),false)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.can_adjust_shift_time(uuid,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.enforce_owner_shift_duration()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE rules jsonb;
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.scheduled_minutes IS NOT DISTINCT FROM OLD.scheduled_minutes THEN RETURN NEW; END IF;
   IF OLD.ended_at IS NOT NULL OR NOT afyadawa_private.can_adjust_shift_time(OLD.pharmacy_id,OLD.branch_id) THEN
     RAISE EXCEPTION 'Shift management permission required' USING ERRCODE='42501';
   END IF;
 ELSE
   SELECT settings->'shifts' INTO rules FROM pharmacies WHERE id=NEW.pharmacy_id;
   NEW.scheduled_minutes:=coalesce((rules->'employee_minutes'->>NEW.user_id::text)::int,
     (rules->'branch_shift_minutes'->>NEW.branch_id::text)::int,
     (rules->>'default_shift_minutes')::int,750);
 END IF;
 IF NEW.scheduled_minutes IS NULL OR NEW.scheduled_minutes NOT BETWEEN 60 AND 960 THEN
   RAISE EXCEPTION 'Shift duration must be 60 to 960 minutes';
 END IF;
 RETURN NEW;
END $$;

-- Keep full operating hours, employee overrides and time history owner-controlled.
-- Only the scoped RPC below can mark a duration-only change.
CREATE OR REPLACE FUNCTION public.protect_owner_shift_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE duration_keys text[]:=ARRAY['default_shift_minutes','branch_shift_minutes'];
BEGIN
 IF NEW.settings->'shifts' IS DISTINCT FROM OLD.settings->'shifts' AND auth.uid() IS NOT NULL
    AND NOT is_pharmacy_owner(OLD.id) THEN
   IF current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on'
      OR current_setting('afyadawa.duration_write',true) IS DISTINCT FROM OLD.id::text
      OR (coalesce(NEW.settings->'shifts','{}')-duration_keys)
         IS DISTINCT FROM (coalesce(OLD.settings->'shifts','{}')-duration_keys) THEN
     RAISE EXCEPTION 'Only the business owner can change operating hours' USING ERRCODE='42501';
   END IF;
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.save_shift_duration(_pharmacy uuid,_branch uuid,_minutes integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 marker text:=coalesce(current_setting('afyadawa.duration_write',true),'');
 rules jsonb; overrides jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT afyadawa_private.can_adjust_shift_time(_pharmacy,_branch)
    OR (_branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active)) THEN
   RAISE EXCEPTION 'Shift management permission required for this scope' USING ERRCODE='42501';
 END IF;
 IF (_branch IS NULL AND _minutes IS NULL) OR _minutes NOT BETWEEN 60 AND 960 THEN
   RAISE EXCEPTION 'Shift duration must be 60 to 960 minutes';
 END IF;
 SELECT coalesce(settings->'shifts','{}') INTO STRICT rules FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF _branch IS NULL THEN
   rules:=jsonb_set(rules,'{default_shift_minutes}',to_jsonb(_minutes));
 ELSE
   overrides:=coalesce(rules->'branch_shift_minutes','{}');
   overrides:=CASE WHEN _minutes IS NULL THEN overrides-_branch::text
     ELSE jsonb_set(overrides,ARRAY[_branch::text],to_jsonb(_minutes)) END;
   rules:=jsonb_set(rules,'{branch_shift_minutes}',overrides);
 END IF;
 PERFORM set_config('afyadawa.duration_write',_pharmacy::text,true);
 UPDATE pharmacies SET settings=jsonb_set(coalesce(settings,'{}'),'{shifts}',rules),updated_at=now() WHERE id=_pharmacy;
 PERFORM set_config('afyadawa.duration_write',marker,true);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
END $$;
REVOKE ALL ON FUNCTION public.save_shift_duration(uuid,uuid,integer) FROM PUBLIC;

CREATE OR REPLACE FUNCTION afyadawa_private.shift_deadline(_shift uuid,_start timestamptz,_approved integer)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT _start + make_interval(mins=>coalesce((SELECT scheduled_minutes FROM employee_shifts WHERE id=_shift),750)
   +coalesce(_approved,0)
   +coalesce((SELECT sum(minutes)::int FROM shift_events WHERE shift_id=_shift AND action='continue_shift'),0))
$$;

DO $migration$
DECLARE d text; needle text; proc regprocedure;
BEGIN
 d:=pg_get_functiondef('public.preserve_business_time_history()'::regprocedure);
 needle:='IF auth.uid() IS NOT NULL AND NOT is_pharmacy_owner(OLD.id) THEN';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Business time guard changed'; END IF;
 EXECUTE replace(d,needle,'IF auth.uid() IS NOT NULL AND NOT is_pharmacy_owner(OLD.id)
   AND current_setting(''afyadawa.duration_write'',true) IS DISTINCT FROM OLD.id::text THEN');

 d:=pg_get_functiondef('public.validate_owner_shift_durations()'::regprocedure);
 needle:='IF (rules->''employee_minutes'') IS NOT NULL THEN';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Duration validation changed'; END IF;
 EXECUTE replace(d,needle,$patch$
 FOR item IN SELECT key,value FROM jsonb_each_text(coalesce(rules->'branch_shift_minutes','{}')) LOOP
   IF item.value IS NULL OR item.value !~ '^[0-9]+$' OR item.value::numeric NOT BETWEEN 60 AND 960
      OR NOT EXISTS(SELECT 1 FROM branches WHERE pharmacy_id=NEW.id AND id::text=item.key) THEN
     RAISE EXCEPTION 'Invalid branch duration or business';
   END IF;
 END LOOP;
 $patch$||needle);

 d:=pg_get_functiondef('afyadawa_auth_impl.source_e33b3e60e077e48a99f9(uuid)'::regprocedure);
 needle:='SELECT jsonb_build_object(''timezone''';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Shift defaults changed'; END IF;
 EXECUTE replace(d,needle,'SELECT jsonb_build_object(''default_shift_minutes'',750,''timezone''');
 FOREACH proc IN ARRAY ARRAY[
   'afyadawa_auth_impl.source_20bc95a8829925a8381f(uuid,uuid,integer,numeric,text)'::regprocedure,
   'afyadawa_auth_impl.source_a32331c58910434a9566(uuid,numeric,text,integer)'::regprocedure] LOOP
   d:=pg_get_functiondef(proc);
   EXECUTE replace(d,'COALESCE(_minutes, 480)','COALESCE(_minutes, 750)');
 END LOOP;

 d:=pg_get_functiondef('afyadawa_private.end_due_shifts(boolean)'::regprocedure);
 needle:='s.started_at<=clock_timestamp()-interval ''12 hours 30 minutes''';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Timer filter changed'; END IF;
 EXECUTE replace(d,needle,'s.started_at+make_interval(mins=>s.scheduled_minutes)<=clock_timestamp()');

 FOREACH proc IN ARRAY ARRAY['public.extend_own_shift(uuid,timestamptz)'::regprocedure,
    'afyadawa_auth_impl.source_ef82c93063bf7695e5c9(uuid,integer,text)'::regprocedure,
    'afyadawa_auth_impl.source_44af83f6cbcbdd22c2ee(uuid,text,uuid,integer,uuid,text)'::regprocedure] LOOP
   d:=pg_get_functiondef(proc);
   needle:=CASE WHEN proc='public.extend_own_shift(uuid,timestamptz)'::regprocedure
     THEN 'PERFORM require_business_permission(s.pharmacy_id,s.branch_id,''shifts.view'',true);'
     WHEN proc='afyadawa_auth_impl.source_ef82c93063bf7695e5c9(uuid,integer,text)'::regprocedure
     THEN 'PERFORM require_business_permission(s.pharmacy_id,s.branch_id,''shifts.manage'',true);'
     ELSE 'PERFORM require_business_permission(_pharmacy,s.branch_id,''shifts.manage'',true);' END;
   IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Extension guard changed for %',proc; END IF;
   EXECUTE replace(d,needle,needle||$patch$
     IF NOT afyadawa_private.can_adjust_shift_time(s.pharmacy_id,s.branch_id) THEN
       RAISE EXCEPTION 'Shift management permission required' USING ERRCODE='42501';
     END IF;
   $patch$);
 END LOOP;
END $migration$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,
 'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),
 'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),
 'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated')))
 FROM pg_proc p WHERE p.oid='public.save_shift_duration(uuid,uuid,integer)'::regprocedure)) WHERE singleton;
