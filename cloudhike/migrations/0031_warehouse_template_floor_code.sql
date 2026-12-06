DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
-- Local variable names must also work inside the native trusted RPC wrapper.
DO $$ DECLARE d text;BEGIN
 d:=pg_get_functiondef('public.apply_warehouse_layout_template(uuid,uuid,jsonb,uuid,boolean)'::regprocedure);
 d:=replace(d,'code text:=','template_code text:=');
 d:=replace(d,'OR code IS NULL OR code !~','OR template_code IS NULL OR template_code !~');
 d:=replace(d,'''floor_code'',code','''floor_code'',template_code');
 d:=replace(d,'l.code=apply_warehouse_layout_template.code','l.code=template_code');
 d:=replace(d,'''code'',code,','''code'',template_code,');
 d:=replace(d,'''code'',code||','''code'',template_code||');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='apply_warehouse_layout_template' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.apply_warehouse_layout_template(uuid,uuid,jsonb,uuid,boolean)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
