DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.preserve_business_time_history()'::regprocedure) INTO definition;
 updated:=replace(definition, 'IF rules IS NOT DISTINCT FROM previous THEN RETURN NEW; END IF;', 'NEW.settings:=jsonb_set(NEW.settings,''{shifts}'',rules); IF rules IS NOT DISTINCT FROM previous THEN RETURN NEW; END IF;');
 IF updated=definition THEN RAISE EXCEPTION 'Legacy settings merge anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
