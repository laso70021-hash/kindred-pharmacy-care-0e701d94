CREATE FUNCTION public.shift_start_delivery_is_current(_id uuid,_token uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.shift_start_deliveries d JOIN public.shift_schedule_reminders r ON r.id=d.reminder_id
 JOIN public.shift_schedule_occurrences o ON o.id=r.occurrence_id JOIN public.shift_schedules s ON s.id=o.schedule_id JOIN public.branches b ON b.id=o.branch_id
 WHERE d.id=_id AND d.lease_token=_token AND d.status='sending' AND d.lease_until>now() AND r.status<>'cancelled'
 AND o.status='working' AND o.deleted_at IS NULL AND s.status='active' AND b.is_active AND o.starts_at>now()
 AND r.user_id=o.user_id AND r.reminder_key IN ('upcoming-60-v'||o.revision,'upcoming-30-v'||o.revision) AND r.remind_at>now()-interval '5 minutes'
 AND EXISTS(SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id=o.pharmacy_id AND m.user_id=o.user_id AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN o.branch_id=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN m.branch_id=o.branch_id ELSE true END))
$$;
REVOKE ALL ON FUNCTION public.shift_start_delivery_is_current(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.shift_start_delivery_is_current(uuid,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
