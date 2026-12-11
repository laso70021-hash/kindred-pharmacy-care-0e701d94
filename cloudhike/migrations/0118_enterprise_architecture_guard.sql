-- Market demand reporting is an existing supplier-only capability.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure) INTO d;
 d:=replace(d,'SELECT count(*) INTO branches FROM public.branches',
 'IF ''forecasting''=ANY(features) AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''supplier'') THEN RAISE EXCEPTION ''Market demand forecasting requires the supplier architecture'';END IF; SELECT count(*) INTO branches FROM public.branches');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='admin_save_enterprise' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
