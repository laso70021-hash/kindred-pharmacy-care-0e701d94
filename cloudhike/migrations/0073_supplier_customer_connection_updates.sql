-- Linking a previously external contact changes future proposals only. Existing
-- orders retain their original buyer and still require explicit buyer acceptance.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('public.save_supplier_customer(uuid,uuid,jsonb)'::regprocedure) INTO d;
 needle:='IF c.id IS NOT NULL AND c.connected_pharmacy_id IS DISTINCT FROM link THEN';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review saved customer connection guard'; END IF;
 EXECUTE replace(d,needle,'IF c.connected_pharmacy_id IS NOT NULL AND c.connected_pharmacy_id IS DISTINCT FROM link THEN');
 -- The original UPDATE must persist the newly verified identifier as well.
 SELECT pg_get_functiondef('public.save_supplier_customer(uuid,uuid,jsonb)'::regprocedure) INTO d;
 needle:='business_kind=coalesce(_payload->>''kind'',''pharmacy''),receiving_branch_id=receiving';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review verified customer connection update'; END IF;
 EXECUTE replace(d,needle,'business_kind=coalesce(_payload->>''kind'',''pharmacy''),connected_pharmacy_id=link,receiving_branch_id=receiving');
 SELECT pg_get_functiondef('public.create_supplier_sale(uuid,uuid,jsonb,uuid)'::regprocedure) INTO d;
 needle:=' IF NOT FOUND THEN RAISE EXCEPTION ''Choose an active customer from this supplier''; END IF;';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review connected customer revalidation'; END IF;
 EXECUTE replace(d,needle,needle||chr(10)||' IF c.connected_pharmacy_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=c.receiving_branch_id AND pharmacy_id=c.connected_pharmacy_id AND is_active AND pharmacy_is_current(c.connected_pharmacy_id)) THEN RAISE EXCEPTION ''Choose a current connected business and active receiving branch before submitting this sale''; END IF;');
END $$;

CREATE FUNCTION afyadawa_private.supplier_sales_timezone(_pharmacy uuid,_branch uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(settings->'operations'->'branch_timezones'->>_branch::text,settings->'shifts'->>'timezone','Africa/Dar_es_Salaam') FROM pharmacies WHERE id=_pharmacy
$$;
REVOKE ALL ON FUNCTION afyadawa_private.supplier_sales_timezone(uuid,uuid) FROM PUBLIC;
-- SET on the function restores the caller's timezone on return and exceptions.
-- The in-function selection uses the same branch timezone as existing shifts.
DO $$ DECLARE d text;f text;needle text;BEGIN
 FOREACH f IN ARRAY ARRAY['public.create_supplier_sale(uuid,uuid,jsonb,uuid)','public.supplier_sale_catalog(uuid,uuid)'] LOOP
  EXECUTE 'ALTER FUNCTION '||f||' SET TimeZone TO ''Africa/Dar_es_Salaam''';
  SELECT pg_get_functiondef(f::regprocedure) INTO d;
  needle:='PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,true);';
  IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review supplier sales timezone authorization point'; END IF;
  EXECUTE replace(d,needle,needle||chr(10)||' PERFORM set_config(''TimeZone'',afyadawa_private.supplier_sales_timezone(_pharmacy,_branch),true);');
 END LOOP;
 ALTER FUNCTION public.supplier_customer_snapshot(uuid) SET TimeZone TO 'Africa/Dar_es_Salaam';
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('create_supplier_sale','supplier_sale_catalog','save_supplier_customer','supplier_customer_snapshot') THEN jsonb_set(f,'{definition}',to_jsonb((SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=f->>'name' LIMIT 1))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
