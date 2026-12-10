-- Business-wide review authority does not override a till's explicit branch profile.
DO $$ DECLARE d text;needle text:='PERFORM require_business_permission(_supplier,NULL,''prices.selling'',false);';BEGIN
 SELECT pg_get_functiondef('public.checkout_supplier_pos_order(uuid,uuid,uuid,integer,uuid)'::regprocedure) INTO d;
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review POS warehouse permission integration'; END IF;
 EXECUTE replace(d,needle,needle||chr(10)||' PERFORM require_business_permission(_supplier,_warehouse,''sales.pos'',true);PERFORM require_business_permission(_supplier,_warehouse,''sales.payments'',true);');
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='checkout_supplier_pos_order' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.checkout_supplier_pos_order(uuid,uuid,uuid,integer,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
