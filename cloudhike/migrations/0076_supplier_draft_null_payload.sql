-- Native JSON RPC parameters can represent an absent draft as JSON null.
-- Treat it like SQL NULL for listing/deleting, before validating saved objects.
DO $$ DECLARE definition text; needle text; BEGIN
 SELECT pg_get_functiondef('public.supplier_sale_draft(uuid,uuid,uuid,integer,jsonb)'::regprocedure) INTO definition;
 needle := 'IF _payload IS NOT NULL AND (jsonb_typeof(_payload)';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review supplier draft validation before migration'; END IF;
 definition := replace(definition,needle,'_payload := NULLIF(_payload, ''null''::jsonb);' || chr(10) || ' IF _payload IS NOT NULL AND (jsonb_typeof(_payload)');
 EXECUTE definition;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='supplier_sale_draft' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.supplier_sale_draft(uuid,uuid,uuid,integer,jsonb)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
