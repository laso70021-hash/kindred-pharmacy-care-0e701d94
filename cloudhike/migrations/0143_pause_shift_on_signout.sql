-- Explicit sign-out pauses work; login never resumes it automatically.
-- The scoped exception allows only an own-shift break during native logout,
-- even after membership/branch access or the subscription has expired.
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_44af83f6cbcbdd22c2ee(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid; mgr boolean;
  logout_pause boolean := _action='break' AND coalesce(current_setting('afyadawa.logout_pause',true),'off')='on';
BEGIN
 IF NOT logout_pause THEN
 PERFORM public.require_business_permission(_pharmacy,coalesce(_branch,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND can_access_branch(_pharmacy,id) ORDER BY is_main DESC,created_at LIMIT 1)),'shifts.view',true);

  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
 END IF;
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  mgr := public.is_pharmacy_owner(_pharmacy) OR public.has_pharmacy_role(_pharmacy, ARRAY['manager']::public.user_role[]);

  IF _action='start' THEN RAISE EXCEPTION 'Automatic start is disabled. Reload and use the manual Start Shift button.'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND pharmacy_id = _pharmacy AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;
  IF logout_pause THEN t := clock_timestamp(); END IF;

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
 RAISE EXCEPTION 'Use blind shift closing to declare all payment methods';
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
END $function$
;

-- Only the native session service calls this private, parameterless helper.
-- It pauses the actor's existing open shift through the normal shift action,
-- including its audit/attendance triggers. It never closes or reconciles a till.
CREATE OR REPLACE FUNCTION afyadawa_auth_impl.pause_own_shift_for_logout()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO public,pg_temp AS $pause$
DECLARE
  uid uuid := auth.uid(); item record;
  prior_flag text := coalesce(current_setting('afyadawa.logout_pause',true),'off');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  PERFORM set_config('afyadawa.logout_pause','on',true);
  BEGIN
    FOR item IN SELECT pharmacy_id FROM public.employee_shifts
      WHERE user_id=uid AND ended_at IS NULL AND status='active'
      ORDER BY id FOR UPDATE
    LOOP
      PERFORM public.shift_action(item.pharmacy_id,'break',NULL,NULL,NULL,'Automatically paused at sign-out');
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('afyadawa.logout_pause',prior_flag,true);
    RAISE;
  END;
  PERFORM set_config('afyadawa.logout_pause',prior_flag,true);
END $pause$;
REVOKE ALL ON FUNCTION afyadawa_auth_impl.pause_own_shift_for_logout() FROM PUBLIC;
