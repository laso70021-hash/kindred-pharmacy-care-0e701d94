DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
DO $$ DECLARE d text;BEGIN
 d:=pg_get_functiondef('public.apply_warehouse_layout_template(uuid,uuid,jsonb,uuid,boolean)'::regprocedure);
 d:=replace(d,'PERFORM pg_advisory_xact_lock(hashtextextended(''warehouse:''||_branch::text,0));','PERFORM pg_advisory_xact_lock(hashtextextended(''warehouse-template:''||_pharmacy::text||auth.uid()::text||_key::text,0)); PERFORM pg_advisory_xact_lock(hashtextextended(''warehouse:''||_branch::text,0));');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='apply_warehouse_layout_template' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.apply_warehouse_layout_template(uuid,uuid,jsonb,uuid,boolean)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
