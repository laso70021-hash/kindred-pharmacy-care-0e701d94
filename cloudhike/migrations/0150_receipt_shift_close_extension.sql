-- A manager can authorize a finite set of pending receipts for one open shift.
-- Only the actual blind close records the additional minutes. Ordinary sales,
-- breaks, overnight restrictions and fixed-duration extensions remain unchanged.
CREATE INDEX IF NOT EXISTS shift_close_extension_events
 ON public.shift_events(shift_id,created_at DESC)
 WHERE action IN ('close_extension_requested','close_extension_authorized','close_extension_used');

CREATE FUNCTION public.resolve_shift_close_extension(_shift uuid,_receipts jsonb,_request uuid,_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE
 prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
 s employee_shifts; e shift_events; ids jsonb; result jsonb; deadline timestamptz;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO s FROM employee_shifts WHERE id=_shift AND ended_at IS NULL FOR UPDATE;
 IF auth.uid() IS NULL OR s.id IS NULL OR NOT coalesce(user_belongs_to_pharmacy(s.pharmacy_id),false)
    OR NOT coalesce(can_access_branch(s.pharmacy_id,s.branch_id),false) THEN
   RAISE EXCEPTION 'Active assigned branch required' USING ERRCODE='42501';
 END IF;
 IF _request IS NULL THEN
   IF s.user_id<>auth.uid() THEN RAISE EXCEPTION 'Only the cashier can request closing time' USING ERRCODE='42501'; END IF;
   PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.view',true);
   IF jsonb_typeof(_receipts) IS DISTINCT FROM 'array' OR jsonb_array_length(_receipts) NOT BETWEEN 1 AND 500
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(_receipts) x WHERE try_uuid(x) IS NULL) THEN
     RAISE EXCEPTION 'Select pending receipts from this shift';
   END IF;
   SELECT jsonb_agg(DISTINCT x::uuid ORDER BY x::uuid) INTO ids FROM jsonb_array_elements_text(_receipts) x;
 ELSE
   PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true);
   IF coalesce(trim(_note),'')='' OR length(_note)>500 THEN RAISE EXCEPTION 'Approval reason required'; END IF;
 END IF;
 deadline:=s.started_at+make_interval(hours=>coalesce((afyadawa_private.operation_policy(
   s.pharmacy_id,s.user_id,s.branch_id)->>'maximum_hours')::int,24),mins=>s.extended_minutes);
 IF clock_timestamp()<=deadline THEN RAISE EXCEPTION 'Shift time is already available. Retry sync.'; END IF;
 SELECT * INTO e FROM shift_events WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id
   AND action='close_extension_requested' ORDER BY created_at DESC LIMIT 1;
 IF _request IS NULL THEN
   IF e.id IS NULL OR e.details->'receipts' IS DISTINCT FROM ids THEN
     INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note,details,created_at)
       VALUES(s.id,s.pharmacy_id,auth.uid(),'close_extension_requested','Pending sales at shift close',
         jsonb_build_object('receipts',ids,'branch',s.branch_id,'deadline',deadline),clock_timestamp()) RETURNING * INTO e;
   END IF;
 ELSE
   IF e.id IS DISTINCT FROM _request OR e.actor_id IS DISTINCT FROM s.user_id
     OR e.details->>'branch' IS DISTINCT FROM s.branch_id::text THEN
     RAISE EXCEPTION 'Closing request changed. Refresh the shift before approving.';
   END IF;
   IF NOT EXISTS(SELECT 1 FROM shift_events WHERE shift_id=s.id AND action='close_extension_authorized'
       AND details->>'request'=e.id::text) THEN
     INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,note,details,created_at)
       VALUES(s.id,s.pharmacy_id,auth.uid(),'close_extension_authorized',trim(_note),
         e.details||jsonb_build_object('request',e.id,'cashier',s.user_id),clock_timestamp());
   END IF;
 END IF;
 result:=jsonb_build_object('id',e.id,'receipts',e.details->'receipts','deadline',deadline,
   'approved',EXISTS(SELECT 1 FROM shift_events WHERE shift_id=s.id AND action='close_extension_authorized'
      AND details->>'request'=e.id::text));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.resolve_shift_close_extension(uuid,jsonb,uuid,text) FROM PUBLIC;

-- Augment only the shifts that the existing snapshot already allows the actor
-- to see. Neither the request nor its approval exposes payment details.
CREATE FUNCTION afyadawa_private.shift_closing_request(_row jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT CASE WHEN _row->>'id' IS NULL OR _row->>'ended_at' IS NOT NULL THEN _row ELSE
   _row || coalesce((SELECT jsonb_build_object('closing_extension',jsonb_build_object(
       'id',e.id,'receipts',e.details->'receipts','deadline',e.details->>'deadline',
       'approved',EXISTS(SELECT 1 FROM shift_events a WHERE a.shift_id=e.shift_id
         AND a.action='close_extension_authorized' AND a.details->>'request'=e.id::text)))
     FROM shift_events e WHERE e.shift_id=(_row->>'id')::uuid AND e.action='close_extension_requested'
       AND (e.actor_id=auth.uid() OR has_business_permission(e.pharmacy_id,(_row->>'branch_id')::uuid,'shifts.manage'))
     ORDER BY e.created_at DESC LIMIT 1),'{}'::jsonb) END
$$;
REVOKE ALL ON FUNCTION afyadawa_private.shift_closing_request(jsonb) FROM PUBLIC;

-- Keep the native definer wrappers, signatures and validation paths in place.
DO $migration$
DECLARE d text; needle text;
BEGIN
 d:=pg_get_functiondef('afyadawa_auth_impl.source_b79c60b124a564dbad0a(uuid,uuid)'::regprocedure);
 needle:='RETURN result||jsonb_build_object(''shifts'',cleaned,';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Shift snapshot boundary changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   SELECT coalesce(jsonb_agg(afyadawa_private.shift_closing_request(v) ORDER BY n),'[]'::jsonb)
     INTO cleaned FROM jsonb_array_elements(cleaned) WITH ORDINALITY AS items(v,n);
   RETURN result||jsonb_build_object('mine',afyadawa_private.shift_closing_request(result->'mine'),'shifts',cleaned,$patch$);

 d:=pg_get_functiondef('public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure);
 needle:='answer:= afyadawa_auth_impl.source_e98a8e88c1993bec47b7($1,$2,$3,$4,$5,$6);';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Receipt sync boundary changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   PERFORM set_config('afyadawa.close_receipt',CASE WHEN _kind='sale' THEN _id::text ELSE '' END,true);
   answer:= afyadawa_auth_impl.source_e98a8e88c1993bec47b7($1,$2,$3,$4,$5,$6);
   PERFORM set_config('afyadawa.close_receipt','',true);$patch$);

 d:=pg_get_functiondef('public.link_sale_to_shift()'::regprocedure);
 needle:='RAISE EXCEPTION ''Maximum shift duration reached; end the shift or request an approved extension'';';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Shift duration guard changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,details,created_at)
   SELECT s.id,s.pharmacy_id,auth.uid(),'close_extension_used',
     jsonb_build_object('approval',a.id,'receipt',current_setting('afyadawa.close_receipt',true),'sale',NEW.id),
     clock_timestamp()
   FROM shift_events a WHERE a.shift_id=s.id AND a.action='close_extension_authorized'
     AND a.pharmacy_id=s.pharmacy_id AND s.user_id=auth.uid() AND a.details->>'cashier'=s.user_id::text
     AND a.details->>'branch'=s.branch_id::text
     AND (a.details->'receipts') ? current_setting('afyadawa.close_receipt',true)
   ORDER BY a.created_at DESC LIMIT 1;
   IF NOT FOUND THEN RAISE EXCEPTION 'Maximum shift duration reached. tell manager to extend time'; END IF;
 $patch$);

 d:=pg_get_functiondef('afyadawa_auth_impl.source_26e7f8ac52147eda5a62(uuid,numeric,numeric,numeric,numeric,text,uuid,uuid,numeric)'::regprocedure);
 needle:='INSERT INTO shift_declarations(shift_id,pharmacy_id,branch_id,user_id,cash,mobile,card,bank,notes,submitted_at,request_id,request)';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Blind close timestamp boundary changed'; END IF;
 EXECUTE replace(d,needle,$patch$
   -- The row is locked and repeated declarations have already returned. Round
   -- up only the uncovered interval, preserving all previous approved minutes.
   DECLARE approval shift_events; extra integer; deadline timestamptz;
   BEGIN
     -- Another device must not close the shift while the cashier's approved
     -- receipts are still unconfirmed on the original device.
     IF EXISTS(
       SELECT 1 FROM shift_events a CROSS JOIN LATERAL jsonb_array_elements_text(a.details->'receipts') r(id)
       WHERE a.shift_id=s.id AND a.action='close_extension_authorized' AND NOT EXISTS(
         SELECT 1 FROM offline_operations o JOIN sales v ON v.id=(o.result->>'id')::uuid
         WHERE o.id=r.id::uuid AND o.user_id=s.user_id AND o.kind='sale' AND o.pharmacy_id=s.pharmacy_id
           AND o.branch_id=s.branch_id AND v.shift_id=s.id AND v.cashier_id=s.user_id
       )
     ) THEN RAISE EXCEPTION 'Sync the approved receipts on the original device before ending the shift.'; END IF;
     SELECT a.* INTO approval FROM shift_events u JOIN shift_events a ON a.id=(u.details->>'approval')::uuid
       WHERE u.shift_id=s.id AND u.action='close_extension_used' AND u.actor_id=s.user_id
         AND a.shift_id=s.id AND a.action='close_extension_authorized' ORDER BY u.created_at DESC LIMIT 1;
     IF FOUND THEN
       deadline:=s.started_at+make_interval(hours=>coalesce((afyadawa_private.operation_policy(
          s.pharmacy_id,s.user_id,s.branch_id)->>'maximum_hours')::int,24),mins=>s.extended_minutes);
       extra:=greatest(0,ceil(extract(epoch FROM t-deadline)/60)::integer);
       IF extra>0 THEN
         UPDATE employee_shifts SET extended_minutes=extended_minutes+extra WHERE id=s.id;
         INSERT INTO shift_events(shift_id,pharmacy_id,actor_id,action,minutes,note,details,created_at)
           VALUES(s.id,s.pharmacy_id,approval.actor_id,'extension_approved',extra,approval.note,
             jsonb_build_object('approval',approval.id,'deadline',deadline,'through',t),t);
       END IF;
     END IF;
   END;
   $patch$||needle);
END $migration$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (document->'functions')||(SELECT jsonb_build_array(jsonb_build_object('schema','public','name',p.proname,
 'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),
 'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),
 'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated')))
 FROM pg_proc p WHERE p.oid='public.resolve_shift_close_extension(uuid,jsonb,uuid,text)'::regprocedure)) WHERE singleton;
