-- A narrow template update must retain fields not present in that template.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 IF position('''min_stock_level'',r->>''min_stock''' in d)=0 THEN RAISE EXCEPTION 'Catalogue update contract changed';END IF;
 d:=replace(d,'''min_stock_level'',r->>''min_stock''','''supplier_name'',coalesce((SELECT name FROM suppliers WHERE id=(row_data->>''supplier_id'')::uuid AND pharmacy_id=_business),''''),''min_stock_level'',r->>''min_stock''');EXECUTE d;
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 d:=replace(d,'''category'',r->>''Category''','''category'',trim(r->>''Category'')');
 d:=replace(d,'''barcode'',r->>''Barcode''','''barcode'',trim(r->>''Barcode'')');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
