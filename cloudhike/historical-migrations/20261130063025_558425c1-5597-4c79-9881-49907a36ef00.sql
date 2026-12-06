ALTER TABLE public.shift_schedule_requests ADD COLUMN action text NOT NULL DEFAULT 'save';
ALTER TABLE public.shift_schedule_requests ADD COLUMN result_occurrence_id uuid REFERENCES public.shift_schedule_occurrences(id) ON DELETE SET NULL;
ALTER TABLE public.shift_schedule_requests ADD CONSTRAINT shift_schedule_requests_action_valid CHECK (action IN ('save', 'cancel_occurrence', 'cancel_schedule'));
CREATE INDEX shift_schedule_requests_occurrence_idx ON public.shift_schedule_requests(result_occurrence_id);

CREATE OR REPLACE FUNCTION public.shift_schedule_server_time()
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign-in required' USING ERRCODE = '42501'; END IF;
  RETURN now();
END;
$$;

CREATE OR REPLACE FUNCTION public.list_shift_schedule(_pharmacy uuid, _from date, _to date, _branch uuid DEFAULT NULL, _employee uuid DEFAULT NULL)
RETURNS TABLE(
  occurrence_id uuid, schedule_id uuid, pharmacy_id uuid, branch_id uuid, branch_name text,
  user_id uuid, employee_name text, occurrence_date date, local_end_date date, timezone text,
  starts_at timestamptz, ends_at timestamptz, status text, shift_label text,
  occurrence_revision integer, schedule_revision integer, schedule_status text, schedule jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE manager boolean;
BEGIN
  IF auth.uid() IS NULL OR (NOT public.user_belongs_to_pharmacy(_pharmacy) AND NOT public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Roster access denied' USING ERRCODE = '42501';
  END IF;
  IF _from IS NULL OR _to IS NULL OR _to < _from OR _to > _from + 400 THEN RAISE EXCEPTION 'A roster read range of up to 400 days is required'; END IF;
  manager := public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy)
    OR public.has_any_business_permission(_pharmacy, 'shifts.view', false)
    OR public.has_any_business_permission(_pharmacy, 'shifts.manage', false);
  IF NOT manager AND _employee IS NOT NULL AND _employee <> auth.uid() THEN RAISE EXCEPTION 'Employees may read only their own roster' USING ERRCODE = '42501'; END IF;
  IF _branch IS NOT NULL AND NOT public.can_access_branch(_pharmacy, _branch) THEN RAISE EXCEPTION 'Branch roster access denied' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT o.id, s.id, o.pharmacy_id, o.branch_id, b.name, o.user_id, p.full_name,
      o.occurrence_date, o.local_end_date, o.timezone, o.starts_at, o.ends_at, o.status, o.shift_label,
      o.revision, s.revision, s.status,
      jsonb_build_object('id', s.id, 'pharmacy_id', s.pharmacy_id, 'branch_id', s.branch_id, 'user_id', s.user_id,
        'timezone', s.timezone, 'recurrence', s.recurrence, 'start_date', s.start_date, 'end_date', s.end_date,
        'shift_label', s.shift_label, 'occurrence_status', s.occurrence_status, 'start_time', s.start_time,
        'end_time', s.end_time, 'weekly_days', s.weekly_days, 'rotation', s.rotation,
        'rotation_anchor_date', s.rotation_anchor_date, 'notes', s.notes, 'revision', s.revision)
    FROM public.shift_schedule_occurrences o
    JOIN public.shift_schedules s ON s.id = o.schedule_id
    JOIN public.branches b ON b.id = o.branch_id
    LEFT JOIN public.profiles p ON p.id = o.user_id
    WHERE o.pharmacy_id = _pharmacy AND o.occurrence_date BETWEEN _from AND _to
      AND (_branch IS NULL OR o.branch_id = _branch)
      AND (CASE WHEN manager THEN _employee IS NULL OR o.user_id = _employee ELSE o.user_id = auth.uid() END)
    ORDER BY o.starts_at, o.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shift_schedule_team(_pharmacy uuid, _branch uuid DEFAULT NULL)
RETURNS TABLE(
  user_id uuid, employee_name text, branch_id uuid, current_status text, current_occurrence_id uuid,
  next_occurrence_id uuid, next_start timestamptz, next_end timestamptz, next_date date,
  next_label text, timezone text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH employees AS (
    SELECT DISTINCT o.user_id, p.full_name
    FROM public.shift_schedule_occurrences o
    LEFT JOIN public.profiles p ON p.id = o.user_id
    WHERE o.pharmacy_id = _pharmacy AND o.status <> 'cancelled' AND o.ends_at > now() - interval '1 day'
      AND (_branch IS NULL OR o.branch_id = _branch)
  )
  SELECT DISTINCT ON (e.user_id)
    e.user_id, e.full_name, coalesce(c.branch_id, n.branch_id), c.status, c.id,
    n.id, n.starts_at, n.ends_at, n.occurrence_date, n.shift_label, coalesce(n.timezone, c.timezone)
  FROM employees e
  LEFT JOIN LATERAL (
    SELECT o.* FROM public.shift_schedule_occurrences o
    WHERE o.pharmacy_id = _pharmacy AND o.user_id = e.user_id AND o.status IN ('working','off','leave')
      AND o.starts_at <= now() AND o.ends_at > now() AND (_branch IS NULL OR o.branch_id = _branch)
    ORDER BY CASE o.status WHEN 'leave' THEN 0 WHEN 'off' THEN 1 ELSE 2 END, o.starts_at DESC LIMIT 1
  ) c ON true
  LEFT JOIN LATERAL (
    SELECT o.* FROM public.shift_schedule_occurrences o
    WHERE o.pharmacy_id = _pharmacy AND o.user_id = e.user_id AND o.status = 'working'
      AND o.starts_at > now() AND (_branch IS NULL OR o.branch_id = _branch)
    ORDER BY o.starts_at LIMIT 1
  ) n ON true
  ORDER BY e.user_id, n.starts_at NULLS LAST, c.starts_at DESC NULLS LAST;
$$;

CREATE OR REPLACE FUNCTION public.cancel_shift_occurrence_internal(_occurrence uuid, _expected_revision integer, _reason text)
RETURNS TABLE(schedule_id uuid, occurrence_id uuid, revision integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE o public.shift_schedule_occurrences;
BEGIN
  IF coalesce(trim(_reason), '') = '' OR length(_reason) > 300 THEN RAISE EXCEPTION 'A cancellation reason of up to 300 characters is required'; END IF;
  SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id = _occurrence FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Scheduled occurrence not found'; END IF;
  PERFORM public.require_business_permission(o.pharmacy_id, o.branch_id, 'shifts.manage', true);
  IF o.status = 'cancelled' THEN
    IF o.cancelled_reason = _reason THEN RETURN QUERY SELECT o.schedule_id, o.id, o.revision; RETURN; END IF;
    RAISE EXCEPTION 'This occurrence is already cancelled';
  END IF;
  IF _expected_revision IS NULL OR o.revision <> _expected_revision THEN
    RAISE EXCEPTION 'This occurrence changed after you opened it. Reload before cancelling.' USING ERRCODE = '40001';
  END IF;
  UPDATE public.shift_schedule_occurrences SET status = 'cancelled', revision = o.revision + 1, cancelled_reason = _reason WHERE id = o.id;
  INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
  VALUES(o.schedule_id, o.id, o.pharmacy_id, auth.uid(), 'occurrence_cancelled', o.revision + 1, jsonb_build_object('before', to_jsonb(o), 'reason', _reason));
  PERFORM public.sync_shift_occurrence_reminder(o.id);
  PERFORM public.notify_user(o.user_id, o.pharmacy_id, 'warning', 'Scheduled shift cancelled',
    'A roster occurrence was cancelled. Open My Schedule for the current details.', '/pharmacy?id=' || o.pharmacy_id::text || '#shifts/schedule');
  RETURN QUERY SELECT o.schedule_id, o.id, o.revision + 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_shift_schedule_internal(_schedule uuid, _expected_revision integer, _reason text)
RETURNS TABLE(schedule_id uuid, revision integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE s public.shift_schedules;
DECLARE o public.shift_schedule_occurrences;
BEGIN
  IF coalesce(trim(_reason), '') = '' OR length(_reason) > 300 THEN RAISE EXCEPTION 'A cancellation reason of up to 300 characters is required'; END IF;
  SELECT * INTO s FROM public.shift_schedules WHERE id = _schedule FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
  PERFORM public.require_business_permission(s.pharmacy_id, s.branch_id, 'shifts.manage', true);
  IF s.status = 'cancelled' THEN RETURN QUERY SELECT s.id, s.revision; RETURN; END IF;
  IF _expected_revision IS NULL OR s.revision <> _expected_revision THEN
    RAISE EXCEPTION 'This schedule changed after you opened it. Reload before cancelling.' USING ERRCODE = '40001';
  END IF;
  UPDATE public.shift_schedules SET status = 'cancelled', revision = s.revision + 1 WHERE id = s.id;
  FOR o IN SELECT * FROM public.shift_schedule_occurrences x WHERE x.schedule_id = s.id AND x.status <> 'cancelled' AND x.ends_at > now() FOR UPDATE LOOP
    UPDATE public.shift_schedule_occurrences SET status = 'cancelled', revision = o.revision + 1, cancelled_reason = _reason WHERE id = o.id;
    INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, o.id, s.pharmacy_id, auth.uid(), 'occurrence_cancelled', o.revision + 1, jsonb_build_object('before', to_jsonb(o), 'reason', _reason));
    PERFORM public.sync_shift_occurrence_reminder(o.id);
  END LOOP;
  INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
  VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_cancelled', s.revision + 1, jsonb_build_object('before', to_jsonb(s), 'reason', _reason));
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'warning', 'Shift schedule cancelled',
    'Future occurrences in this roster were cancelled. Attendance history was not changed.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
  RETURN QUERY SELECT s.id, s.revision + 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.process_shift_schedule_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE saved record;
BEGIN
  IF NEW.actor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Schedule request actor must be the signed-in user'; END IF;
  IF NEW.action = 'save' THEN
    SELECT * INTO saved FROM public.save_shift_schedule_internal(NEW.input, NEW.expected_revision, NEW.idempotency_key);
    NEW.result_schedule_id := saved.schedule_id;
    NEW.result_revision := saved.revision;
    NEW.result_occurrence_count := saved.occurrence_count;
  ELSIF NEW.action = 'cancel_occurrence' THEN
    SELECT * INTO saved FROM public.cancel_shift_occurrence_internal((NEW.input->>'id')::uuid, NEW.expected_revision, NEW.input->>'reason');
    NEW.result_schedule_id := saved.schedule_id;
    NEW.result_occurrence_id := saved.occurrence_id;
    NEW.result_revision := saved.revision;
  ELSIF NEW.action = 'cancel_schedule' THEN
    SELECT * INTO saved FROM public.cancel_shift_schedule_internal((NEW.input->>'id')::uuid, NEW.expected_revision, NEW.input->>'reason');
    NEW.result_schedule_id := saved.schedule_id;
    NEW.result_revision := saved.revision;
  ELSE RAISE EXCEPTION 'Unsupported schedule request action'; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_shift_occurrence(_occurrence uuid, _expected_revision integer, _reason text, _idempotency_key text)
RETURNS TABLE(occurrence_id uuid, revision integer, server_time timestamptz)
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH saved AS (
    INSERT INTO public.shift_schedule_requests(actor_id, action, input, expected_revision, idempotency_key)
    VALUES (auth.uid(), 'cancel_occurrence', jsonb_build_object('id', _occurrence, 'reason', _reason), _expected_revision, _idempotency_key)
    RETURNING result_occurrence_id, result_revision
  ) SELECT result_occurrence_id, result_revision, now() FROM saved;
$$;

CREATE OR REPLACE FUNCTION public.cancel_shift_schedule(_schedule uuid, _expected_revision integer, _reason text, _idempotency_key text)
RETURNS TABLE(schedule_id uuid, revision integer, server_time timestamptz)
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH saved AS (
    INSERT INTO public.shift_schedule_requests(actor_id, action, input, expected_revision, idempotency_key)
    VALUES (auth.uid(), 'cancel_schedule', jsonb_build_object('id', _schedule, 'reason', _reason), _expected_revision, _idempotency_key)
    RETURNING result_schedule_id, result_revision
  ) SELECT result_schedule_id, result_revision, now() FROM saved;
$$;

CREATE OR REPLACE FUNCTION public.shift_reminders()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE s employee_shifts;
DECLARE rules jsonb;
DECLARE stage text;
DECLARE worked numeric;
DECLARE owner_id uuid;
DECLARE r public.shift_schedule_reminders;
DECLARE o public.shift_schedule_occurrences;
DECLARE delivered uuid;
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

 FOR r IN
  SELECT pending.* FROM public.shift_schedule_reminders pending
  WHERE pending.status = 'pending' AND pending.remind_at <= now()
  ORDER BY pending.remind_at
  FOR UPDATE OF pending SKIP LOCKED
 LOOP
  SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id = r.occurrence_id;
  IF o.id IS NULL OR o.status <> 'working' OR o.starts_at <= now() OR NOT EXISTS (
    SELECT 1 FROM public.pharmacy_memberships m
    WHERE m.pharmacy_id = o.pharmacy_id AND m.user_id = o.user_id AND m.is_active
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND CASE WHEN coalesce(cardinality(m.branch_ids), 0) > 0 THEN o.branch_id = ANY(m.branch_ids)
        WHEN m.branch_id IS NOT NULL THEN o.branch_id = m.branch_id ELSE true END
  ) THEN
    UPDATE public.shift_schedule_reminders SET status = 'cancelled', cancelled_at = now() WHERE id = r.id;
  ELSE
    INSERT INTO public.notifications(user_id, pharmacy_id, kind, title, body, link)
    VALUES(o.user_id, o.pharmacy_id, 'info', 'Upcoming shift',
      'Your ' || coalesce(o.shift_label || ' ', '') || 'shift starts at ' || to_char(o.starts_at AT TIME ZONE o.timezone, 'Dy DD Mon YYYY HH24:MI') || ' (' || o.timezone || ').',
      '/pharmacy?id=' || o.pharmacy_id::text || '#shifts/schedule')
    RETURNING id INTO delivered;
    UPDATE public.shift_schedule_reminders SET status = 'sent', sent_at = now(), notification_id = delivered WHERE id = r.id;
  END IF;
 END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_shift_occurrence_internal(uuid, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_shift_schedule_internal(uuid, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.shift_schedule_server_time() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_shift_schedule(uuid, date, date, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shift_schedule_team(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_shift_occurrence(uuid, integer, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_shift_schedule(uuid, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shift_schedule_server_time() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_shift_schedule(uuid, date, date, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.shift_schedule_team(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_shift_occurrence(uuid, integer, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_shift_schedule(uuid, integer, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.shift_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shift_reminders() TO service_role;