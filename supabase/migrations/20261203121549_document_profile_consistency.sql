CREATE OR REPLACE FUNCTION afyadawa_private.expand_document_permissions(p text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p,'{}')||
 CASE WHEN 'documents.manage'=ANY(p) THEN ARRAY['documents.upload','documents.analyze','documents.edit','documents.export','documents.delete'] ELSE '{}'::text[] END ||
 CASE WHEN 'products.import'=ANY(p) THEN ARRAY['documents.view','documents.upload','documents.analyze','documents.edit','documents.import','documents.export'] ELSE '{}'::text[] END ||
 CASE WHEN 'prescriptions.create'=ANY(p) THEN ARRAY['documents.view','documents.upload','documents.analyze','documents.edit','documents.import'] ELSE '{}'::text[] END) x ORDER BY x)
$$;
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.document_action_access(uuid,uuid,text)'::regprocedure) INTO d;
 d:=replace(d,' END IF;', $guard$
 ELSIF _action='analyze' AND NOT public.has_business_permission(_pharmacy,_branch,'ai.use',true) THEN reason:='Missing permission: ai.use for document analysis in this branch. Ask the business owner to update your access profile.';
 END IF;$guard$);
 EXECUTE d;
END $$;
NOTIFY pgrst,'reload schema';
