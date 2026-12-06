CREATE OR REPLACE FUNCTION public.can_read_shift_schedule(_pharmacy uuid, _branch uuid, _employee uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = _pharmacy)
    AND EXISTS (SELECT 1 FROM public.branches b WHERE b.id = _branch AND b.pharmacy_id = _pharmacy)
    AND (
      public.is_platform_admin()
      OR public.has_business_permission(_pharmacy, _branch, 'shifts.view', false)
      OR public.has_business_permission(_pharmacy, _branch, 'shifts.manage', false)
      OR (
        _employee = auth.uid()
        AND public.user_belongs_to_pharmacy(_pharmacy)
        AND public.can_access_branch(_pharmacy, _branch)
      )
    );
$$;
REVOKE ALL ON FUNCTION public.can_read_shift_schedule(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_shift_schedule(uuid, uuid, uuid) TO authenticated, service_role;

CREATE TABLE public.shift_schedules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  timezone text NOT NULL,
  recurrence text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  shift_label text,
  occurrence_status text NOT NULL DEFAULT 'working',
  start_time text,
  end_time text,
  weekly_days jsonb NOT NULL DEFAULT '[]'::jsonb,
  rotation jsonb NOT NULL DEFAULT '[]'::jsonb,
  rotation_anchor_date date,
  notes text,
  status text NOT NULL DEFAULT 'active',
  idempotency_key text,
  request_fingerprint text,
  revision integer NOT NULL DEFAULT 1,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_schedules_dates_valid CHECK (end_date >= start_date),
  CONSTRAINT shift_schedules_recurrence_valid CHECK (recurrence IN ('once', 'weekly', 'rotation')),
  CONSTRAINT shift_schedules_occurrence_status_valid CHECK (occurrence_status IN ('working', 'off', 'leave')),
  CONSTRAINT shift_schedules_status_valid CHECK (status IN ('active', 'cancelled')),
  CONSTRAINT shift_schedules_label_valid CHECK (shift_label IS NULL OR shift_label IN ('morning', 'afternoon', 'evening', 'night')),
  CONSTRAINT shift_schedules_revision_valid CHECK (revision > 0)
);
GRANT SELECT ON public.shift_schedules TO authenticated;
GRANT ALL ON public.shift_schedules TO service_role;
ALTER TABLE public.shift_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitted roster definitions readable" ON public.shift_schedules
  FOR SELECT TO authenticated
  USING (public.can_read_shift_schedule(pharmacy_id, branch_id, user_id));
CREATE UNIQUE INDEX shift_schedules_idempotency_key_idx ON public.shift_schedules(pharmacy_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX shift_schedules_employee_dates_idx ON public.shift_schedules(pharmacy_id, user_id, start_date, end_date);
CREATE INDEX shift_schedules_branch_dates_idx ON public.shift_schedules(pharmacy_id, branch_id, start_date, end_date);
CREATE OR REPLACE FUNCTION public.update_shift_schedule_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER update_shift_schedules_updated_at BEFORE UPDATE ON public.shift_schedules
  FOR EACH ROW EXECUTE FUNCTION public.update_shift_schedule_updated_at();

CREATE TABLE public.shift_schedule_occurrences (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  schedule_id uuid NOT NULL REFERENCES public.shift_schedules(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  occurrence_date date NOT NULL,
  local_end_date date NOT NULL,
  timezone text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL,
  shift_label text,
  revision integer NOT NULL DEFAULT 1,
  cancelled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_schedule_occurrences_dates_valid CHECK (local_end_date >= occurrence_date),
  CONSTRAINT shift_schedule_occurrences_instants_valid CHECK (ends_at > starts_at),
  CONSTRAINT shift_schedule_occurrences_status_valid CHECK (status IN ('working', 'off', 'leave', 'cancelled')),
  CONSTRAINT shift_schedule_occurrences_label_valid CHECK (shift_label IS NULL OR shift_label IN ('morning', 'afternoon', 'evening', 'night')),
  CONSTRAINT shift_schedule_occurrences_revision_valid CHECK (revision > 0)
);
GRANT SELECT ON public.shift_schedule_occurrences TO authenticated;
GRANT ALL ON public.shift_schedule_occurrences TO service_role;
ALTER TABLE public.shift_schedule_occurrences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitted dated roster readable" ON public.shift_schedule_occurrences
  FOR SELECT TO authenticated
  USING (public.can_read_shift_schedule(pharmacy_id, branch_id, user_id));
CREATE UNIQUE INDEX shift_schedule_occurrences_schedule_date_idx ON public.shift_schedule_occurrences(schedule_id, occurrence_date);
CREATE INDEX shift_schedule_occurrences_employee_time_idx ON public.shift_schedule_occurrences(pharmacy_id, user_id, starts_at, ends_at) WHERE status <> 'cancelled';
CREATE INDEX shift_schedule_occurrences_branch_time_idx ON public.shift_schedule_occurrences(pharmacy_id, branch_id, starts_at) WHERE status <> 'cancelled';
CREATE TRIGGER update_shift_schedule_occurrences_updated_at BEFORE UPDATE ON public.shift_schedule_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.update_shift_schedule_updated_at();

CREATE TABLE public.shift_schedule_events (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  schedule_id uuid NOT NULL REFERENCES public.shift_schedules(id) ON DELETE CASCADE,
  occurrence_id uuid REFERENCES public.shift_schedule_occurrences(id) ON DELETE SET NULL,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id),
  action text NOT NULL,
  revision integer NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.shift_schedule_events TO authenticated;
GRANT ALL ON public.shift_schedule_events TO service_role;
ALTER TABLE public.shift_schedule_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitted roster history readable" ON public.shift_schedule_events
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.shift_schedules s
    WHERE s.id = schedule_id AND public.can_read_shift_schedule(s.pharmacy_id, s.branch_id, s.user_id)
  ));
CREATE INDEX shift_schedule_events_schedule_idx ON public.shift_schedule_events(schedule_id, created_at, id);

CREATE TABLE public.shift_schedule_reminders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  occurrence_id uuid NOT NULL REFERENCES public.shift_schedule_occurrences(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reminder_key text NOT NULL,
  remind_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  notification_id uuid REFERENCES public.notifications(id) ON DELETE SET NULL,
  sent_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shift_schedule_reminders_status_valid CHECK (status IN ('pending', 'sent', 'cancelled'))
);
GRANT SELECT ON public.shift_schedule_reminders TO authenticated;
GRANT ALL ON public.shift_schedule_reminders TO service_role;
ALTER TABLE public.shift_schedule_reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Employees read own roster reminders" ON public.shift_schedule_reminders
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND public.user_belongs_to_pharmacy(pharmacy_id));
CREATE UNIQUE INDEX shift_schedule_reminders_unique_idx ON public.shift_schedule_reminders(occurrence_id, user_id, reminder_key);
CREATE INDEX shift_schedule_reminders_due_idx ON public.shift_schedule_reminders(status, remind_at) WHERE status = 'pending';

CREATE OR REPLACE FUNCTION public.guard_shift_schedule_occurrence()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE s public.shift_schedules;
BEGIN
  SELECT * INTO s FROM public.shift_schedules WHERE id = NEW.schedule_id;
  IF s.id IS NULL OR NEW.pharmacy_id <> s.pharmacy_id OR NEW.branch_id <> s.branch_id
    OR NEW.user_id <> s.user_id OR NEW.timezone <> s.timezone THEN
    RAISE EXCEPTION 'Occurrence scope must match its schedule';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.pharmacy_id <> NEW.pharmacy_id OR OLD.schedule_id <> NEW.schedule_id) THEN
    RAISE EXCEPTION 'Occurrence tenant and series are immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER guard_shift_schedule_occurrence_scope
  BEFORE INSERT OR UPDATE ON public.shift_schedule_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.guard_shift_schedule_occurrence();

CREATE OR REPLACE FUNCTION public.guard_shift_schedule_event_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Schedule audit history is append only';
END;
$$;
CREATE TRIGGER guard_shift_schedule_event_immutable
  BEFORE UPDATE OR DELETE ON public.shift_schedule_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_shift_schedule_event_immutable();
REVOKE ALL ON FUNCTION public.guard_shift_schedule_occurrence() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_shift_schedule_event_immutable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_shift_schedule_updated_at() FROM PUBLIC, anon, authenticated;