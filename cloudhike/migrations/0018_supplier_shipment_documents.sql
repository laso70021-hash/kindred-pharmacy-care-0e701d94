DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
ALTER TABLE business_documents ADD COLUMN IF NOT EXISTS source_order_id uuid REFERENCES wholesale_orders(id),ADD COLUMN IF NOT EXISTS source_delivery_id uuid REFERENCES delivery_jobs(id),ADD COLUMN IF NOT EXISTS shipping jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS shipment_document_package ON business_documents(source_delivery_id,doc_type,((shipping->>'package_index')::integer)) WHERE source_delivery_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS shipment_document_barcode ON business_documents((shipping->>'barcode')) WHERE source_delivery_id IS NOT NULL AND doc_type='label';
CREATE SEQUENCE IF NOT EXISTS afyadawa_private.shipping_barcode_sequence START 700000000000 MAXVALUE 799999999999 NO CYCLE;
REVOKE ALL ON SEQUENCE afyadawa_private.shipping_barcode_sequence FROM PUBLIC;

-- Share the original transactional numbering rule with shipment documents.
CREATE OR REPLACE FUNCTION afyadawa_private.next_business_document_sequence(_pharmacy uuid,_type text) RETURNS integer LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE prefix text; result integer;
BEGIN
 IF current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'Trusted document operation required'; END IF;
 prefix:=CASE _type WHEN 'invoice' THEN 'INV' WHEN 'proforma' THEN 'PRO' WHEN 'delivery_note' THEN 'DN' WHEN 'label' THEN 'LBL' END;
 IF prefix IS NULL THEN RAISE EXCEPTION 'Unsupported document type'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_pharmacy::text||prefix));
 SELECT coalesce(max(nullif(regexp_replace(doc_number,'\D','','g'),'')::integer),0)+1 INTO result FROM business_documents WHERE pharmacy_id=_pharmacy AND doc_type=_type;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.next_business_document_sequence(uuid,text) FROM PUBLIC;
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_0c4c13750dd19fef755b(uuid,text,jsonb)'::regprocedure);
 IF strpos(definition,'next_business_document_sequence')=0 THEN
 definition:=replace(definition,'PERFORM pg_advisory_xact_lock(hashtext(_pharmacy::text || prefix));
  SELECT COALESCE(MAX(NULLIF(regexp_replace(doc_number, ''\D'', '''', ''g''), '''')::int), 0) + 1 INTO n FROM public.business_documents WHERE pharmacy_id = _pharmacy AND doc_type = _type;','n:=afyadawa_private.next_business_document_sequence(_pharmacy,_type);');
 IF strpos(definition,'next_business_document_sequence')=0 THEN RAISE EXCEPTION 'Review original document numbering before migration'; END IF;
 EXECUTE definition;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION afyadawa_private.guard_supplier_document_type() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE p uuid;t text;sale uuid;branch uuid;job uuid;
BEGIN
 IF TG_OP='DELETE' THEN p:=OLD.pharmacy_id;t:=OLD.doc_type;sale:=OLD.source_sale_id;job:=OLD.source_delivery_id; ELSE p:=NEW.pharmacy_id;t:=NEW.doc_type;sale:=NEW.source_sale_id;job:=NEW.source_delivery_id; END IF;
 IF job IS NOT NULL THEN
  IF current_setting('afyadawa.shipping_document',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Shipment documents are immutable. Use the authorized shipment document workflow'; END IF;
  SELECT pickup_branch_id INTO branch FROM delivery_jobs WHERE id=job AND pharmacy_id=p;
  IF branch IS NULL OR t NOT IN ('delivery_note','label') OR NOT afyadawa_private.supplier_document_allowed(p,t,branch,true) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Missing branch-scoped shipping document permission'; END IF;
  IF TG_OP<>'DELETE' AND (NEW.total<>0 OR NEW.subtotal<>0 OR NEW.tax<>0 OR NEW.discount<>0 OR NEW.payment_info IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.items) i WHERE (i->>'unit_price')::numeric<>0)) THEN RAISE EXCEPTION 'Shipping documents cannot contain commercial amounts'; END IF;
 ELSIF EXISTS(SELECT 1 FROM pharmacies WHERE id=p AND business_type='supplier') THEN
  SELECT branch_id INTO branch FROM sales WHERE id=sale AND pharmacy_id=p;
  IF NOT afyadawa_private.supplier_document_allowed(p,t,branch,true) AND NOT(sale IS NOT NULL AND has_business_permission(p,branch,'sales.receipts',true) AND EXISTS(SELECT 1 FROM sales WHERE id=sale AND cashier_id=auth.uid())) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Missing supplier document permission: documents.'||t; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.create_shipment_documents(_job uuid,_packages integer DEFAULT 1,_instructions text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); prior_ship text:=coalesce(current_setting('afyadawa.shipping_document',true),'off');j delivery_jobs;o wholesale_orders;items jsonb;customer jsonb;snapshot jsonb;ids jsonb:='[]';doc uuid;idx integer;typ text;n integer;digits text;checksum integer;code text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to create shipment documents'; END IF;
 IF _packages NOT BETWEEN 1 AND 100 OR length(coalesce(_instructions,''))>1000 THEN RAISE EXCEPTION 'Choose 1 to 100 packages and a handling instruction below 1000 characters'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM 1 FROM wholesale_orders WHERE id=(SELECT wholesale_order_id FROM delivery_jobs WHERE id=_job) FOR UPDATE;
 SELECT * INTO j FROM delivery_jobs WHERE id=_job FOR UPDATE;
 IF j.id IS NULL OR j.wholesale_order_id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Supplier shipment unavailable'; END IF;
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'dispatch.manage',true);
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.label',true);
 PERFORM require_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.delivery_note',true);
 IF EXISTS(SELECT 1 FROM business_documents WHERE source_delivery_id=j.id) THEN
  IF EXISTS(SELECT 1 FROM business_documents WHERE source_delivery_id=j.id AND ((shipping->>'package_count')::integer<>_packages OR coalesce(shipping->>'handling','')<>coalesce(_instructions,''))) THEN RAISE EXCEPTION 'This shipment already has fixed package documents. Open its existing labels'; END IF;
  SELECT coalesce(jsonb_agg(id ORDER BY doc_type,(shipping->>'package_index')::integer),'[]') INTO ids FROM business_documents WHERE source_delivery_id=j.id;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN ids;
 END IF;
 IF j.status IN ('failed','returned','cancelled') THEN RAISE EXCEPTION 'Closed or failed shipments cannot generate package labels'; END IF;
 SELECT * INTO o FROM wholesale_orders WHERE id=j.wholesale_order_id;
 IF NOT EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=j.pickup_branch_id) OR EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=j.pickup_branch_id AND (a.warehouse_status NOT IN ('packed','legacy') OR a.quality_status NOT IN ('approved','legacy') OR b.quality_status<>'released')) THEN RAISE EXCEPTION 'Packing and quality approval are required for shipping documents'; END IF;
 SELECT jsonb_agg(jsonb_build_object('name',i.product_name,'description','Batch '||a.batch_number,'quantity',a.quantity,'unit_price',0,'total',0,'batch',a.batch_number,'expiry',a.expiry_date) ORDER BY a.id) INTO items FROM wholesale_order_allocations a JOIN wholesale_order_items i ON i.id=a.item_id JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND b.branch_id=j.pickup_branch_id;
 customer:=jsonb_build_object('name',(SELECT name FROM pharmacies WHERE id=o.buyer_pharmacy_id),'address',j.dropoff_address,'phone',j.recipient_phone);
 SELECT jsonb_build_object('name',name,'phone',phone,'email',email,'address',address,'city',city,'tax_number',tax_number,'logo_path',settings->>'logo_path') INTO snapshot FROM pharmacies WHERE id=j.pharmacy_id;
 PERFORM set_config('afyadawa.shipping_document','on',true);
 FOR idx IN 0.._packages LOOP
  typ:=CASE WHEN idx=0 THEN 'delivery_note' ELSE 'label' END;n:=afyadawa_private.next_business_document_sequence(j.pharmacy_id,typ);code:=NULL;
  IF idx>0 THEN
   digits:=nextval('afyadawa_private.shipping_barcode_sequence')::text;
   SELECT (10-sum(substring(digits FROM g FOR 1)::integer*CASE WHEN g%2=0 THEN 3 ELSE 1 END)::integer%10)%10 INTO checksum FROM generate_series(1,12)g;
   code:=digits||checksum::text;
  END IF;
  INSERT INTO business_documents(pharmacy_id,doc_type,doc_number,status,customer,items,source_order_id,source_delivery_id,shipping,delivery_info,notes,created_by)
  VALUES(j.pharmacy_id,typ,CASE WHEN idx=0 THEN 'DN-' ELSE 'LBL-' END||lpad(n::text,6,'0'),'issued',customer,items,o.id,j.id,
   jsonb_build_object('package_index',idx,'package_count',_packages,'barcode',code,'tracking_number',j.tracking_number,'order_number',o.order_number,'pickup_branch_id',j.pickup_branch_id,'handling',coalesce(_instructions,''),'supplier',snapshot,'dispatch_date',j.created_at),j.tracking_number,'Order '||o.order_number,auth.uid()) RETURNING id INTO doc;
  INSERT INTO business_document_events(document_id,actor_id,action,note) VALUES(doc,auth.uid(),'created','Linked to shipment '||j.tracking_number);
  ids:=ids||jsonb_build_array(doc);
 END LOOP;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(j.pharmacy_id,auth.uid(),'shipment_documents_created','delivery_job',j.id::text,jsonb_build_object('order_id',o.id,'package_count',_packages,'document_ids',ids));
 PERFORM set_config('afyadawa.shipping_document',prior_ship,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN ids;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.shipping_document',prior_ship,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.shipment_documents(_job uuid,_export boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');j delivery_jobs;result jsonb;supplier_ok boolean;buyer_ok boolean;driver_ok boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to view shipment documents'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO j FROM delivery_jobs WHERE id=_job;
 IF j.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Shipment unavailable'; END IF;
 supplier_ok:=has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.view',false) AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.delivery_note',false) AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.label',false);
 buyer_ok:=EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.id=j.wholesale_order_id AND o.buyer_pharmacy_id=j.buyer_pharmacy_id AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view',false) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'documents.view',false));
 driver_ok:=j.rider_id=auth.uid() AND is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND can_see_delivery(j.id);
 IF NOT(supplier_ok OR buyer_ok OR coalesce(driver_ok,false)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Assigned shipping document permissions are required'; END IF;
 IF _export THEN
  IF NOT((supplier_ok AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'documents.export',false)) OR (driver_ok AND has_business_permission(j.pharmacy_id,j.pickup_branch_id,'deliveries.manage',false)) OR (buyer_ok AND EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.id=j.wholesale_order_id AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'documents.export',false)))) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Missing documents.export permission'; END IF;
  INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(CASE WHEN supplier_ok THEN j.pharmacy_id ELSE j.buyer_pharmacy_id END,auth.uid(),'shipment_documents_exported','delivery_job',j.id::text,'{}');
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.doc_type,(d.shipping->>'package_index')::integer),'[]') INTO result FROM business_documents d WHERE d.source_delivery_id=j.id AND d.source_order_id=j.wholesale_order_id AND d.doc_type IN ('delivery_note','label') AND d.total=0 AND d.subtotal=0 AND d.payment_info IS NULL;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.lookup_shipment_package(_barcode text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');job uuid;
BEGIN
 IF auth.uid() IS NULL OR _barcode !~ '^7[0-9]{12}$' THEN RAISE EXCEPTION 'Sign in and scan a valid package barcode'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT source_delivery_id INTO job FROM business_documents WHERE shipping->>'barcode'=_barcode AND doc_type='label' AND source_delivery_id IS NOT NULL;
 IF job IS NULL OR NOT can_see_delivery(job) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Package unavailable in your assigned shipment scope'; END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN job;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE OR REPLACE FUNCTION public.dispatch_supplier_shipment(_order uuid,_pickup_branch uuid,_rider uuid,_note text DEFAULT '',_packages integer DEFAULT 1,_instructions text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE job uuid;
BEGIN
 job:=dispatch_supplier_order(_order,_pickup_branch,_rider,_note);
 PERFORM create_shipment_documents(job,_packages,_instructions);
 RETURN job;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_supplier_shipment(uuid,uuid,uuid,text,integer,text),public.create_shipment_documents(uuid,integer,text),public.shipment_documents(uuid,boolean),public.lookup_shipment_package(text) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('dispatch_supplier_order','dispatch_supplier_shipment','create_shipment_documents','shipment_documents','lookup_shipment_package'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('dispatch_supplier_shipment','create_shipment_documents','shipment_documents','lookup_shipment_package'))) WHERE singleton;
