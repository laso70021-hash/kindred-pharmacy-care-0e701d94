DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
-- Forward correction: disambiguate a local variable from the parent_id column.
DO $$ DECLARE d text;BEGIN
 d:=pg_get_functiondef('public.save_warehouse_location(uuid,uuid,jsonb)'::regprocedure);
 d:=replace(d,'parent_id uuid:=','chosen_parent uuid:=');
 d:=replace(d,'IF parent_id IS NOT NULL','IF chosen_parent IS NOT NULL');
 d:=replace(d,'WHERE id=parent_id AND','WHERE id=chosen_parent AND');
 d:=replace(d,'(parent_id IS NULL)','(chosen_parent IS NULL)');
 d:=replace(d,'VALUES(_pharmacy,_branch,parent_id,kind','VALUES(_pharmacy,_branch,chosen_parent,kind');
 d:=replace(d,'existing.parent_id IS DISTINCT FROM parent_id','existing.parent_id IS DISTINCT FROM chosen_parent');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='save_warehouse_location' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.save_warehouse_location(uuid,uuid,jsonb)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
