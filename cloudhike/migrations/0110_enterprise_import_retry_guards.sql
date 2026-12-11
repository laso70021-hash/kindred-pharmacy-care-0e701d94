DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 IF position('enterprise_commit_import.fingerprint' in d)=0 THEN RAISE EXCEPTION 'Import fingerprint contract changed';END IF;
 d:=replace(d,'fingerprint text;','v_fingerprint text;');
 d:=replace(d,'fingerprint:=','v_fingerprint:=');
 d:=replace(d,'enterprise_commit_import.fingerprint','v_fingerprint');
 d:=replace(d,',_kind,fingerprint,',',_kind,v_fingerprint,');EXECUTE d;
 SELECT pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure) INTO d;
 d:=replace(d,'AND accepted_at IS NULL','AND status=''pending''');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN('enterprise_commit_import','admin_save_enterprise') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
