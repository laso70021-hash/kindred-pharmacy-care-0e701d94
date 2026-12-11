DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 IF position('min_stock:=(r->>''Min Stock'')::numeric;' in d)=0 THEN RAISE EXCEPTION 'Product preview contract changed';END IF;
 d:=replace(d,'min_stock:=(r->>''Min Stock'')::numeric;','IF trim(coalesce(r->>''Category'',''''))<>'''' AND (SELECT count(*) FROM categories WHERE pharmacy_id=_business AND lower(trim(categories.name))=lower(trim(r->>''Category'')))<>1 THEN RAISE EXCEPTION ''Category must match one existing business category. Add it under Categories first'';END IF; min_stock:=(r->>''Min Stock'')::numeric;');EXECUTE d;
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'coalesce(r->>''barcode'','''')','coalesce(nullif(r->>''barcode'',''''),row_data->>''barcode'','''')');
 d:=replace(d,'coalesce(r->>''category'','''')','coalesce(nullif(r->>''category'',''''),(SELECT name FROM categories WHERE id=(row_data->>''category_id'')::uuid AND pharmacy_id=_business),'''')');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
