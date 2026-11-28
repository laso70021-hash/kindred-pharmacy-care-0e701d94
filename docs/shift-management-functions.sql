CREATE OR REPLACE FUNCTION public.start_shift(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); new_id uuid; t timestamptz := now();
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'shifts.view',true);
  IF _minutes IS NULL OR _minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Planned shift must be 1 to 16 hours'; END IF;
  IF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active branch in this business'; END IF;
  IF _branch IS NULL AND NOT (is_pharmacy_owner(_pharmacy) OR is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=uid AND is_active AND employment_status<>'inactive' AND organization_access AND branch_id IS NULL AND coalesce(cardinality(branch_ids),0)=0)) THEN RAISE EXCEPTION 'Select an assigned branch'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
  SELECT id INTO new_id FROM employee_shifts WHERE user_id=uid AND ended_at IS NULL AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM _branch;
  IF new_id IS NOT NULL THEN RETURN new_id; END IF;
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  IF _branch IS NOT NULL AND NOT public.can_access_branch(_pharmacy, _branch) THEN RAISE EXCEPTION 'No access to this branch'; END IF;
  IF COALESCE(_opening_cash, 0) < 0 THEN RAISE EXCEPTION 'Opening cash cannot be negative'; END IF;
  IF EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND handover_to = uid AND accepted_at IS NULL AND status = 'transferred') THEN
    RAISE EXCEPTION 'You have a pending handover — accept it first'; END IF;
  IF _drawer IS NOT NULL AND trim(_drawer) <> '' AND EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND ended_at IS NULL AND lower(drawer_label) = lower(trim(_drawer)) AND COALESCE(branch_id::text,'') = COALESCE(_branch::text,'')) THEN
    RAISE EXCEPTION 'That cash drawer is already in use'; END IF;
  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, opening_cash, drawer_label)
    VALUES (_pharmacy, _branch, uid, t, GREATEST(COALESCE(_minutes, 480), 30), COALESCE(_opening_cash, 0), NULLIF(trim(_drawer), ''))
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'You already have an open shift'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, _pharmacy, uid, 'start', _minutes, 'Opening cash ' || COALESCE(_opening_cash,0));
  RETURN new_id;
END $function$;

CREATE OR REPLACE FUNCTION public.shift_action(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid; mgr boolean;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,coalesce(_branch,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND can_access_branch(_pharmacy,id) ORDER BY is_main DESC,created_at LIMIT 1)),'shifts.view',true);

  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  mgr := public.is_pharmacy_owner(_pharmacy) OR public.has_pharmacy_role(_pharmacy, ARRAY['manager']::public.user_role[]);

  IF _action='start' THEN RAISE EXCEPTION 'Automatic start is disabled. Reload and use the manual Start Shift button.'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND pharmacy_id = _pharmacy AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;

  IF _action = 'break' THEN
    IF s.status = 'on_break' THEN RAISE EXCEPTION 'Already on break'; END IF;
    UPDATE public.employee_shifts SET status = 'on_break', break_started_at = t, updated_at = t WHERE id = s.id;
  ELSIF _action = 'resume' THEN
    IF s.status <> 'on_break' THEN RAISE EXCEPTION 'Not on break'; END IF;
    UPDATE public.employee_shifts SET status = 'active', break_seconds = break_seconds + EXTRACT(EPOCH FROM t - break_started_at)::int, break_started_at = NULL, updated_at = t WHERE id = s.id;
  ELSIF _action = 'extend' THEN
    IF COALESCE(_minutes, 0) <= 0 OR _minutes > 720 THEN RAISE EXCEPTION 'Extension must be 1–720 minutes'; END IF;
    PERFORM require_business_permission(_pharmacy,s.branch_id,'shifts.manage',true);
    UPDATE public.employee_shifts SET extended_minutes = extended_minutes + _minutes, updated_at = t WHERE id = s.id;
  ELSIF _action IN ('end', 'transfer') THEN
    IF _action = 'transfer' THEN
      IF _to_user IS NULL OR _to_user = uid THEN RAISE EXCEPTION 'Choose the incoming employee'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = _pharmacy AND m.user_id = _to_user AND COALESCE(m.is_active, true))
         AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = _pharmacy AND p.owner_id = _to_user) THEN
        RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    END IF;
    UPDATE public.employee_shifts SET
      status = CASE WHEN _action = 'transfer' THEN 'transferred' ELSE 'ended' END,
      ended_at = t,
      break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
      break_started_at = NULL, handover_to = CASE WHEN _action = 'transfer' THEN _to_user END, note = COALESCE(_note, note), updated_at = t
    WHERE id = s.id;
    IF _action = 'transfer' THEN
      PERFORM public.notify_user(_to_user, _pharmacy, 'info', 'Shift handed over to you', 'Start your shift to accept the handover.', NULL);
    END IF;
  ELSE RAISE EXCEPTION 'Unknown shift action'; END IF;

  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, target_user, note) VALUES (s.id, _pharmacy, uid, _action, _minutes, _to_user, _note);
  RETURN s.id;
END $function$;

CREATE OR REPLACE FUNCTION public.accept_handover(_shift uuid, _received numeric, _note text, _minutes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE id=_shift),(SELECT branch_id FROM employee_shifts WHERE id=_shift),'shifts.view',true);

  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL OR s.handover_to IS DISTINCT FROM uid THEN RAISE EXCEPTION 'This handover is not addressed to you'; END IF;
  IF s.accepted_at IS NOT NULL THEN SELECT id INTO new_id FROM employee_shifts WHERE handover_from_shift=s.id AND user_id=uid; RETURN new_id; END IF;
  IF s.branch_id IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=s.branch_id AND pharmacy_id=s.pharmacy_id AND is_active) OR NOT can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Handover requires an assigned active branch'; END IF;
  IF _minutes IS NULL OR _minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Planned shift must be 1 to 16 hours'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text,0));
  IF NOT public.user_belongs_to_pharmacy(s.pharmacy_id) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF _received IS NULL OR _received < 0 THEN RAISE EXCEPTION 'Enter the cash you received'; END IF;
  IF _received <> COALESCE(s.handover_cash, 0) AND COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Explain the difference in cash received'; END IF;
  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, handover_from_shift, opening_cash, drawer_label)
    VALUES (s.pharmacy_id, s.branch_id, uid, t, GREATEST(COALESCE(_minutes, 480), 30), s.id, _received, s.drawer_label)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'End your open shift before accepting a handover'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  UPDATE public.employee_shifts SET accepted_at = t, received_cash = _received, received_note = NULLIF(trim(_note), ''),
    review_status = CASE WHEN _received <> COALESCE(handover_cash,0) THEN 'pending' ELSE review_status END, updated_at = t WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'handover_accepted', 'Received ' || _received || ' of ' || COALESCE(s.handover_cash,0));
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, s.pharmacy_id, uid, 'start', _minutes, 'From handover, opening cash ' || _received);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'Handover accepted', 'Your shift handover was accepted.', NULL);
  RETURN new_id;
END $function$;
