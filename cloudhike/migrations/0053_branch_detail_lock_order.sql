-- Match the existing business-entry transaction lock order (business, branch).
DO $$
DECLARE definition text; lock_statement text:='PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;';
BEGIN
 definition:=pg_get_functiondef('public.save_branch_details(uuid,jsonb,uuid)'::regprocedure);
 IF strpos(definition,lock_statement)=0 THEN RAISE EXCEPTION 'Unexpected branch detail lock'; END IF;
 definition:=replace(definition,lock_statement,'');
 definition:=replace(definition,'IF _id IS NULL THEN',lock_statement||E'\n IF _id IS NULL THEN');
 -- Only the first lock is needed; repeated locks on the same row are harmless.
 EXECUTE definition;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='save_branch_details' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.save_branch_details(uuid,jsonb,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
