DO $patch$
DECLARE definition text; updated text;
BEGIN
 SELECT pg_get_functiondef('public.create_business_document(uuid,text,jsonb)'::regprocedure) INTO definition;
 updated:=regexp_replace(definition,'(^|[^[:alnum:]_.])sale_id([^[:alnum:]_]|$)','\1v_source_sale_id\2','g');
 IF updated=definition THEN RAISE EXCEPTION 'Sale document variable anchor changed'; END IF;
 EXECUTE updated;
END $patch$;
