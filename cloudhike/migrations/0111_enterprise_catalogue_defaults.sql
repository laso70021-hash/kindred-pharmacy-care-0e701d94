-- Product templates define catalogue identity only. No batch or quantity is created.
-- Existing prices are retained; new catalogue records are priced on stock receipt.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 IF position('''quantity'',''0'',''branch_code''' in d)=0 THEN RAISE EXCEPTION 'Catalogue defaults contract changed';END IF;
 d:=replace(d,'''quantity'',''0'',''branch_code''','''selling_price'',coalesce(row_data->>''selling_price'',''0''),''cost_price'',coalesce(row_data->>''cost_price'',''0''),''quantity'',''0'',''branch_code''');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
