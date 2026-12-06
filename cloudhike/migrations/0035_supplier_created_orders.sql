DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Verified CloudHike development target required'; END IF; END $$;
ALTER TABLE public.wholesale_orders ADD COLUMN order_origin text NOT NULL DEFAULT 'buyer' CHECK(order_origin IN ('buyer','supplier'));
CREATE TABLE afyadawa_private.supplier_order_keys(supplier_id uuid NOT NULL,request_id uuid NOT NULL,actor_id uuid NOT NULL,payload_hash text NOT NULL,order_id uuid NOT NULL REFERENCES public.wholesale_orders(id),PRIMARY KEY(supplier_id,request_id));
ALTER TABLE afyadawa_private.supplier_order_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.supplier_order_keys FROM PUBLIC;
CREATE FUNCTION public.supplier_order_customers(_supplier uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING errcode='42501'; END IF;
 PERFORM require_business_permission(_supplier,NULL,'procurement.manage',true);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier workspace required'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('business_id',p.id,'business_name',p.name,'branch_id',b.id,'branch_name',b.name) ORDER BY p.name,b.name),'[]') INTO result
 FROM pharmacies p JOIN branches b ON b.pharmacy_id=p.id AND b.is_active WHERE p.id<>_supplier AND pharmacy_is_current(p.id);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_order_customers(uuid) FROM PUBLIC;
CREATE FUNCTION public.create_supplier_customer_order(_supplier uuid,_buyer uuid,_branch uuid,_items jsonb,_note text,_request uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE order_id uuid; item jsonb; sp products; qty integer; total numeric:=0; fingerprint text; cached afyadawa_private.supplier_order_keys; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING errcode='42501'; END IF;
 PERFORM require_business_permission(_supplier,NULL,'procurement.manage',true);
 IF NOT pharmacy_is_current(_supplier) OR _request IS NULL OR _buyer IS NULL OR _branch IS NULL OR _buyer=_supplier THEN RAISE EXCEPTION 'Current supplier, customer branch and request key required'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type='supplier') THEN RAISE EXCEPTION 'Supplier workspace required'; END IF;
 IF NOT pharmacy_is_current(_buyer) OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_buyer AND is_active) THEN RAISE EXCEPTION 'Choose a current customer and active receiving branch'; END IF;
 IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 100 OR length(coalesce(_note,''))>2000 THEN RAISE EXCEPTION 'Choose 1–100 products and a note up to 2000 characters'; END IF;
 IF (SELECT count(DISTINCT i->>'product_id') FROM jsonb_array_elements(_items)i)<>jsonb_array_length(_items) OR EXISTS(SELECT 1 FROM jsonb_array_elements(_items)i WHERE i-ARRAY['product_id','quantity']<>'{}'::jsonb OR jsonb_typeof(i->'quantity') IS DISTINCT FROM 'number' OR coalesce(i->>'quantity','')!~'^[1-9][0-9]{0,5}$') THEN RAISE EXCEPTION 'Choose each supplier product once with a positive whole quantity; prices are verified by the server'; END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('buyer',_buyer,'branch',_branch,'items',_items,'note',_note)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-order:'||_supplier::text||':'||_request::text,0));
 SELECT * INTO cached FROM afyadawa_private.supplier_order_keys WHERE supplier_id=_supplier AND request_id=_request;
 IF FOUND THEN
  IF cached.actor_id<>auth.uid() OR cached.payload_hash<>fingerprint THEN RAISE EXCEPTION 'Request key already used for different data or actor' USING errcode='42501'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN cached.order_id;
 END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
  SELECT * INTO sp FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=_supplier AND is_active FOR SHARE;
  IF NOT FOUND OR sp.selling_price IS NULL OR sp.selling_price<=0 THEN RAISE EXCEPTION 'Choose an active supplier product with a configured selling price'; END IF;
  qty:=(item->>'quantity')::integer;
  IF qty>(SELECT coalesce(sum(quantity),0) FROM inventory_batches WHERE pharmacy_id=_supplier AND product_id=sp.id AND quantity>0 AND expiry_date>=current_date AND quality_status='released') THEN RAISE EXCEPTION 'Requested quantity exceeds current usable supplier stock'; END IF;
  total:=total+qty*sp.selling_price;
 END LOOP;
 INSERT INTO wholesale_orders(order_number,buyer_pharmacy_id,supplier_id,branch_id,status,total_amount,payment_method,supplier_note,created_by,order_origin)
 VALUES('SO-'||to_char(current_date,'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),_buyer,_supplier,_branch,'quoted',total,'pending',nullif(trim(_note),''),auth.uid(),'supplier') RETURNING id INTO order_id;
 FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
  SELECT * INTO STRICT sp FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=_supplier;
  qty:=(item->>'quantity')::integer;
  INSERT INTO wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(order_id,sp.id,trim(sp.name||' '||coalesce(sp.strength,'')),qty,sp.selling_price,qty*sp.selling_price);
 END LOOP;
 INSERT INTO afyadawa_private.supplier_order_keys VALUES(_supplier,_request,auth.uid(),fingerprint,order_id);
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN order_id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.create_supplier_customer_order(uuid,uuid,uuid,jsonb,text,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions')f WHERE f->>'name' NOT IN ('supplier_order_customers','create_supplier_customer_order'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_order_customers','create_supplier_customer_order'))) WHERE singleton;
