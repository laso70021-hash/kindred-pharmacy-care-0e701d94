-- Build one tenant-owned validation context per request. Per-row validation
-- must not repeatedly scan catalogues, categories or batches under RLS.
-- Exact identity, branch membership, ambiguity and duplicate-batch rules remain.
DO $$
DECLARE definition text; n integer;
 old_parts text[]:=ARRAY[
 $s$DECLARE lookup_names jsonb;$s$,
 $s$FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP$s$,
 $s$(SELECT count(*) FROM categories WHERE pharmacy_id=_business AND lower(trim(categories.name))=lower(trim(r->>'Category')))$s$,
 $s$(SELECT p.sku FROM products p WHERE id=pid)$s$,
 $s$EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid)$s$,
 $s$EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid AND branch_id=_branch)$s$,
 $s$SELECT array_agg(p.id) INTO ids FROM products p WHERE p.pharmacy_id=_business AND p.id=(r->>'Product ID')::uuid;$s$,
 $s$SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND products.sku=v_code;$s$,
 $s$SELECT array_agg(p.id) INTO ids FROM afyadawa_private.enterprise_product_codes c JOIN products p ON p.id=c.product_id AND p.pharmacy_id=c.business_id WHERE c.business_id=_business AND c.code=v_code;$s$,
 $s$SELECT array_agg(p.id) INTO ids FROM products p WHERE pharmacy_id=_business AND p.sku=v_code AND lower(trim(p.name))=lower(v_name);$s$,
 $s$SELECT array_agg(id) INTO ids FROM products p WHERE pharmacy_id=_business AND p.id=ANY(ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_names->lower(v_name)))) AND lower(trim(p.name))=lower(v_name) AND(NOT EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=p.id) OR EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=p.id AND branch_id=_branch));$s$,
 $s$IF NOT EXISTS(SELECT 1 FROM products WHERE id=pid AND pharmacy_id=_business AND lower(trim(products.name))=lower(v_name)) THEN$s$,
 $s$SELECT coalesce(nullif(trim(p.sku),''),'EL-'||replace(p.id::text,'-','')) INTO sku FROM products p WHERE id=pid;$s$,
 $s$EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=_business AND branch_id=_branch AND product_id=pid AND batch_number=batch AND expiry_date=expiry::date)$s$
 ];
 new_parts text[]:=ARRAY[
 $s$DECLARE lookup_products jsonb; lookup_skus jsonb; lookup_external jsonb; lookup_categories jsonb; lookup_membership jsonb; lookup_batches jsonb; lookup_names jsonb;$s$,
 $s$
 SELECT coalesce(jsonb_object_agg(p.id::text,jsonb_build_object('name',p.name,'sku',p.sku)),'{}'::jsonb)
 INTO lookup_products FROM public.products p WHERE p.pharmacy_id=_business;
 SELECT coalesce(jsonb_object_agg(k,identities),'{}'::jsonb) INTO lookup_skus FROM
   (SELECT p.sku k,jsonb_agg(p.id) identities FROM public.products p WHERE p.pharmacy_id=_business AND p.sku IS NOT NULL GROUP BY p.sku) codes;
 SELECT coalesce(jsonb_object_agg(k,identities),'{}'::jsonb) INTO lookup_external FROM
   (SELECT c.code k,jsonb_agg(p.id) identities FROM afyadawa_private.enterprise_product_codes c
    JOIN public.products p ON p.id=c.product_id AND p.pharmacy_id=c.business_id WHERE c.business_id=_business GROUP BY c.code) codes;
 SELECT coalesce(jsonb_object_agg(k,matched),'{}'::jsonb) INTO lookup_categories FROM
   (SELECT lower(trim(c.name)) k,count(*) matched FROM public.categories c WHERE c.pharmacy_id=_business AND c.name IS NOT NULL GROUP BY lower(trim(c.name))) categories;
 SELECT coalesce(jsonb_object_agg(product_id::text,jsonb_build_object('selected',selected)),'{}'::jsonb) INTO lookup_membership FROM
   (SELECT b.product_id,bool_or(b.branch_id=_branch) selected FROM public.inventory_batches b
    JOIN public.products p ON p.id=b.product_id WHERE p.pharmacy_id=_business GROUP BY b.product_id) membership;
 SELECT coalesce(jsonb_object_agg(jsonb_build_array(b.product_id::text,b.batch_number,to_char(b.expiry_date,'YYYY-MM-DD'))::text,true),'{}'::jsonb)
 INTO lookup_batches FROM public.inventory_batches b WHERE b.pharmacy_id=_business AND b.branch_id=_branch;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP$s$,
 $s$coalesce((lookup_categories->>lower(trim(r->>'Category')))::integer,0)$s$,
 $s$(lookup_products->pid::text->>'sku')$s$,
 $s$(lookup_membership ? pid::text)$s$,
 $s$coalesce((lookup_membership->pid::text->>'selected')::boolean,false)$s$,
 $s$ids:=CASE WHEN lookup_products ? ((r->>'Product ID')::uuid)::text THEN ARRAY[(r->>'Product ID')::uuid] ELSE ARRAY[]::uuid[] END;$s$,
 $s$ids:=ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_skus->v_code));$s$,
 $s$ids:=ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(lookup_external->v_code));$s$,
 $s$ids:=ARRAY(SELECT candidate.value::uuid FROM jsonb_array_elements_text(lookup_skus->v_code) candidate(value) WHERE lower(trim(lookup_products->candidate.value->>'name'))=lower(v_name));$s$,
 $s$ids:=ARRAY(SELECT candidate.value::uuid FROM jsonb_array_elements_text(lookup_names->lower(v_name)) candidate(value) WHERE NOT(lookup_membership ? candidate.value) OR coalesce((lookup_membership->candidate.value->>'selected')::boolean,false));$s$,
 $s$IF NOT(lookup_products ? pid::text) OR lower(trim(lookup_products->pid::text->>'name')) IS DISTINCT FROM lower(v_name) THEN$s$,
 $s$sku:=coalesce(nullif(trim(lookup_products->pid::text->>'sku'),''),'EL-'||replace(pid::text,'-',''));$s$,
 $s$(lookup_batches ? jsonb_build_array(pid::text,batch,expiry)::text)$s$
 ];
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO definition;
 IF cardinality(old_parts)<>cardinality(new_parts) THEN RAISE EXCEPTION 'Validation context patch is incomplete';END IF;
 FOR n IN 1..cardinality(old_parts) LOOP
   IF position(old_parts[n] IN definition)=0 THEN RAISE EXCEPTION 'Validation context contract changed at step %',n;END IF;
   definition:=replace(definition,old_parts[n],new_parts[n]);
 END LOOP;
 EXECUTE definition;
END $$;
