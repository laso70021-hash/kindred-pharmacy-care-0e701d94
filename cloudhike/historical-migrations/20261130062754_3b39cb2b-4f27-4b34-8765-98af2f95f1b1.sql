CREATE OR REPLACE FUNCTION public.can_read_shift_schedule(_pharmacy uuid, _branch uuid, _employee uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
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

CREATE INDEX shift_schedule_events_actor_idx ON public.shift_schedule_events(actor_id);
CREATE INDEX shift_schedule_events_occurrence_idx ON public.shift_schedule_events(occurrence_id);
CREATE INDEX shift_schedule_events_pharmacy_idx ON public.shift_schedule_events(pharmacy_id);
CREATE INDEX shift_schedule_occurrences_branch_fk_idx ON public.shift_schedule_occurrences(branch_id);
CREATE INDEX shift_schedule_occurrences_user_fk_idx ON public.shift_schedule_occurrences(user_id);
CREATE INDEX shift_schedule_reminders_notification_idx ON public.shift_schedule_reminders(notification_id);
CREATE INDEX shift_schedule_reminders_pharmacy_idx ON public.shift_schedule_reminders(pharmacy_id);
CREATE INDEX shift_schedule_reminders_user_idx ON public.shift_schedule_reminders(user_id);
CREATE INDEX shift_schedules_branch_fk_idx ON public.shift_schedules(branch_id);
CREATE INDEX shift_schedules_created_by_idx ON public.shift_schedules(created_by);
CREATE INDEX shift_schedules_user_fk_idx ON public.shift_schedules(user_id);