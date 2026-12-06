-- A creator can assign a manager before having any branch to edit.
DO $$
DECLARE definition text; old_guard text:='NOT has_any_business_permission(_pharmacy,''branches.manage'')';
BEGIN
 definition:=pg_get_functiondef('public.branch_manager_choices(uuid)'::regprocedure);
 IF strpos(definition,old_guard)=0 THEN RAISE EXCEPTION 'Unexpected manager choice guard'; END IF;
 EXECUTE replace(definition,old_guard,'NOT (has_any_business_permission(_pharmacy,''branches.manage'') OR has_business_permission(_pharmacy,NULL,''branches.create'',false))');
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='branch_manager_choices' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.branch_manager_choices(uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
