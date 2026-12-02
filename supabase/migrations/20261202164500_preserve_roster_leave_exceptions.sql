-- Rebuilding recurring work must preserve separately recorded Leave/OFF dates.
-- Explicit single-date work remains blocked until a manager resolves the exception.
DO $$
DECLARE definition text; old_block text; new_block text;
BEGIN
 SELECT replace(pg_get_functiondef('public.materialize_shift_schedule(uuid)'::regprocedure),E'\r\n',E'\n') INTO definition;
 old_block:=$old$        IF EXISTS (
          SELECT 1 FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status IN ('off', 'leave') AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
        ) THEN RAISE EXCEPTION 'This working assignment conflicts with leave or an OFF exception'; END IF;$old$;
 new_block:=$new$        SELECT * INTO conflict_row FROM public.shift_schedule_occurrences o
          WHERE o.pharmacy_id = s.pharmacy_id AND o.user_id = s.user_id AND o.schedule_id <> s.id
            AND o.status IN ('off', 'leave') AND tstzrange(o.starts_at, o.ends_at, '[)') && tstzrange(b.starts_at, b.ends_at, '[)')
          ORDER BY o.starts_at,o.id LIMIT 1;
        IF FOUND THEN
          IF s.recurrence <> 'once' THEN
            -- The existing cancellation/audit/reminder loop handles any old work row.
            desired_dates := array_remove(desired_dates,d);
            CONTINUE;
          END IF;
          RAISE EXCEPTION USING ERRCODE='23P01', MESSAGE=format('Working shift overlaps %s on %s. Edit or cancel that Leave/OFF scheduled date before assigning work.',upper(conflict_row.status),conflict_row.occurrence_date);
        END IF;$new$;
 IF position(old_block in definition)=0 THEN RAISE EXCEPTION 'Unexpected roster materialization function'; END IF;
 EXECUTE replace(definition,old_block,new_block);
END $$;
