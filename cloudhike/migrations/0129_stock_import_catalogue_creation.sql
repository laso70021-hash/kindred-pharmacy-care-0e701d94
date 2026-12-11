-- A stock file may introduce catalogue products. Preview is read-only; catalogue,
-- prices, external references and batches commit together through existing entries.
DO $$ DECLARE d text; needle text; replacement text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 d:=replace(d,'DECLARE lookup_products jsonb;','DECLARE incoming_codes jsonb:=''{}''; lookup_cores jsonb; lookup_products jsonb;');
 needle:='FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP';
 replacement:=$patch$
 SELECT coalesce(jsonb_object_agg(p.canonical_identity::text,true),'{}'::jsonb)
 INTO lookup_cores FROM products p WHERE p.pharmacy_id=_business;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP$patch$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock validation loop changed';END IF;
 d:=replace(d,needle,replacement);
 needle:='IF coalesce(cardinality(ids),0)<>1 THEN RAISE EXCEPTION ''Code/product does not match exactly one product in this branch. Import its product first or correct its Code'';END IF;';
 replacement:=$patch$
 IF coalesce(cardinality(ids),0)>1 THEN RAISE EXCEPTION 'Several products match this Code/name. Resolve the identity before importing';END IF;
 IF coalesce(cardinality(ids),0)=0 THEN
  IF _feature<>'custom_imports' OR nullif(r->>'Product ID','') IS NOT NULL THEN RAISE EXCEPTION 'Choose an existing product for manual receiving';END IF;
  IF lookup_skus ? v_code OR lookup_external ? v_code THEN RAISE EXCEPTION 'Code already belongs to another product. Correct the Code or Product Name';END IF;
  IF lookup_names ? lower(v_name) THEN RAISE EXCEPTION 'Product exists outside the selected branch. Use its branch or an explicit stock transfer';END IF;
  IF lookup_cores ? afyadawa_private.product_identity_core(v_name,NULL,'piece')::text THEN RAISE EXCEPTION 'A matching catalogue identity already exists. Use its exact Code and Product Name';END IF;
  PERFORM require_business_permission(_business,_branch,'products.create',true);
  sku:=CASE WHEN cfg.code_mode='sku' THEN v_code ELSE 'EL-'||substr(md5(afyadawa_private.product_identity_core(v_name,NULL,'piece')::text),1,20) END;
  IF lookup_skus ? sku THEN RAISE EXCEPTION 'Generated product code conflicts with an existing product';END IF;
 END IF;
 IF incoming_codes ? v_code AND incoming_codes->>v_code IS DISTINCT FROM lower(v_name) THEN RAISE EXCEPTION 'The same Code identifies different products in this file';END IF;
 incoming_codes:=incoming_codes||jsonb_build_object(v_code,lower(v_name));$patch$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock identity validation changed';END IF;
 d:=replace(d,needle,replacement);
 needle:='IF NOT(lookup_products ? pid::text) OR lower(trim(lookup_products->pid::text->>''name'')) IS DISTINCT FROM lower(v_name) THEN';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock name guard changed';END IF;
 d:=replace(d,needle,'IF pid IS NOT NULL AND (NOT(lookup_products ? pid::text) OR lower(trim(lookup_products->pid::text->>''name'')) IS DISTINCT FROM lower(v_name)) THEN');
 needle:='sku:=coalesce(nullif(trim(lookup_products->pid::text->>''sku''),''''),''EL-''||replace(pid::text,''-'',''''));';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock SKU selection changed';END IF;
 d:=replace(d,needle,'IF pid IS NOT NULL THEN '||needle||'END IF;');
 d:=replace(d,'ELSE pid::text||''/''||batch||''/''||expiry END;','ELSE coalesce(pid::text,sku)||''/''||batch||''/''||expiry END;');
 d:=replace(d,'''product_id'',pid,''sku'',sku','''product_id'',pid,''create_product'',(_kind=''stock'' AND pid IS NULL AND jsonb_array_length(errors)=0),''sku'',sku');
 EXECUTE d;

 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 needle:='PERFORM require_business_permission(_business,_branch,''products.edit'',true);';
 replacement:=$patch$
 PERFORM require_business_permission(_business,_branch,'products.edit',true);
 IF pid IS NULL AND (r->>'create_product')::boolean THEN
  PERFORM require_business_permission(_business,_branch,'products.create',true);
  SELECT p.id INTO pid FROM products p WHERE p.pharmacy_id=_business AND p.sku=r->>'sku';
  IF pid IS NULL THEN
   pid:=save_business_entry(_business,'products',jsonb_build_object('name',r->>'name','sku',r->>'sku',
    'unit_of_measurement','piece','min_stock_level','0','quantity','0','branch_code',branch_code,
    'cost_price',r->>'cost','selling_price',r->>'retail','wholesale_price',r->>'wholesale'),NULL);
  END IF;
 END IF;$patch$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock commit permission contract changed';END IF;
 EXECUTE replace(d,needle,replacement);
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN
 jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
