-- Bind stock counts to the quantity the user actually reviewed. Reuse canonical
-- correction paths; do not introduce another stock writer.
CREATE TABLE afyadawa_private.business_document_sequences (
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id), doc_type text NOT NULL,
 next_number integer NOT NULL CHECK(next_number>0), PRIMARY KEY(pharmacy_id,doc_type)
);
ALTER TABLE afyadawa_private.business_document_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.business_document_sequences FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.business_document_sequences FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.business_document_sequences FROM PUBLIC;
-- Imported timestamp-style numbers are identifiers, not an integer counter.
-- Keep every existing number and continue only the matching sequential format.
CREATE OR REPLACE FUNCTION afyadawa_private.next_business_document_sequence(_pharmacy uuid,_type text) RETURNS integer
LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
DECLARE prefix text;seed integer;result integer;
BEGIN
 IF current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION 'Trusted document operation required';END IF;
 prefix:=CASE _type WHEN 'invoice' THEN 'INV' WHEN 'proforma' THEN 'PRO' WHEN 'delivery_note' THEN 'DN' WHEN 'label' THEN 'LBL' END;
 IF prefix IS NULL THEN RAISE EXCEPTION 'Unsupported document type';END IF;
 PERFORM pg_advisory_xact_lock(hashtext(_pharmacy::text||prefix));
 SELECT coalesce(max(substring(doc_number from '[0-9]+$')::integer),0)+1 INTO seed FROM business_documents WHERE pharmacy_id=_pharmacy AND doc_type=_type AND doc_number ~ ('^'||prefix||'-?[0-9]{1,9}$');
 INSERT INTO afyadawa_private.business_document_sequences(pharmacy_id,doc_type,next_number) VALUES(_pharmacy,_type,seed+1)
 ON CONFLICT(pharmacy_id,doc_type) DO UPDATE SET next_number=greatest(business_document_sequences.next_number,seed)+1 RETURNING next_number-1 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.next_business_document_sequence(uuid,text) FROM PUBLIC;
DO $$ DECLARE definition text;BEGIN
 definition:=pg_get_functiondef('afyadawa_auth_impl.source_0c4c13750dd19fef755b(uuid,text,jsonb)'::regprocedure);
 definition:=replace(definition,'lpad(n::text, 6, ''0'')','lpad(n::text, greatest(6,length(n::text)), ''0'')');
 EXECUTE definition;
END $$;
CREATE TABLE afyadawa_private.workspace_review_requests (
 pharmacy_id uuid NOT NULL,actor uuid NOT NULL,request_id uuid NOT NULL,kind text NOT NULL,
 payload jsonb NOT NULL,result uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(pharmacy_id,actor,request_id)
);
ALTER TABLE afyadawa_private.workspace_review_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.workspace_review_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY native_only ON afyadawa_private.workspace_review_requests FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.workspace_review_requests FROM PUBLIC;

CREATE FUNCTION public.submit_workspace_stock_count(_pharmacy uuid,_batch uuid,_expected integer,_quantity integer,_reason text,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');b inventory_batches;retry afyadawa_private.workspace_review_requests;payload jsonb;result uuid;
BEGIN
 IF auth.uid() IS NULL OR _request IS NULL OR _expected IS NULL OR _quantity IS NULL OR _quantity<0 OR _expected<0 OR _quantity=_expected OR length(trim(coalesce(_reason,''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'A changed count and reason are required';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO b FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Batch unavailable' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,b.branch_id,'inventory.adjust',true);
 payload:=jsonb_build_object('batch',_batch,'expected',_expected,'quantity',_quantity,'reason',trim(_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO retry FROM afyadawa_private.workspace_review_requests WHERE pharmacy_id=_pharmacy AND actor=auth.uid() AND request_id=_request;
 IF retry.result IS NOT NULL THEN
  IF retry.kind<>'stock_count' OR retry.payload<>payload THEN RAISE EXCEPTION 'Request already used with different details';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN retry.result;
 END IF;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy FOR UPDATE;
 IF b.quantity<>_expected THEN RAISE EXCEPTION 'Stock changed after your count. Refresh and count this batch again';END IF;
 IF EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN
  result:=request_supplier_stock_correction(_batch,_quantity,trim(_reason),_request);
 ELSE
  PERFORM correct_batch_stock(_pharmacy,_batch,_quantity,trim(_reason));result:=gen_random_uuid();
 END IF;
 INSERT INTO afyadawa_private.workspace_review_requests(pharmacy_id,actor,request_id,kind,payload,result) VALUES(_pharmacy,auth.uid(),_request,'stock_count',payload,result);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

-- Draft-only manual document editing. Issued/paid and sale/order-linked records
-- keep their original transaction, amount and number.
CREATE FUNCTION public.edit_workspace_document(_pharmacy uuid,_document uuid,_updated_at timestamptz,_payload jsonb,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');d business_documents;retry afyadawa_private.workspace_review_requests;request_payload jsonb;it jsonb;v_items jsonb:='[]';q numeric;p numeric;v_subtotal numeric:=0;v_discount numeric;rate numeric;v_tax numeric;
BEGIN
 IF auth.uid() IS NULL OR _request IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,NULL,'documents.edit',true);
 IF jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR jsonb_typeof(_payload->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 500 OR jsonb_typeof(_payload->'customer') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Customer and document lines are required';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN ('customer','items','discount','tax_rate','payment_info','delivery_info','notes')) THEN RAISE EXCEPTION 'Unexpected document field';END IF;
 FOR it IN SELECT value FROM jsonb_array_elements(_payload->'items') LOOP
  q:=(it->>'quantity')::numeric;p:=(it->>'unit_price')::numeric;
  IF q IS NULL OR p IS NULL OR q<=0 OR p<0 OR q>=1e9 OR p>=1e12 OR length(trim(coalesce(it->>'name',''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Each document line needs a name, positive quantity and valid price';END IF;
  v_subtotal:=v_subtotal+round(q*p,2);v_items:=v_items||jsonb_build_array((it-'total')||jsonb_build_object('quantity',q,'unit_price',p,'total',round(q*p,2)));
 END LOOP;
 v_discount:=coalesce((_payload->>'discount')::numeric,0);rate:=coalesce((_payload->>'tax_rate')::numeric,0);
 IF v_discount<0 OR v_discount>v_subtotal OR rate<0 OR rate>100 OR v_subtotal>=1e14 THEN RAISE EXCEPTION 'Invalid document totals';END IF;
 v_tax:=round((v_subtotal-v_discount)*rate/100,2);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 request_payload:=jsonb_build_object('document',_document,'updated_at',_updated_at,'payload',_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO retry FROM afyadawa_private.workspace_review_requests WHERE pharmacy_id=_pharmacy AND actor=auth.uid() AND request_id=_request;
 IF retry.result IS NOT NULL THEN
  IF retry.kind<>'document_edit' OR retry.payload<>request_payload THEN RAISE EXCEPTION 'Request already used with different details';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN retry.result;
 END IF;
 SELECT * INTO d FROM business_documents WHERE id=_document AND pharmacy_id=_pharmacy FOR UPDATE;
 IF d.id IS NULL THEN RAISE EXCEPTION 'Document unavailable' USING ERRCODE='42501';END IF;
 IF d.status<>'draft' OR d.source_sale_id IS NOT NULL OR d.source_order_id IS NOT NULL OR d.source_delivery_id IS NOT NULL THEN RAISE EXCEPTION 'Only unlinked draft documents can be edited. Use the original sale, order or correction workflow for posted records';END IF;
 IF d.updated_at IS DISTINCT FROM _updated_at THEN RAISE EXCEPTION 'Document changed. Refresh before editing';END IF;
 UPDATE business_documents SET customer=_payload->'customer',items=v_items,subtotal=v_subtotal,discount=v_discount,tax_rate=rate,tax=v_tax,total=v_subtotal-v_discount+v_tax,payment_info=_payload->>'payment_info',delivery_info=_payload->>'delivery_info',notes=_payload->>'notes',updated_at=clock_timestamp() WHERE id=d.id;
 INSERT INTO business_document_events(document_id,action,actor_id) VALUES(d.id,'Draft edited',auth.uid());
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'draft_document_edited','business_documents',d.id::text,jsonb_build_object('before',to_jsonb(d),'after',_payload));
 INSERT INTO afyadawa_private.workspace_review_requests(pharmacy_id,actor,request_id,kind,payload,result) VALUES(_pharmacy,auth.uid(),_request,'document_edit',request_payload,d.id);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN d.id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.submit_workspace_stock_count(uuid,uuid,integer,integer,text,uuid),public.edit_workspace_document(uuid,uuid,timestamptz,jsonb,uuid) FROM PUBLIC;
CREATE FUNCTION public.create_workspace_document(_pharmacy uuid,_type text,_payload jsonb,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');retry afyadawa_private.workspace_review_requests;payload jsonb;result uuid;number_value text;
BEGIN
 IF auth.uid() IS NULL OR _request IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501';END IF;
 PERFORM require_business_permission(_pharmacy,NULL,'documents.edit',true);
 IF _type NOT IN ('invoice','proforma','delivery_note','label') OR jsonb_typeof(_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid document';END IF;
 payload:=jsonb_build_object('type',_type,'payload',_payload);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO retry FROM afyadawa_private.workspace_review_requests WHERE pharmacy_id=_pharmacy AND actor=auth.uid() AND request_id=_request;
 IF retry.result IS NOT NULL THEN
  IF retry.kind<>'document_create' OR retry.payload<>payload THEN RAISE EXCEPTION 'Request already used with different details';END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN retry.result;
 END IF;
 result:=create_business_document(_pharmacy,_type,_payload);
 IF nullif(_payload->>'source_sale_id','') IS NULL THEN
  UPDATE business_documents SET status=CASE WHEN doc_type='label' THEN status ELSE 'draft' END WHERE id=result;
 END IF;
 IF _type='invoice' THEN
  SELECT ltrim(regexp_replace(doc_number,'\D','','g'),'0') INTO number_value FROM business_documents WHERE id=result;
  UPDATE business_documents SET doc_number='INV'||lpad(number_value,greatest(3,length(number_value)),'0') WHERE id=result;
 END IF;
 INSERT INTO afyadawa_private.workspace_review_requests(pharmacy_id,actor,request_id,kind,payload,result) VALUES(_pharmacy,auth.uid(),_request,'document_create',payload,result);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.create_workspace_document(uuid,text,jsonb,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN ('public.submit_workspace_stock_count(uuid,uuid,integer,integer,text,uuid)'::regprocedure,'public.edit_workspace_document(uuid,uuid,timestamptz,jsonb,uuid)'::regprocedure,'public.create_workspace_document(uuid,text,jsonb,uuid)'::regprocedure))) WHERE singleton;
