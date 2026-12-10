-- Supplier sales extend the existing tenant customer directory and product catalogue.
-- Credit configuration is server-owned even where legacy customer forms allow writes.
ALTER TABLE public.customers
 ADD COLUMN business_kind text NOT NULL DEFAULT 'individual' CHECK(business_kind IN ('pharmacy','hospital','clinic','dispensary','individual','other')),
 ADD COLUMN connected_pharmacy_id uuid REFERENCES public.pharmacies(id),
 ADD COLUMN receiving_branch_id uuid REFERENCES public.branches(id),
 ADD COLUMN tin text,
 ADD COLUMN price_category text NOT NULL DEFAULT 'wholesale' CHECK(price_category IN ('retail','wholesale')),
 ADD COLUMN credit_limit numeric(14,2) NOT NULL DEFAULT 0 CHECK(credit_limit>=0),
 ADD COLUMN grace_days integer NOT NULL DEFAULT 21 CHECK(grace_days BETWEEN 0 AND 365),
 ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX supplier_customer_connection ON public.customers(pharmacy_id,connected_pharmacy_id) WHERE connected_pharmacy_id IS NOT NULL;
ALTER TABLE public.products
 ADD COLUMN wholesale_price numeric(14,2) CHECK(wholesale_price>=0),
 ADD COLUMN sales_tax_rate numeric(6,3) NOT NULL DEFAULT 0 CHECK(sales_tax_rate BETWEEN 0 AND 100),
 ADD COLUMN sales_tax_inclusive boolean NOT NULL DEFAULT true;

CREATE FUNCTION afyadawa_private.customer_account_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF current_setting('afyadawa.customer_account_write',true) IS DISTINCT FROM 'on' AND
 ((TG_OP='INSERT' AND (NEW.connected_pharmacy_id IS NOT NULL OR NEW.receiving_branch_id IS NOT NULL OR NEW.credit_limit<>0)) OR
 (TG_OP='UPDATE' AND (NEW.connected_pharmacy_id IS DISTINCT FROM OLD.connected_pharmacy_id OR NEW.receiving_branch_id IS DISTINCT FROM OLD.receiving_branch_id OR NEW.credit_limit IS DISTINCT FROM OLD.credit_limit))) THEN
  RAISE EXCEPTION 'Use the authorized customer account form to change connections or credit limits' USING ERRCODE='42501';
 END IF;
 IF NEW.connected_pharmacy_id IS NOT NULL AND (NEW.connected_pharmacy_id=NEW.pharmacy_id OR NOT EXISTS(SELECT 1 FROM branches WHERE id=NEW.receiving_branch_id AND pharmacy_id=NEW.connected_pharmacy_id AND is_active)) THEN RAISE EXCEPTION 'Choose a verified business and one of its active receiving branches'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER customer_account_guard BEFORE INSERT OR UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION afyadawa_private.customer_account_guard();
REVOKE ALL ON FUNCTION afyadawa_private.customer_account_guard() FROM PUBLIC;

CREATE TABLE afyadawa_private.supplier_sale_drafts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid NOT NULL REFERENCES public.branches(id),actor_id uuid NOT NULL REFERENCES auth.users(id),
 revision integer NOT NULL DEFAULT 1,payload jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE afyadawa_private.supplier_sale_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.supplier_sale_drafts FROM PUBLIC;

CREATE FUNCTION afyadawa_private.require_supplier_sales(_pharmacy uuid,_branch uuid,_write boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier workspace access required' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,CASE WHEN _write THEN 'sales.create' ELSE 'sales.history' END,_write);
 PERFORM require_business_permission(_pharmacy,_branch,'prices.selling',false);
 IF NOT _write AND NOT can_reconcile_shift(_pharmacy,_branch) THEN RAISE EXCEPTION 'Financial reconciliation access is required to view customer balances and invoice payments' USING ERRCODE='42501'; END IF;
 IF _write AND NOT pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'A current subscription is required' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.require_supplier_sales(uuid,uuid,boolean) FROM PUBLIC;

CREATE FUNCTION public.save_supplier_customer(_pharmacy uuid,_customer uuid,_payload jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); account_prior text:=coalesce(current_setting('afyadawa.customer_account_write',true),'off');c customers;link uuid;receiving uuid;lim numeric; result uuid;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,NULL,true);
 PERFORM require_business_permission(_pharmacy,NULL,'crm.manage',true);
 IF _payload-ARRAY['name','phone','email','address','tin','kind','connected_id','receiving_branch_id','price_category','credit_limit','grace_days','active']<>'{}'::jsonb OR length(trim(coalesce(_payload->>'name','')))=0 OR length(_payload->>'name')>200 OR length(trim(coalesce(_payload->>'phone','')))=0 OR length(_payload->>'phone')>50 OR length(coalesce(_payload->>'address',''))>1000 THEN RAISE EXCEPTION 'Enter a customer name, phone and valid contact details'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _customer IS NOT NULL THEN SELECT * INTO STRICT c FROM customers WHERE id=_customer AND pharmacy_id=_pharmacy FOR UPDATE; END IF;
 link:=nullif(_payload->>'connected_id','')::uuid;receiving:=nullif(_payload->>'receiving_branch_id','')::uuid;lim:=coalesce((_payload->>'credit_limit')::numeric,0);
 IF lim IS DISTINCT FROM coalesce(c.credit_limit,0) THEN PERFORM require_business_permission(_pharmacy,NULL,'finance.reconcile',true); END IF;
 IF lim<0 OR lim<>round(lim,2) THEN RAISE EXCEPTION 'Enter a nonnegative credit limit with at most two decimal places'; END IF;
 IF c.id IS NOT NULL AND c.connected_pharmacy_id IS DISTINCT FROM link THEN RAISE EXCEPTION 'A saved customer connection cannot be reassigned; register a separate customer'; END IF;
 IF link IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches b JOIN pharmacies p ON p.id=b.pharmacy_id WHERE p.id=link AND p.id<>_pharmacy AND b.id=receiving AND b.is_active AND pharmacy_is_current(p.id)) THEN RAISE EXCEPTION 'Choose a current registered business and active receiving branch'; END IF;
 PERFORM set_config('afyadawa.customer_account_write','on',true);
 IF c.id IS NULL THEN
  INSERT INTO customers(pharmacy_id,full_name,phone,email,address,tin,business_kind,connected_pharmacy_id,receiving_branch_id,price_category,credit_limit,grace_days,is_active)
  VALUES(_pharmacy,trim(_payload->>'name'),trim(_payload->>'phone'),nullif(_payload->>'email',''),nullif(_payload->>'address',''),nullif(_payload->>'tin',''),coalesce(_payload->>'kind','pharmacy'),link,receiving,coalesce(_payload->>'price_category','wholesale'),lim,coalesce((_payload->>'grace_days')::int,21),coalesce((_payload->>'active')::boolean,true)) RETURNING id INTO result;
 ELSE
  UPDATE customers SET full_name=trim(_payload->>'name'),phone=trim(_payload->>'phone'),email=nullif(_payload->>'email',''),address=nullif(_payload->>'address',''),tin=nullif(_payload->>'tin',''),business_kind=coalesce(_payload->>'kind','pharmacy'),receiving_branch_id=receiving,price_category=coalesce(_payload->>'price_category','wholesale'),credit_limit=lim,grace_days=coalesce((_payload->>'grace_days')::int,21),is_active=coalesce((_payload->>'active')::boolean,true) WHERE id=c.id RETURNING id INTO result;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'save_customer','customers',result::text,jsonb_build_object('connection',link,'credit_limit',lim,'previous_credit_limit',c.credit_limit));
 PERFORM set_config('afyadawa.customer_account_write',account_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.customer_account_write',account_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.supplier_sale_catalog(_pharmacy uuid,_branch uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active warehouse'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'generic_name',p.generic_name,'barcode',p.barcode,'sku',p.sku,'strength',p.strength,'retail_price',p.selling_price,'wholesale_price',coalesce(p.wholesale_price,p.selling_price),'tax_rate',p.sales_tax_rate,'tax_inclusive',p.sales_tax_inclusive,'prescription_required',p.is_prescription_required,'available',least(transfer_available_qty(p.id,_branch,NULL),afyadawa_private.orderable_stock(p.id,NULL)),'batches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'number',b.batch_number,'expiry',b.expiry_date,'available',afyadawa_private.continuity_batch_available(b.id,b.quantity)) ORDER BY b.expiry_date,b.created_at,b.id),'[]') FROM inventory_batches b WHERE b.product_id=p.id AND b.branch_id=_branch AND b.expiry_date>=current_date AND b.quality_status='released' AND b.quantity>0)) ORDER BY p.name),'[]') INTO result FROM products p WHERE p.pharmacy_id=_pharmacy AND p.is_active AND p.merged_into IS NULL;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.supplier_sale_draft(_pharmacy uuid,_branch uuid,_id uuid,_revision integer,_payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d afyadawa_private.supplier_sale_drafts;result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,true);
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active warehouse'; END IF;
 IF _payload IS NOT NULL AND (jsonb_typeof(_payload)<>'object' OR octet_length(_payload::text)>100000) THEN RAISE EXCEPTION 'Draft is too large or invalid'; END IF;
 IF _id IS NULL AND _payload IS NULL THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY updated_at DESC),'[]') INTO result FROM afyadawa_private.supplier_sale_drafts x WHERE pharmacy_id=_pharmacy AND branch_id=_branch AND actor_id=auth.uid();RETURN result;
 END IF;
 IF _id IS NOT NULL THEN
  SELECT * INTO d FROM afyadawa_private.supplier_sale_drafts WHERE id=_id AND pharmacy_id=_pharmacy AND branch_id=_branch AND actor_id=auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Draft unavailable' USING ERRCODE='42501'; END IF;
  IF d.revision IS DISTINCT FROM _revision THEN RAISE EXCEPTION 'Draft changed in another window; reload it'; END IF;
  IF _payload IS NULL THEN DELETE FROM afyadawa_private.supplier_sale_drafts WHERE id=d.id;RETURN '{}'::jsonb; END IF;
  UPDATE afyadawa_private.supplier_sale_drafts SET payload=_payload,revision=revision+1,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 ELSE
  INSERT INTO afyadawa_private.supplier_sale_drafts(pharmacy_id,branch_id,actor_id,payload) VALUES(_pharmacy,_branch,auth.uid(),_payload) RETURNING * INTO d;
 END IF;
 RETURN to_jsonb(d);
END $$;

CREATE FUNCTION public.configure_supplier_sale_product(_pharmacy uuid,_branch uuid,_product uuid,_retail numeric,_wholesale numeric,_tax numeric,_inclusive boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');p products;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,true);PERFORM require_business_permission(_pharmacy,_branch,'products.edit',true);
 IF _retail IS NULL OR _retail<=0 OR _retail<>round(_retail,2) OR _wholesale IS NULL OR _wholesale<=0 OR _wholesale<>round(_wholesale,2) OR _tax IS NULL OR _tax NOT BETWEEN 0 AND 100 OR _tax<>round(_tax,3) OR _inclusive IS NULL THEN RAISE EXCEPTION 'Enter positive retail and wholesale prices, a tax rate from 0 to 100 and the tax calculation method'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO p FROM products WHERE id=_product AND pharmacy_id=_pharmacy AND is_active AND merged_into IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active product unavailable'; END IF;
 UPDATE products SET selling_price=_retail,wholesale_price=_wholesale,sales_tax_rate=_tax,sales_tax_inclusive=_inclusive WHERE id=p.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'configure_sales_prices_tax','products',p.id::text,jsonb_build_object('retail',_retail,'wholesale',_wholesale,'tax_rate',_tax,'inclusive',_inclusive,'previous',jsonb_build_object('retail',p.selling_price,'wholesale',p.wholesale_price,'tax_rate',p.sales_tax_rate,'inclusive',p.sales_tax_inclusive)));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

REVOKE ALL ON FUNCTION public.save_supplier_customer(uuid,uuid,jsonb),public.supplier_sale_catalog(uuid,uuid),public.supplier_sale_draft(uuid,uuid,uuid,integer,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.configure_supplier_sale_product(uuid,uuid,uuid,numeric,numeric,numeric,boolean) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('save_supplier_customer','supplier_sale_catalog','supplier_sale_draft','configure_supplier_sale_product'))) WHERE singleton;
