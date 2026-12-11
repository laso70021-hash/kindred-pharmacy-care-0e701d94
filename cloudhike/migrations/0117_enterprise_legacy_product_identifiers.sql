-- Migrated catalogue records may lack a SKU. Manual selection carries the
-- actual product id and never guesses between same-name medicines.
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 IF position('IF v_code=''''' in d)=0 THEN RAISE EXCEPTION 'Manual product identity contract changed';END IF;
 d:=replace(d,'IF v_code='''' THEN RAISE EXCEPTION ''Code is required'';END IF;',
 'IF _feature=''custom_pricing'' AND nullif(r->>''Product ID'','''') IS NOT NULL THEN SELECT array_agg(p.id) INTO ids FROM products p WHERE p.pharmacy_id=_business AND p.id=(r->>''Product ID'')::uuid; ELSE IF v_code='''' THEN RAISE EXCEPTION ''Code is required'';END IF;');
 d:=replace(d,'IF coalesce(cardinality(ids),0)<>1 THEN','END IF; IF coalesce(cardinality(ids),0)<>1 THEN');
 d:=replace(d,'SELECT p.sku INTO sku FROM products p WHERE id=pid;','SELECT coalesce(nullif(trim(p.sku),''''),''EL-''||replace(p.id::text,''-'','''')) INTO sku FROM products p WHERE id=pid;');EXECUTE d;
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'UPDATE products SET cost_price=', 'UPDATE products SET sku=coalesce(nullif(trim(sku),''''),r->>''sku''),cost_price=');EXECUTE d;
 SELECT pg_get_functiondef('public.enterprise_product_choices(uuid,uuid)'::regprocedure) INTO d;
 d:=replace(d,'p.id,p.name,p.sku,','p.id,p.name,p.sku,p.strength,p.packaging,p.unit_of_measurement,p.barcode,');EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN('enterprise_commit_import','enterprise_product_choices') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
