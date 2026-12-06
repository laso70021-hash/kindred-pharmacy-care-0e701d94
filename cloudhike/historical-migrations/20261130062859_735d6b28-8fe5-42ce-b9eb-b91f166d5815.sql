CREATE OR REPLACE FUNCTION public.shift_schedule_instant(_day date, _time text, _timezone text)
RETURNS timestamptz
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE local_value timestamp without time zone;
DECLARE result timestamptz;
BEGIN
  IF _day IS NULL OR _time IS NULL OR _time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(trim(_timezone), '') = '' THEN
    RAISE EXCEPTION 'A valid local date, HH:MM time and business timezone are required';
  END IF;
  local_value := (_day::text || ' ' || _time)::timestamp without time zone;
  BEGIN
    result := local_value AT TIME ZONE _timezone;
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE EXCEPTION 'Unknown business timezone: %', _timezone;
  END;
  IF (result AT TIME ZONE _timezone) <> local_value THEN
    RAISE EXCEPTION 'The selected local time does not exist because of a daylight-saving transition';
  END IF;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.shift_schedule_bounds(_day date, _status text, _start text, _end text, _timezone text)
RETURNS TABLE(starts_at timestamptz, ends_at timestamptz, local_end_date date)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE end_day date;
BEGIN
  IF _status IN ('off', 'leave') THEN
    starts_at := public.shift_schedule_instant(_day, '00:00', _timezone);
    local_end_date := _day + 1;
    ends_at := public.shift_schedule_instant(local_end_date, '00:00', _timezone);
    RETURN NEXT;
    RETURN;
  END IF;
  IF _status <> 'working' THEN RAISE EXCEPTION 'Invalid roster occurrence status'; END IF;
  IF _start IS NULL OR _end IS NULL OR _start = _end THEN
    RAISE EXCEPTION 'Working shifts require different start and end times';
  END IF;
  PERFORM public.shift_schedule_instant(_day, _start, _timezone);
  PERFORM public.shift_schedule_instant(_day, _end, _timezone);
  starts_at := public.shift_schedule_instant(_day, _start, _timezone);
  end_day := _day + CASE WHEN _end < _start THEN 1 ELSE 0 END;
  local_end_date := end_day;
  ends_at := public.shift_schedule_instant(end_day, _end, _timezone);
  IF ends_at <= starts_at THEN RAISE EXCEPTION 'Shift end must be after its start'; END IF;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_shift_occurrence_reminder(_occurrence uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE o public.shift_schedule_occurrences;
DECLARE desired_key text;
DECLARE desired_at timestamptz;
BEGIN
  SELECT * INTO o FROM public.shift_schedule_occurrences WHERE id = _occurrence;
  IF o.id IS NULL THEN RETURN; END IF;
  desired_key := 'upcoming-v' || o.revision::text;
  desired_at := o.starts_at - interval '60 minutes';
  UPDATE public.shift_schedule_reminders r
    SET status = 'cancelled', cancelled_at = now()
    WHERE r.occurrence_id = o.id AND r.status = 'pending'
      AND (o.status <> 'working' OR o.starts_at <= now() OR r.reminder_key <> desired_key OR r.remind_at <> desired_at);
  IF o.status = 'working' AND o.starts_at > now() THEN
    INSERT INTO public.shift_schedule_reminders(occurrence_id, pharmacy_id, user_id, reminder_key, remind_at)
    VALUES (o.id, o.pharmacy_id, o.user_id, desired_key, desired_at)
    ON CONFLICT (occurrence_id, user_id, reminder_key) DO NOTHING;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.materialize_shift_schedule(_schedule uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE s public.shift_schedules;
DECLARE d date;
DECLARE rule jsonb;
DECLARE occurrence_kind text;
DECLARE desired_dates date[] := '{}'::date[];
DECLARE b record;
DECLARE old_row public.shift_schedule_occurrences;
DECLARE new_row public.shift_schedule_occurrences;
DECLARE conflict_row public.shift_schedule_occurrences;
DECLARE amount integer := 0;
DECLARE rotation_length integer;
DECLARE rotation_offset integer;
BEGIN
  SELECT * INTO s FROM public.shift_schedules WHERE id = _schedule;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
  rotation_length := CASE WHEN s.recurrence = 'rotation' THEN jsonb_array_length(s.rotation) ELSE 0 END;

  IF s.status = 'active' THEN
    FOR d IN SELECT generate_series(s.start_date, s.end_date, interval '1 day')::date LOOP
      rule := NULL;
      IF s.recurrence = 'once' THEN
        rule := jsonb_build_object('status', s.occurrence_status, 'start', s.start_time, 'end', s.end_time);
      ELSIF s.recurrence = 'weekly' THEN
        SELECT value INTO rule FROM jsonb_array_elements(s.weekly_days)
          WHERE (value->>'weekday')::integer = extract(dow from d)::integer LIMIT 1;
      ELSE
        SELECT value INTO rule FROM jsonb_array_elements(s.rotation)
          WHERE (value->>'day_offset')::integer = mod(mod(d - s.rotation_anchor_date, rotation_length) + rotation_length, rotation_length) LIMIT 1;
      END IF;
      IF rule IS NULL THEN CONTINUE; END IF;
      occurrence_kind := rule->>'status';
      SELECT * INTO b FROM public.shift_schedule_bounds(d, occurrence_kind, rule->>'start', rule->>'end', s.timezone);
      desired_dates := array_append(desired_dates, d);

      IF occurrence_kind IN ('off', 'leave') AND s.recurrence = 'once' THEN
        FOR conflict_row IN
          SELECT * FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status = 'working'
            AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
          FOR UPDATE
        LOOP
          UPDATE public.shift_schedule_occurrences
            SET status = 'cancelled', revision = conflict_row.revision + 1,
              cancelled_reason = 'Replaced by a dated ' || occurrence_kind || ' exception'
            WHERE id = conflict_row.id;
          INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
          VALUES(conflict_row.schedule_id, conflict_row.id, conflict_row.pharmacy_id, auth.uid(), 'occurrence_cancelled_by_exception', conflict_row.revision + 1,
            jsonb_build_object('before', to_jsonb(conflict_row), 'exception_schedule', s.id));
          PERFORM public.sync_shift_occurrence_reminder(conflict_row.id);
        END LOOP;
      END IF;

      IF occurrence_kind = 'working' THEN
        IF EXISTS (
          SELECT 1 FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status = 'working' AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
        ) THEN RAISE EXCEPTION 'This employee already has an overlapping working assignment'; END IF;
        IF EXISTS (
          SELECT 1 FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status IN ('off', 'leave') AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
        ) THEN RAISE EXCEPTION 'This working assignment conflicts with leave or an OFF exception'; END IF;
      END IF;

      SELECT * INTO old_row FROM public.shift_schedule_occurrences
        WHERE schedule_id = s.id AND occurrence_date = d FOR UPDATE;
      IF old_row.id IS NULL THEN
        INSERT INTO public.shift_schedule_occurrences(
          schedule_id, pharmacy_id, branch_id, user_id, occurrence_date, local_end_date,
          timezone, starts_at, ends_at, status, shift_label
        ) VALUES (
          s.id, s.pharmacy_id, s.branch_id, s.user_id, d, b.local_end_date,
          s.timezone, b.starts_at, b.ends_at, occurrence_kind, s.shift_label
        ) RETURNING * INTO new_row;
        INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
        VALUES(s.id, new_row.id, s.pharmacy_id, auth.uid(), 'occurrence_created', 1, jsonb_build_object('after', to_jsonb(new_row)));
        PERFORM public.sync_shift_occurrence_reminder(new_row.id);
      ELSIF old_row.branch_id IS DISTINCT FROM s.branch_id OR old_row.user_id IS DISTINCT FROM s.user_id
        OR old_row.timezone IS DISTINCT FROM s.timezone OR old_row.starts_at IS DISTINCT FROM b.starts_at
        OR old_row.ends_at IS DISTINCT FROM b.ends_at OR old_row.local_end_date IS DISTINCT FROM b.local_end_date
        OR old_row.status IS DISTINCT FROM occurrence_kind OR old_row.shift_label IS DISTINCT FROM s.shift_label THEN
        UPDATE public.shift_schedule_occurrences
          SET branch_id = s.branch_id, user_id = s.user_id, timezone = s.timezone,
            starts_at = b.starts_at, ends_at = b.ends_at, local_end_date = b.local_end_date,
            status = occurrence_kind, shift_label = s.shift_label, revision = old_row.revision + 1,
            cancelled_reason = NULL
          WHERE id = old_row.id RETURNING * INTO new_row;
        INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
        VALUES(s.id, old_row.id, s.pharmacy_id, auth.uid(), 'occurrence_changed', new_row.revision,
          jsonb_build_object('before', to_jsonb(old_row), 'after', to_jsonb(new_row)));
        PERFORM public.sync_shift_occurrence_reminder(old_row.id);
      END IF;
      amount := amount + 1;
    END LOOP;
  END IF;

  FOR old_row IN
    SELECT * FROM public.shift_schedule_occurrences o
    WHERE o.schedule_id = s.id AND o.status <> 'cancelled'
      AND (s.status = 'cancelled' OR NOT o.occurrence_date = ANY(desired_dates))
    FOR UPDATE
  LOOP
    UPDATE public.shift_schedule_occurrences
      SET status = 'cancelled', revision = old_row.revision + 1, cancelled_reason = 'Removed by schedule revision'
      WHERE id = old_row.id;
    INSERT INTO public.shift_schedule_events(schedule_id, occurrence_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, old_row.id, s.pharmacy_id, auth.uid(), 'occurrence_cancelled', old_row.revision + 1,
      jsonb_build_object('before', to_jsonb(old_row)));
    PERFORM public.sync_shift_occurrence_reminder(old_row.id);
  END LOOP;
  RETURN amount;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_shift_schedule(_input jsonb, _expected_revision integer DEFAULT NULL, _idempotency_key text DEFAULT NULL)
RETURNS TABLE(schedule_id uuid, revision integer, occurrence_count integer, server_time timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE s public.shift_schedules;
DECLARE prior public.shift_schedules;
DECLARE v_pharmacy uuid;
DECLARE v_branch uuid;
DECLARE v_employee uuid;
DECLARE v_timezone text;
DECLARE v_recurrence text;
DECLARE v_start date;
DECLARE v_end date;
DECLARE v_label text;
DECLARE v_kind text;
DECLARE v_start_time text;
DECLARE v_end_time text;
DECLARE v_weekly jsonb;
DECLARE v_rotation jsonb;
DECLARE v_anchor date;
DECLARE v_notes text;
DECLARE v_fingerprint text;
DECLARE v_id uuid;
DECLARE rule jsonb;
DECLARE rule_count integer;
DECLARE amount integer;
BEGIN
  IF auth.uid() IS NULL OR _input IS NULL OR jsonb_typeof(_input) <> 'object' THEN
    RAISE EXCEPTION 'A signed-in manager and a schedule object are required';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(_input) k
    WHERE k NOT IN ('id','pharmacy_id','branch_id','user_id','timezone','recurrence','start_date','end_date','shift_label','occurrence_status','start_time','end_time','weekly_days','rotation','rotation_anchor_date','notes')
  ) THEN RAISE EXCEPTION 'The schedule contains fields that are not allowed'; END IF;
  IF _idempotency_key IS NULL OR length(trim(_idempotency_key)) NOT BETWEEN 8 AND 128 THEN
    RAISE EXCEPTION 'An idempotency key between 8 and 128 characters is required';
  END IF;

  v_id := NULLIF(_input->>'id', '')::uuid;
  v_pharmacy := NULLIF(_input->>'pharmacy_id', '')::uuid;
  v_branch := NULLIF(_input->>'branch_id', '')::uuid;
  v_employee := NULLIF(_input->>'user_id', '')::uuid;
  v_recurrence := _input->>'recurrence';
  v_start := NULLIF(_input->>'start_date', '')::date;
  v_end := NULLIF(_input->>'end_date', '')::date;
  v_kind := coalesce(_input->>'occurrence_status', 'working');
  v_start_time := _input->>'start_time';
  v_end_time := _input->>'end_time';
  v_weekly := coalesce(_input->'weekly_days', '[]'::jsonb);
  v_rotation := coalesce(_input->'rotation', '[]'::jsonb);
  v_anchor := coalesce(NULLIF(_input->>'rotation_anchor_date', '')::date, v_start);
  v_notes := NULLIF(trim(_input->>'notes'), '');
  v_label := NULLIF(_input->>'shift_label', '');
  v_fingerprint := md5(_input::text);

  IF v_pharmacy IS NULL OR v_branch IS NULL OR v_employee IS NULL OR v_start IS NULL OR v_end IS NULL
    OR v_recurrence NOT IN ('once','weekly','rotation') OR v_kind NOT IN ('working','off','leave') THEN
    RAISE EXCEPTION 'Business, branch, employee, dates, recurrence and occurrence status are required';
  END IF;
  IF v_label IS NOT NULL AND v_label NOT IN ('morning','afternoon','evening','night') THEN RAISE EXCEPTION 'Invalid shift label'; END IF;
  IF v_end < v_start OR v_end > v_start + 365 THEN RAISE EXCEPTION 'A schedule range must be between 1 and 366 calendar days'; END IF;
  IF length(v_notes) > 500 THEN RAISE EXCEPTION 'Schedule notes cannot exceed 500 characters'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.id = v_branch AND b.pharmacy_id = v_pharmacy AND b.is_active) THEN
    RAISE EXCEPTION 'The selected branch is not active in this business';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.pharmacy_memberships m
    WHERE m.pharmacy_id = v_pharmacy AND m.user_id = v_employee AND m.is_active
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND CASE WHEN coalesce(cardinality(m.branch_ids), 0) > 0 THEN v_branch = ANY(m.branch_ids)
        WHEN m.branch_id IS NOT NULL THEN v_branch = m.branch_id ELSE true END
  ) THEN RAISE EXCEPTION 'The employee must be an active member with access to the selected branch'; END IF;

  v_timezone := coalesce(NULLIF(trim(_input->>'timezone'), ''), public.shift_rules(v_pharmacy)->>'timezone', 'Africa/Dar_es_Salaam');
  PERFORM public.shift_schedule_instant(v_start, '00:00', v_timezone);

  IF v_recurrence = 'once' THEN
    IF v_end <> v_start THEN RAISE EXCEPTION 'A dated working, OFF or leave exception must use the same start and end date'; END IF;
    PERFORM public.shift_schedule_bounds(v_start, v_kind, v_start_time, v_end_time, v_timezone);
    v_weekly := '[]'::jsonb;
    v_rotation := '[]'::jsonb;
    v_anchor := NULL;
  ELSIF v_recurrence = 'weekly' THEN
    IF jsonb_typeof(v_weekly) <> 'array' OR jsonb_array_length(v_weekly) NOT BETWEEN 1 AND 7 THEN
      RAISE EXCEPTION 'Select between one and seven weekly working or OFF days';
    END IF;
    SELECT count(*), count(DISTINCT value->>'weekday') INTO rule_count, amount FROM jsonb_array_elements(v_weekly) value;
    IF rule_count <> amount THEN RAISE EXCEPTION 'Each weekday may appear only once'; END IF;
    FOR rule IN SELECT value FROM jsonb_array_elements(v_weekly) value LOOP
      IF (rule->>'weekday')::integer NOT BETWEEN 0 AND 6 OR rule->>'status' NOT IN ('working','off') THEN
        RAISE EXCEPTION 'Weekly entries require a weekday and working or OFF status';
      END IF;
      IF rule->>'status' = 'working' THEN PERFORM public.shift_schedule_bounds(v_start, 'working', rule->>'start', rule->>'end', v_timezone); END IF;
    END LOOP;
    v_kind := 'working';
    v_start_time := NULL;
    v_end_time := NULL;
    v_rotation := '[]'::jsonb;
    v_anchor := NULL;
  ELSE
    IF jsonb_typeof(v_rotation) <> 'array' OR jsonb_array_length(v_rotation) NOT BETWEEN 1 AND 28 THEN
      RAISE EXCEPTION 'A rotation must contain between 1 and 28 days';
    END IF;
    SELECT count(*), count(DISTINCT value->>'day_offset') INTO rule_count, amount FROM jsonb_array_elements(v_rotation) value;
    IF rule_count <> amount THEN RAISE EXCEPTION 'Each rotation day offset may appear only once'; END IF;
    FOR rule IN SELECT value FROM jsonb_array_elements(v_rotation) value LOOP
      IF (rule->>'day_offset')::integer NOT BETWEEN 0 AND jsonb_array_length(v_rotation) - 1
        OR rule->>'status' NOT IN ('working','off') THEN RAISE EXCEPTION 'Rotation entries require a contiguous day offset and working or OFF status'; END IF;
      IF rule->>'status' = 'working' THEN PERFORM public.shift_schedule_bounds(v_anchor, 'working', rule->>'start', rule->>'end', v_timezone); END IF;
    END LOOP;
    v_kind := 'working';
    v_start_time := NULL;
    v_end_time := NULL;
    v_weekly := '[]'::jsonb;
  END IF;

  PERFORM public.require_business_permission(v_pharmacy, v_branch, 'shifts.manage', true);

  IF v_id IS NOT NULL THEN
    SELECT * INTO prior FROM public.shift_schedules WHERE id = v_id FOR UPDATE;
    IF prior.id IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
    IF prior.pharmacy_id <> v_pharmacy THEN RAISE EXCEPTION 'A schedule cannot be moved to another business'; END IF;
    PERFORM public.require_business_permission(prior.pharmacy_id, prior.branch_id, 'shifts.manage', true);
    IF prior.idempotency_key = _idempotency_key AND prior.request_fingerprint = v_fingerprint THEN
      RETURN QUERY SELECT prior.id, prior.revision, (SELECT count(*)::integer FROM public.shift_schedule_occurrences o WHERE o.schedule_id = prior.id AND o.status <> 'cancelled'), now();
      RETURN;
    END IF;
    IF _expected_revision IS NULL OR prior.revision <> _expected_revision THEN
      RAISE EXCEPTION 'This schedule changed after you opened it. Reload before saving.' USING ERRCODE = '40001';
    END IF;
    IF prior.status = 'cancelled' THEN RAISE EXCEPTION 'A cancelled schedule cannot be edited'; END IF;
    IF _idempotency_key <> prior.idempotency_key AND EXISTS (
      SELECT 1 FROM public.shift_schedules other WHERE other.pharmacy_id = v_pharmacy AND other.idempotency_key = _idempotency_key AND other.id <> prior.id
    ) THEN RAISE EXCEPTION 'This idempotency key belongs to another schedule'; END IF;
    UPDATE public.shift_schedules SET
      branch_id = v_branch, user_id = v_employee, timezone = v_timezone, recurrence = v_recurrence,
      start_date = v_start, end_date = v_end, shift_label = v_label, occurrence_status = v_kind,
      start_time = v_start_time, end_time = v_end_time, weekly_days = v_weekly, rotation = v_rotation,
      rotation_anchor_date = v_anchor, notes = v_notes, revision = prior.revision + 1,
      idempotency_key = _idempotency_key, request_fingerprint = v_fingerprint
      WHERE id = prior.id RETURNING * INTO s;
    amount := public.materialize_shift_schedule(s.id);
    INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_updated', s.revision, jsonb_build_object('before', to_jsonb(prior), 'after', to_jsonb(s)));
    PERFORM public.notify_user(prior.user_id, s.pharmacy_id, 'info', 'Shift schedule updated', 'Your saved roster was changed. Open My Schedule to review the actual dates and times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
    IF prior.user_id <> s.user_id THEN
      PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'New shift schedule', 'A roster was assigned to you. Open My Schedule to review the actual dates and times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
    END IF;
  ELSE
    SELECT * INTO prior FROM public.shift_schedules WHERE pharmacy_id = v_pharmacy AND idempotency_key = _idempotency_key FOR UPDATE;
    IF prior.id IS NOT NULL THEN
      IF prior.request_fingerprint = v_fingerprint THEN
        RETURN QUERY SELECT prior.id, prior.revision, (SELECT count(*)::integer FROM public.shift_schedule_occurrences o WHERE o.schedule_id = prior.id AND o.status <> 'cancelled'), now();
        RETURN;
      END IF;
      RAISE EXCEPTION 'This idempotency key was already used for different schedule data';
    END IF;
    INSERT INTO public.shift_schedules(
      pharmacy_id, branch_id, user_id, timezone, recurrence, start_date, end_date, shift_label,
      occurrence_status, start_time, end_time, weekly_days, rotation, rotation_anchor_date,
      notes, idempotency_key, request_fingerprint, created_by
    ) VALUES (
      v_pharmacy, v_branch, v_employee, v_timezone, v_recurrence, v_start, v_end, v_label,
      v_kind, v_start_time, v_end_time, v_weekly, v_rotation, v_anchor,
      v_notes, _idempotency_key, v_fingerprint, auth.uid()
    ) RETURNING * INTO s;
    amount := public.materialize_shift_schedule(s.id);
    INSERT INTO public.shift_schedule_events(schedule_id, pharmacy_id, actor_id, action, revision, details)
    VALUES(s.id, s.pharmacy_id, auth.uid(), 'schedule_created', 1, jsonb_build_object('after', to_jsonb(s)));
    PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', CASE WHEN v_kind = 'leave' THEN 'Leave scheduled' WHEN v_kind = 'off' THEN 'OFF day scheduled' ELSE 'New shift schedule' END,
      'Open My Schedule to review the saved dates, branch and local times.', '/pharmacy?id=' || s.pharmacy_id::text || '#shifts/schedule');
  END IF;

  RETURN QUERY SELECT s.id, s.revision, amount, now();
END;
$$;

REVOKE ALL ON FUNCTION public.shift_schedule_instant(date, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.shift_schedule_bounds(date, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_shift_occurrence_reminder(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.materialize_shift_schedule(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_shift_schedule(jsonb, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_shift_schedule(jsonb, integer, text) TO authenticated, service_role;