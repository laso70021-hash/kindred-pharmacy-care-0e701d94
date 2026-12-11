-- Native private RLS requires restoring the caller flag even for internal reads.
CREATE OR REPLACE FUNCTION afyadawa_private.enterprise_active(_business uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer boolean;
BEGIN PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT EXISTS(SELECT 1 FROM afyadawa_private.enterprise_configurations WHERE business_id=_business AND active AND(ends_at IS NULL OR ends_at>now())) INTO answer;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
CREATE OR REPLACE FUNCTION public.pharmacy_plan_limits(_pharmacy_id uuid,OUT max_branches integer,OUT max_employees integer) RETURNS record LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(CASE WHEN afyadawa_private.enterprise_active(p.id) THEN e.max_branches END,sp.max_branches,1),coalesce(CASE WHEN afyadawa_private.enterprise_active(p.id) THEN e.max_employees END,sp.max_employees,3) INTO max_branches,max_employees FROM pharmacies p LEFT JOIN subscription_plans sp ON sp.id=p.plan_id LEFT JOIN afyadawa_private.enterprise_configurations e ON e.business_id=p.id WHERE p.id=_pharmacy_id;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION afyadawa_private.enterprise_prepare(_business uuid,_branch uuid,_kind text,_rows jsonb,_defaults jsonb,_feature text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE cfg afyadawa_private.enterprise_configurations;r jsonb;out_rows jsonb:='[]';errors jsonb;pid uuid;matches integer;ids uuid[];sku text;code text;name text;cost numeric;retail numeric;wholesale numeric;qty numeric;rowno integer:=1;batch text;expiry text;candidate uuid;min_stock numeric;seen text[]:='{}';identity_key text;
BEGIN
 IF auth.uid() IS NULL OR NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501';END IF;
 IF _kind NOT IN('products','stock') OR _feature NOT IN('custom_imports','custom_pricing') THEN RAISE EXCEPTION 'Invalid enterprise operation';END IF;
 IF NOT afyadawa_private.enterprise_active(_business) OR NOT pharmacy_is_current(_business) THEN RAISE EXCEPTION 'Enterprise service and business subscription must be current' USING ERRCODE='42501';END IF;
 SELECT * INTO cfg FROM afyadawa_private.enterprise_configurations WHERE business_id=_business;
 IF NOT(_feature=ANY(cfg.features)) THEN RAISE EXCEPTION 'This custom service is not assigned to this business' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_business AND is_active) OR NOT can_access_branch(_business,_branch) THEN RAISE EXCEPTION 'Choose an authorized branch' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_business,_branch,CASE WHEN _kind='products' THEN 'products.create' ELSE 'inventory.receive' END,true);
 IF _feature='custom_imports' THEN PERFORM require_business_permission(_business,_branch,'products.import',true);END IF;
 IF jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Choose between 1 and 5000 rows';END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
  rowno:=rowno+1;errors:='[]';pid:=NULL;sku:=NULL;cost:=NULL;retail:=NULL;wholesale:=NULL;qty:=NULL;min_stock:=NULL;
  name:=trim(coalesce(r->>'Product Name',''));code:=trim(coalesce(r->>'Code',''));batch:=trim(coalesce(nullif(r->>'Batch No',''),_defaults->>'batch_number',''));expiry:=trim(coalesce(nullif(r->>'Expiry Date',''),_defaults->>'expiry_date',''));
  BEGIN
   IF name='' OR length(name)>300 THEN RAISE EXCEPTION 'Product Name is required (max 300 characters)';END IF;
   IF _kind='products' THEN
    IF coalesce(nullif(r->>'Type',''),'Stockable')<>'Stockable' THEN RAISE EXCEPTION 'Type must be Stockable for inventory products';END IF;
    IF coalesce(trim(r->>'Min Stock'),'')='' THEN RAISE EXCEPTION 'Min Stock is required; enter 0 when no threshold is needed';END IF;
    min_stock:=(r->>'Min Stock')::numeric;IF min_stock<0 OR min_stock>1000000000 OR min_stock<>trunc(min_stock) THEN RAISE EXCEPTION 'Min Stock must be a non-negative whole number';END IF;
    IF trim(coalesce(r->>'Barcode',''))<>'' THEN
     SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND barcode=trim(r->>'Barcode');
    ELSE
     SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND lower(trim(products.name))=lower(name);
    END IF;
    IF coalesce(cardinality(ids),0)>1 THEN RAISE EXCEPTION 'Several products match. Resolve product identity before importing';END IF;
    pid:=ids[1];sku:=coalesce((SELECT p.sku FROM products p WHERE id=pid),'EL-'||substr(md5(coalesce(nullif(trim(r->>'Barcode'),''),lower(name))),1,20));
    IF pid IS NOT NULL AND EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid) AND NOT EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid AND branch_id=_branch) THEN RAISE EXCEPTION 'This product belongs to another branch; use an explicit stock transfer or matching branch';END IF;
   ELSE
    IF code='' THEN RAISE EXCEPTION 'Code is required';END IF;
    IF cfg.code_mode='sku' THEN SELECT array_agg(id) INTO ids FROM products WHERE pharmacy_id=_business AND products.sku=code;
    ELSE
     SELECT array_agg(p.id) INTO ids FROM afyadawa_private.enterprise_product_codes c JOIN products p ON p.id=c.product_id AND p.pharmacy_id=c.business_id WHERE c.business_id=_business AND c.code=code;
     IF coalesce(cardinality(ids),0)=0 THEN SELECT array_agg(id) INTO ids FROM products p WHERE pharmacy_id=_business AND lower(trim(p.name))=lower(name) AND(NOT EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=p.id) OR EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=p.id AND branch_id=_branch));END IF;
    END IF;
    IF coalesce(cardinality(ids),0)<>1 THEN RAISE EXCEPTION 'Code/product does not match exactly one product in this branch. Import its product first or correct its Code';END IF;
    pid:=ids[1];
    IF NOT EXISTS(SELECT 1 FROM products WHERE id=pid AND pharmacy_id=_business AND lower(trim(products.name))=lower(name)) THEN RAISE EXCEPTION 'Product Name does not match the selected Code';END IF;
    IF EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid) AND NOT EXISTS(SELECT 1 FROM inventory_batches WHERE product_id=pid AND branch_id=_branch) THEN RAISE EXCEPTION 'Product is not available in the selected branch';END IF;
    SELECT p.sku INTO sku FROM products p WHERE id=pid;
    IF coalesce(trim(r->>'Buy Price'),'')='' OR coalesce(trim(r->>'Quantity'),'')='' THEN RAISE EXCEPTION 'Buy Price and Quantity are required; blank is not zero';END IF;
    cost:=(r->>'Buy Price')::numeric;qty:=(r->>'Quantity')::numeric;
    IF cost<0 OR cost>1000000000000 OR qty<=0 OR qty>1000000000 OR qty<>trunc(qty) THEN RAISE EXCEPTION 'Use a non-negative cost and positive whole-number quantity';END IF;
    retail:=coalesce(nullif(trim(r->>'Sell Price'),'')::numeric,round(cost*(1+cfg.retail_markup/100),2));
    wholesale:=coalesce(nullif(trim(r->>'Wholesale Price'),'')::numeric,round(cost*(1+cfg.wholesale_markup/100),2));
    IF retail<0 OR wholesale<0 OR retail>1000000000000 OR wholesale>1000000000000 THEN RAISE EXCEPTION 'Invalid retail/wholesale price';END IF;
    IF NOT cfg.allow_price_override AND (retail<>round(cost*(1+cfg.retail_markup/100),2) OR wholesale<>round(cost*(1+cfg.wholesale_markup/100),2)) THEN RAISE EXCEPTION 'Prices must follow the business markup assigned by Admin';END IF;
    IF batch='' OR expiry='' THEN RAISE EXCEPTION 'Batch No and Expiry Date are required; supply them per row or in the import defaults';END IF;
    IF expiry !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Expiry Date must use YYYY-MM-DD';END IF;
    PERFORM expiry::date;
    IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=_business AND branch_id=_branch AND product_id=pid AND batch_number=batch AND expiry_date=expiry::date) THEN RAISE EXCEPTION 'Matching batch already exists in this branch. Use the existing stock adjustment workflow';END IF;
   END IF;
   identity_key:=CASE WHEN _kind='products' THEN coalesce(pid::text,sku) ELSE pid::text||'/'||batch||'/'||expiry END;
   IF identity_key=ANY(seen) THEN RAISE EXCEPTION 'Duplicate product/batch within this file';END IF;seen:=array_append(seen,identity_key);
  EXCEPTION WHEN OTHERS THEN errors:=jsonb_build_array(SQLERRM);
  END;
  out_rows:=out_rows||jsonb_build_array(jsonb_build_object('row',rowno,'product_id',pid,'sku',sku,'name',name,'code',code,'category',r->>'Category','barcode',r->>'Barcode','min_stock',min_stock,'cost',cost,'retail',retail,'wholesale',wholesale,'quantity',qty,'total_cost',cost*qty,'batch_number',batch,'expiry_date',expiry,'errors',errors));
 END LOOP;
 RETURN jsonb_build_object('revision',cfg.revision,'rows',out_rows,'valid',NOT EXISTS(SELECT 1 FROM jsonb_array_elements(out_rows)x WHERE jsonb_array_length(x->'errors')>0));
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.enterprise_prepare(uuid,uuid,text,jsonb,jsonb,text) FROM PUBLIC;

CREATE FUNCTION public.enterprise_import_preview(_business uuid,_branch uuid,_kind text,_rows jsonb,_defaults jsonb,_feature text DEFAULT 'custom_imports') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN PERFORM set_config('afyadawa.rpc_definer','on',true);answer:=afyadawa_private.enterprise_prepare(_business,_branch,_kind,_rows,_defaults,_feature);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.enterprise_commit_import(_business uuid,_branch uuid,_kind text,_rows jsonb,_defaults jsonb,_feature text,_revision integer,_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');prepared jsonb;r jsonb;pid uuid;row_data jsonb;old_request afyadawa_private.enterprise_requests;payload jsonb;answer jsonb;fingerprint text;branch_code text;import_id uuid:=gen_random_uuid();
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF auth.uid() IS NULL OR _request IS NULL THEN RAISE EXCEPTION 'Signed-in request required' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM pharmacies WHERE id=_business FOR UPDATE;
 payload:=jsonb_build_object('branch',_branch,'kind',_kind,'rows',_rows,'defaults',_defaults,'feature',_feature,'revision',_revision);
 SELECT * INTO old_request FROM afyadawa_private.enterprise_requests WHERE business_id=_business AND actor_id=auth.uid() AND request_id=_request;
 IF FOUND THEN
  IF old_request.payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'Request key already used';END IF;
  IF NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN old_request.result;
 END IF;
 prepared:=afyadawa_private.enterprise_prepare(_business,_branch,_kind,_rows,_defaults,_feature);
 IF (prepared->>'revision')::integer IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Enterprise settings changed. Preview again' USING ERRCODE='40001';END IF;
 IF NOT(prepared->>'valid')::boolean THEN RAISE EXCEPTION 'Resolve preview errors before saving';END IF;
 fingerprint:=md5(jsonb_build_object('rows',_rows,'defaults',_defaults)::text);
 IF EXISTS(SELECT 1 FROM afyadawa_private.enterprise_imports WHERE business_id=_business AND branch_id=_branch AND kind=_kind AND enterprise_imports.fingerprint=enterprise_commit_import.fingerprint) THEN RAISE EXCEPTION 'This import was already saved';END IF;
 SELECT code INTO branch_code FROM branches WHERE id=_branch AND pharmacy_id=_business;
 FOR r IN SELECT value FROM jsonb_array_elements(prepared->'rows') LOOP
  pid:=(r->>'product_id')::uuid;
  IF _kind='products' THEN
   SELECT coalesce(to_jsonb(p),'{}') INTO row_data FROM products p WHERE id=pid;
   row_data:=coalesce(row_data,'{}')||jsonb_build_object('name',r->>'name','sku',r->>'sku','barcode',coalesce(r->>'barcode',''),'category_name',coalesce(r->>'category',''),'min_stock_level',r->>'min_stock','unit_of_measurement',coalesce(row_data->>'unit_of_measurement','piece'),'quantity','0','branch_code',branch_code);
   pid:=save_business_entry(_business,'products',row_data,pid);
  ELSE
   PERFORM require_business_permission(_business,_branch,'products.edit',true);
   UPDATE products SET cost_price=(r->>'cost')::numeric,selling_price=(r->>'retail')::numeric,wholesale_price=(r->>'wholesale')::numeric WHERE id=pid AND pharmacy_id=_business;
   PERFORM save_business_entry(_business,'batches',jsonb_build_object('product_sku',r->>'sku','branch_code',branch_code,'batch_number',r->>'batch_number','expiry_date',r->>'expiry_date','quantity',r->>'quantity','cost_per_unit',r->>'cost'),NULL);
   IF (SELECT code_mode FROM afyadawa_private.enterprise_configurations WHERE business_id=_business)='external' THEN
    INSERT INTO afyadawa_private.enterprise_product_codes VALUES(_business,r->>'code',pid) ON CONFLICT(business_id,code) DO NOTHING;
   END IF;
  END IF;
 END LOOP;
 INSERT INTO afyadawa_private.enterprise_imports VALUES(import_id,_business,_branch,_kind,fingerprint,jsonb_array_length(_rows),auth.uid(),now());
 answer:=jsonb_build_object('id',import_id,'saved',jsonb_array_length(_rows));
 INSERT INTO afyadawa_private.enterprise_requests VALUES(_business,auth.uid(),_request,payload,answer);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'enterprise_import_saved','enterprise_import',import_id::text,jsonb_build_object('kind',_kind,'branch',_branch,'rows',jsonb_array_length(_rows)));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.enterprise_import_preview(uuid,uuid,text,jsonb,jsonb,text),public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name' NOT IN('enterprise_import_preview','enterprise_commit_import','pharmacy_plan_limits'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN('public.enterprise_import_preview(uuid,uuid,text,jsonb,jsonb,text)'::regprocedure,'public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure,'public.pharmacy_plan_limits(uuid)'::regprocedure))) WHERE singleton;
