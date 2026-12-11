-- Read the tenant's catalogue once instead of scanning it for each product row.
-- Retain duplicate detection and the existing branch-membership checks below.
DO $$
DECLARE definition text; old_name text:='SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND lower(trim(products.name))=lower(v_name);';
 old_barcode text:='SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND barcode=trim(r->>''Barcode'');';
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO definition;
 IF position(old_name IN definition)=0 OR position(old_barcode IN definition)=0 THEN
   RAISE EXCEPTION 'Enterprise product identity contract changed';
 END IF;
 definition:=replace(definition,'DECLARE cfg afyadawa_private.enterprise_configurations;',
   'DECLARE lookup_names jsonb; lookup_barcodes jsonb; cfg afyadawa_private.enterprise_configurations;');
 definition:=replace(definition,'FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP',$body$
 IF _kind='products' THEN
   SELECT coalesce(jsonb_object_agg(k,identities),'{}'::jsonb) INTO lookup_names FROM
     (SELECT lower(trim(p.name)) k,jsonb_agg(p.id) identities FROM public.products p
       WHERE p.pharmacy_id=_business AND p.name IS NOT NULL GROUP BY lower(trim(p.name))) names;
   SELECT coalesce(jsonb_object_agg(k,identities),'{}'::jsonb) INTO lookup_barcodes FROM
     (SELECT p.barcode k,jsonb_agg(p.id) identities FROM public.products p
       WHERE p.pharmacy_id=_business AND p.barcode IS NOT NULL GROUP BY p.barcode) barcodes;
 END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
 $body$);
 definition:=replace(definition,old_name,
   'ids:=ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_names->lower(v_name)));');
 definition:=replace(definition,old_barcode,
   'ids:=ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_barcodes->trim(r->>''Barcode'')));');
 EXECUTE definition;
END $$;
