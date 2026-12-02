-- Use the existing allowlisted document-write permission.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.require_covlo_document_permission(uuid,uuid,text)'::regprocedure);
 IF position('''documents.create''' IN definition)=0 THEN RAISE EXCEPTION 'Review the supplier capture permission contract'; END IF;
 EXECUTE replace(definition,'''documents.create''','''documents.manage''');
END $$;
