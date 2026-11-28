DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.preserve_business_time_history()'::regprocedure) INTO definition;
 updated:=replace(definition, 'RAISE EXCEPTION ''Only the business owner can configure business time'';', 'RAISE EXCEPTION USING ERRCODE=''42501'',MESSAGE=''Only the business owner can configure business time'';');
 IF updated=definition THEN RAISE EXCEPTION 'Business time permission anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
