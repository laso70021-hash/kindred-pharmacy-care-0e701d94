-- Owner-managed durations for new shifts; existing shifts and business opening hours stay independent.
CREATE OR REPLACE FUNCTION public.enforce_owner_shift_duration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE rules jsonb; minutes integer;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.scheduled_minutes IS DISTINCT FROM OLD.scheduled_minutes AND NOT is_pharmacy_owner(OLD.pharmacy_id) THEN
   RAISE EXCEPTION 'Only the business owner can change planned working hours';
  END IF;
  RETURN NEW;
 END IF;
 SELECT settings->'shifts' INTO rules FROM pharmacies WHERE id=NEW.pharmacy_id;
 minutes:=coalesce((rules->'employee_minutes'->>NEW.user_id::text)::integer,(rules->>'default_shift_minutes')::integer,480);
 IF minutes NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Owner-configured duration must be 1 to 16 hours'; END IF;
 NEW.scheduled_minutes:=minutes;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_owner_shift_duration() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER owner_shift_duration BEFORE INSERT OR UPDATE OF scheduled_minutes ON public.employee_shifts
FOR EACH ROW EXECUTE FUNCTION public.enforce_owner_shift_duration();

-- Validate settings even on privileged direct writes; existing save_shift_rules still checks actual ownership.
CREATE OR REPLACE FUNCTION public.validate_owner_shift_durations() RETURNS trigger
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE rules jsonb:=NEW.settings->'shifts'; item record;
BEGIN
 IF (rules->'default_shift_minutes') IS NOT NULL AND ((rules->>'default_shift_minutes') !~ '^[0-9]+$' OR (rules->>'default_shift_minutes')::numeric NOT BETWEEN 60 AND 960) THEN RAISE EXCEPTION 'Default shift duration must be 60 to 960 minutes'; END IF;
 IF (rules->'employee_minutes') IS NOT NULL THEN
  IF jsonb_typeof(rules->'employee_minutes')<>'object' THEN RAISE EXCEPTION 'Employee durations must be an object'; END IF;
  FOR item IN SELECT key,value FROM jsonb_each_text(rules->'employee_minutes') LOOP
   IF item.value !~ '^[0-9]+$' OR item.value::numeric NOT BETWEEN 60 AND 960 THEN RAISE EXCEPTION 'Employee duration must be 60 to 960 minutes'; END IF;
   IF NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=NEW.id AND user_id::text=item.key) AND NEW.owner_id::text<>item.key THEN RAISE EXCEPTION 'Employee duration belongs to another business'; END IF;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_owner_shift_durations() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER validate_owner_shift_durations BEFORE UPDATE OF settings ON public.pharmacies
FOR EACH ROW WHEN (OLD.settings IS DISTINCT FROM NEW.settings) EXECUTE FUNCTION public.validate_owner_shift_durations();

-- Keep the start-event duration consistent with the authoritative inserted shift.
DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.start_shift(uuid,uuid,integer,numeric,text)'::regprocedure) INTO definition;
 updated:=replace(definition, '''start'', _minutes,', '''start'', (SELECT scheduled_minutes FROM employee_shifts WHERE id=new_id),');
 IF updated=definition THEN RAISE EXCEPTION 'start_shift duration audit anchor changed'; END IF;
 EXECUTE updated;
 SELECT pg_get_functiondef('public.accept_handover(uuid,numeric,text,integer)'::regprocedure) INTO definition;
 updated:=replace(definition, '''start'', _minutes,', '''start'', (SELECT scheduled_minutes FROM employee_shifts WHERE id=new_id),');
 IF updated=definition THEN RAISE EXCEPTION 'handover duration audit anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
