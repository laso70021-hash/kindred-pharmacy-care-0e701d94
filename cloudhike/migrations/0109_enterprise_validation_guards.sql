-- Pending seats follow the platform's existing invitation lifecycle.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure) INTO d;
 IF position('AND expires_at>now()' in d)=0 THEN RAISE EXCEPTION 'Enterprise seat contract changed';END IF;
 d:=replace(d,'AND expires_at>now()','');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='admin_save_enterprise' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
