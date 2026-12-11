-- Preserve deliberate source catalogue identities. Different Codes may name
-- different products; the user must explicitly confirm that choice in preview.
ALTER TABLE public.products ADD COLUMN source_catalogue_code text;
CREATE UNIQUE INDEX products_source_catalogue_code_unique ON public.products(pharmacy_id,source_catalogue_code) WHERE source_catalogue_code IS NOT NULL;

DO $$ DECLARE d text; needle text;
BEGIN
 SELECT pg_get_functiondef('afyadawa_private.guard_product_identity()'::regprocedure) INTO d;
 needle:='PERFORM pg_advisory_xact_lock';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Product identity trigger changed';END IF;
 d:=replace(d,needle,$patch$
 IF TG_OP='UPDATE' AND NEW.source_catalogue_code IS DISTINCT FROM OLD.source_catalogue_code THEN RAISE EXCEPTION 'Source catalogue codes are immutable';END IF;
 IF NEW.source_catalogue_code IS NOT NULL THEN
  IF TG_OP='INSERT' AND current_setting('afyadawa.source_catalogue_import',true) IS DISTINCT FROM NEW.pharmacy_id::text THEN RAISE EXCEPTION 'Use the reviewed stock import for source catalogue codes' USING ERRCODE='42501';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NEW;
 END IF;
 PERFORM pg_advisory_xact_lock$patch$);EXECUTE d;

 SELECT pg_get_functiondef('afyadawa_private.import_product_identity(uuid,jsonb)'::regprocedure) INTO d;
 needle:='IF target_branch IS NOT NULL AND NOT EXISTS';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Receiving identity branch guard changed';END IF;
 EXECUTE replace(d,needle,'IF (SELECT source_catalogue_code FROM products WHERE id=matches[1]) IS NULL AND target_branch IS NOT NULL AND NOT EXISTS');

 SELECT pg_get_functiondef('afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure) INTO d;
 needle:='''EL-''||substr(md5(afyadawa_private.product_identity_core(v_name,NULL,''piece'')::text),1,20)';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Source catalogue SKU contract changed';END IF;
 d:=replace(d,needle,'''EL-''||substr(md5(v_code),1,20)');
 needle:='ELSE coalesce(pid::text,sku)||''/''||lower(trim(batch))||''/''||expiry END;';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Source catalogue row identity changed';END IF;
 d:=replace(d,needle,'ELSE coalesce(pid::text,CASE WHEN coalesce((_defaults->>''keep_distinct_codes'')::boolean,false) THEN sku ELSE afyadawa_private.product_identity_core(v_name,NULL,''piece'')::text END)||''/''||lower(trim(batch))||''/''||expiry END;');
 EXECUTE d;

 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,'DECLARE prior text:=','DECLARE source_prior text:=coalesce(current_setting(''afyadawa.source_catalogue_import'',true),'''');prior text:=');
 needle:=$old$pid:=save_business_entry(_business,'products',jsonb_build_object('name',r->>'name','sku',r->>'sku',
    'unit_of_measurement','piece','min_stock_level','0','quantity','0','branch_code',branch_code,
    'cost_price',r->>'cost','selling_price',r->>'retail','wholesale_price',r->>'wholesale'),NULL);$old$;
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Stock catalogue creation contract changed';END IF;
 d:=replace(d,needle,$new$
 PERFORM set_config('afyadawa.source_catalogue_import',_business::text,true);
 INSERT INTO products(pharmacy_id,name,sku,source_catalogue_code,unit_of_measurement,min_stock_level,cost_price,selling_price,wholesale_price,is_active,is_prescription_required)
 VALUES(_business,r->>'name',r->>'sku',r->>'code','piece',0,(r->>'cost')::numeric,(r->>'retail')::numeric,(r->>'wholesale')::numeric,true,false) RETURNING id INTO pid;
 PERFORM set_config('afyadawa.source_catalogue_import',source_prior,true);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'stock_import_product_created','product',pid::text,jsonb_build_object('source_code',r->>'code','branch',_branch));
 $new$);EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='enterprise_commit_import' THEN
 jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
