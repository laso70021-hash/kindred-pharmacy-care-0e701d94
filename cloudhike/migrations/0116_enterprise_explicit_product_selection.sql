-- Manual pricing chooses a known branch SKU. An external code may also be
-- corrected to an exact SKU in the editable preview, without fuzzy matching.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 d:=replace(d,'IF cfg.code_mode=''sku'' THEN','IF cfg.code_mode=''sku'' OR _feature=''custom_pricing'' THEN');
 d:=replace(d,'IF coalesce(cardinality(ids),0)=0 THEN SELECT array_agg(id) INTO ids FROM products p WHERE pharmacy_id=_business AND lower(trim(p.name))=lower(v_name)',
 'IF coalesce(cardinality(ids),0)=0 THEN SELECT array_agg(p.id) INTO ids FROM products p WHERE pharmacy_id=_business AND p.sku=v_code AND lower(trim(p.name))=lower(v_name);END IF; IF coalesce(cardinality(ids),0)=0 THEN SELECT array_agg(id) INTO ids FROM products p WHERE pharmacy_id=_business AND lower(trim(p.name))=lower(v_name)');EXECUTE d;
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'IF (SELECT code_mode','IF _feature=''custom_imports'' AND (SELECT code_mode');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
