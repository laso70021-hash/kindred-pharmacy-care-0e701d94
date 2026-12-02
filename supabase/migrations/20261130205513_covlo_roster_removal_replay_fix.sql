-- Removing a series after one date was already removed must preserve that date's revision.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.delete_shift_schedule_entry(uuid,uuid,integer,text)'::regprocedure);
 IF position('WHERE schedule_id=s.id;' IN definition)=0 THEN RAISE EXCEPTION 'Review the roster removal contract before patching'; END IF;
 EXECUTE replace(definition,'WHERE schedule_id=s.id;','WHERE schedule_id=s.id AND deleted_at IS NULL;');
END $$;
