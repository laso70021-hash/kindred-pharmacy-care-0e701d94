CREATE TABLE afyadawa_private.vendor_invoices(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES public.pharmacies,
 branch_id uuid NOT NULL REFERENCES public.branches,vendor_id uuid NOT NULL REFERENCES public.suppliers,
 number text NOT NULL,issued_date date NOT NULL,due_date date NOT NULL,amount numeric(16,2) NOT NULL CHECK(amount>0),
 paid_before numeric(16,2) NOT NULL CHECK(paid_before>=0 AND paid_before<=amount),
 source_kind text NOT NULL CHECK(source_kind IN ('manual','receipt','purchase_order')),source_id uuid,
 note text NOT NULL DEFAULT '',revision integer NOT NULL DEFAULT 1,created_by uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(pharmacy_id,source_kind,source_id)
);
CREATE UNIQUE INDEX vendor_invoice_number_once ON afyadawa_private.vendor_invoices(pharmacy_id,vendor_id,lower(trim(number)));
CREATE TABLE afyadawa_private.vendor_settlements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),invoice_id uuid NOT NULL REFERENCES afyadawa_private.vendor_invoices,
 kind text NOT NULL CHECK(kind IN ('payment','refund','credit')),amount numeric(16,2) NOT NULL CHECK(amount>0),
 method text NOT NULL CHECK(method IN ('cash','bank','mpesa','tigopesa','airtel','card','credit_note')),
 reference text NOT NULL,note text NOT NULL,paid_date date NOT NULL,actor_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reverses uuid UNIQUE REFERENCES afyadawa_private.vendor_settlements(id)
);
CREATE UNIQUE INDEX vendor_settlement_reference_once ON afyadawa_private.vendor_settlements(invoice_id,kind,method,lower(trim(reference))) WHERE method<>'cash';
CREATE TABLE afyadawa_private.vendor_requests(pharmacy_id uuid NOT NULL,actor_id uuid NOT NULL,request_id uuid NOT NULL,payload jsonb NOT NULL,result uuid NOT NULL,PRIMARY KEY(pharmacy_id,actor_id,request_id));
CREATE TABLE afyadawa_private.vendor_invoice_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,invoice_id uuid NOT NULL REFERENCES afyadawa_private.vendor_invoices,actor_id uuid NOT NULL,action text NOT NULL,details jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
DO $$ DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['vendor_invoices','vendor_settlements','vendor_requests','vendor_invoice_events'] LOOP
 EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('ALTER TABLE afyadawa_private.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY native_only ON afyadawa_private.%I FOR ALL USING(current_setting(''afyadawa.rpc_definer'',true)=''on'') WITH CHECK(current_setting(''afyadawa.rpc_definer'',true)=''on'')',t);
 EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC',t);END LOOP;END $$;

CREATE FUNCTION afyadawa_private.vendor_source_credit(_invoice uuid) RETURNS numeric LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT CASE WHEN v.source_kind='receipt' THEN CASE WHEN r.status='reversed' THEN v.amount ELSE coalesce((SELECT sum(t.credit) FROM afyadawa_private.purchasing_returns t JOIN afyadawa_private.purchasing_receipt_items i ON i.id=t.item_id WHERE i.receipt_id=v.source_id AND t.status='approved'),0) END ELSE 0 END
 FROM afyadawa_private.vendor_invoices v LEFT JOIN afyadawa_private.purchasing_receipts r ON r.id=v.source_id AND r.pharmacy_id=v.pharmacy_id WHERE v.id=_invoice
$$;
REVOKE ALL ON FUNCTION afyadawa_private.vendor_source_credit(uuid) FROM PUBLIC;
CREATE FUNCTION afyadawa_private.vendor_balance(_invoice uuid) RETURNS numeric LANGUAGE sql STABLE SET search_path=public,pg_temp AS $$
 SELECT v.amount-v.paid_before-coalesce(afyadawa_private.vendor_source_credit(v.id),0)+CASE WHEN v.source_kind='receipt' THEN coalesce((SELECT sum(f.amount) FROM afyadawa_private.purchasing_refunds f JOIN afyadawa_private.purchasing_returns r ON r.id=f.return_id JOIN afyadawa_private.purchasing_receipt_items i ON i.id=r.item_id WHERE i.receipt_id=v.source_id),0) ELSE 0 END-coalesce((SELECT sum(CASE WHEN e.kind='refund' THEN -e.amount ELSE e.amount END) FROM afyadawa_private.vendor_settlements e WHERE e.invoice_id=v.id AND e.reverses IS NULL AND NOT EXISTS(SELECT 1 FROM afyadawa_private.vendor_settlements r WHERE r.reverses=e.id)),0) FROM afyadawa_private.vendor_invoices v WHERE v.id=_invoice
$$;
REVOKE ALL ON FUNCTION afyadawa_private.vendor_balance(uuid) FROM PUBLIC;

CREATE FUNCTION public.vendor_payables(_pharmacy uuid,_branch uuid,_vendor uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.history_scope(_pharmacy,_branch,'reports.finance');PERFORM require_business_permission(_pharmacy,_branch,'finance.reconcile',false);
 SELECT jsonb_build_object('vendors',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name) FROM suppliers WHERE pharmacy_id=_pharmacy AND is_active IS NOT FALSE),'[]'),
 'invoices',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.due_date,x.id) FROM (SELECT v.*,s.name vendor,afyadawa_private.vendor_source_credit(v.id) source_credit,afyadawa_private.vendor_balance(v.id) balance,
 coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.paid_date,e.created_at,e.id) FROM afyadawa_private.vendor_settlements e WHERE e.invoice_id=v.id),'[]') settlements,
 coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.id) FROM afyadawa_private.vendor_invoice_events e WHERE e.invoice_id=v.id),'[]') history
 FROM afyadawa_private.vendor_invoices v JOIN suppliers s ON s.id=v.vendor_id AND s.pharmacy_id=v.pharmacy_id WHERE v.pharmacy_id=_pharmacy AND (_branch IS NULL OR v.branch_id=_branch) AND can_access_branch(_pharmacy,v.branch_id) AND (_vendor IS NULL OR v.vendor_id=_vendor))x),'[]'),
 'sources',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.issued_date DESC) FROM (
 SELECT 'receipt' source_kind,r.id source_id,r.branch_id,r.supplier_id vendor_id,s.name vendor,r.invoice number,r.received_date issued_date,round((SELECT sum(i.quantity*i.unit_cost) FROM afyadawa_private.purchasing_receipt_items i WHERE i.receipt_id=r.id)*(1+r.tax_rate/100),2) amount
 FROM afyadawa_private.purchasing_receipts r JOIN suppliers s ON s.id=r.supplier_id AND s.pharmacy_id=r.pharmacy_id WHERE r.pharmacy_id=_pharmacy AND r.status='posted' AND (_branch IS NULL OR r.branch_id=_branch) AND can_access_branch(_pharmacy,r.branch_id) AND (_vendor IS NULL OR r.supplier_id=_vendor) AND NOT EXISTS(SELECT 1 FROM afyadawa_private.vendor_invoices v WHERE v.pharmacy_id=_pharmacy AND v.source_kind='receipt' AND v.source_id=r.id)
 UNION ALL SELECT 'purchase_order',o.id,NULL::uuid,o.supplier_id,s.name,o.order_number,coalesce(o.received_date::date,o.order_date::date,o.created_at::date),o.total_amount
 FROM purchase_orders o JOIN suppliers s ON s.id=o.supplier_id AND s.pharmacy_id=o.pharmacy_id WHERE o.pharmacy_id=_pharmacy AND o.status='received' AND has_business_permission(_pharmacy,NULL,'finance.reconcile',false) AND (_vendor IS NULL OR o.supplier_id=_vendor) AND NOT EXISTS(SELECT 1 FROM afyadawa_private.vendor_invoices v WHERE v.pharmacy_id=_pharmacy AND v.source_kind='purchase_order' AND v.source_id=o.id)
 )x),'[]'),'notice','Register existing vendor bills only after verifying prior payments. Platform marketplace payments stay in the original order; this ledger records external vendor obligations and does not charge money.') INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;

CREATE FUNCTION public.vendor_payable_action(_pharmacy uuid,_branch uuid,_action text,_payload jsonb,_request uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');v afyadawa_private.vendor_invoices;old_v jsonb;e afyadawa_private.vendor_settlements;r afyadawa_private.purchasing_receipts;o purchase_orders;cached afyadawa_private.vendor_requests;fingerprint jsonb;result uuid;vendor uuid;source uuid;kind text;num text;amount_value numeric;paid numeric;issued date;due date;balance numeric;credits numeric;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.history_scope(_pharmacy,_branch,'reports.finance');PERFORM require_business_permission(_pharmacy,_branch,'finance.reconcile',true);
 IF _branch IS NULL OR _request IS NULL OR jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR octet_length(_payload::text)>20000 THEN RAISE EXCEPTION 'Choose an authorized branch and valid request';END IF;
 fingerprint:=jsonb_build_object('branch',_branch,'action',_action,'payload',_payload);
 PERFORM pg_advisory_xact_lock(hashtextextended('vendor:'||_pharmacy::text||auth.uid()::text||_request::text,0));
 SELECT * INTO cached FROM afyadawa_private.vendor_requests WHERE pharmacy_id=_pharmacy AND actor_id=auth.uid() AND request_id=_request;
 IF cached.result IS NOT NULL THEN IF cached.payload<>fingerprint THEN RAISE EXCEPTION 'Retry changed the original request';END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN cached.result;END IF;
 IF _action='register' THEN
  kind:=_payload->>'source_kind';source:=nullif(_payload->>'source_id','')::uuid;vendor:=nullif(_payload->>'vendor_id','')::uuid;num:=trim(_payload->>'number');amount_value:=(_payload->>'amount')::numeric;issued:=(_payload->>'issued_date')::date;
  IF kind='receipt' THEN
   SELECT * INTO r FROM afyadawa_private.purchasing_receipts WHERE id=source AND pharmacy_id=_pharmacy AND branch_id=_branch AND status='posted' FOR UPDATE;
   IF r.id IS NULL THEN RAISE EXCEPTION 'Receipt unavailable in this branch' USING ERRCODE='42501';END IF;
   vendor:=r.supplier_id;num:=r.invoice;issued:=r.received_date;SELECT round(sum(i.quantity*i.unit_cost)*(1+r.tax_rate/100),2) INTO amount_value FROM afyadawa_private.purchasing_receipt_items i WHERE i.receipt_id=r.id;
  ELSIF kind='purchase_order' THEN
   PERFORM require_business_permission(_pharmacy,NULL,'finance.reconcile',false);
   SELECT * INTO o FROM purchase_orders WHERE id=source AND pharmacy_id=_pharmacy AND status='received' FOR UPDATE;
   IF o.id IS NULL THEN RAISE EXCEPTION 'Received purchase order unavailable' USING ERRCODE='42501';END IF;
   vendor:=o.supplier_id;num:=o.order_number;issued:=coalesce(o.received_date::date,o.order_date::date,o.created_at::date);amount_value:=o.total_amount;
  ELSIF kind<>'manual' OR source IS NOT NULL THEN RAISE EXCEPTION 'Choose a vendor bill source';END IF;
  due:=(_payload->>'due_date')::date;paid:=(_payload->>'paid_before')::numeric;
  IF NOT EXISTS(SELECT 1 FROM suppliers WHERE id=vendor AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Vendor unavailable in this business' USING ERRCODE='42501';END IF;
  IF kind IS NULL OR num IS NULL OR length(num) NOT BETWEEN 1 AND 100 OR amount_value IS NULL OR amount_value<=0 OR amount_value>=1e12 OR amount_value<>round(amount_value,2) OR paid IS NULL OR paid<0 OR paid>amount_value OR paid<>round(paid,2) OR issued IS NULL OR due IS NULL OR NOT isfinite(issued) OR NOT isfinite(due) OR due<issued OR length(trim(coalesce(_payload->>'note',''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Verify invoice number, amount, dates, prior payments and an evidence note';END IF;
  INSERT INTO afyadawa_private.vendor_invoices(pharmacy_id,branch_id,vendor_id,number,issued_date,due_date,amount,paid_before,source_kind,source_id,note,created_by) VALUES(_pharmacy,_branch,vendor,num,issued,due,amount_value,paid,kind,source,_payload->>'note',auth.uid()) RETURNING * INTO v;result:=v.id;
 ELSIF _action IN ('payment','refund','credit','reverse','edit') THEN
  SELECT * INTO v FROM afyadawa_private.vendor_invoices WHERE id=(_payload->>'invoice_id')::uuid AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'Vendor bill unavailable in this branch' USING ERRCODE='42501';END IF;
  old_v:=to_jsonb(v);balance:=afyadawa_private.vendor_balance(v.id);
  IF _action='edit' THEN
   IF (_payload->>'revision')::integer IS DISTINCT FROM v.revision THEN RAISE EXCEPTION 'Invoice changed. Refresh before editing';END IF;
   due:=(_payload->>'due_date')::date;
   IF due IS NULL OR NOT isfinite(due) OR due<v.issued_date OR length(trim(coalesce(_payload->>'note',''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'A valid due date and evidence note are required';END IF;
   UPDATE afyadawa_private.vendor_invoices SET due_date=due,note=_payload->>'note',revision=revision+1 WHERE id=v.id;result:=v.id;
  ELSIF _action='reverse' THEN
   SELECT * INTO e FROM afyadawa_private.vendor_settlements WHERE id=(_payload->>'settlement_id')::uuid AND invoice_id=v.id AND reverses IS NULL FOR UPDATE;
   IF e.id IS NULL OR EXISTS(SELECT 1 FROM afyadawa_private.vendor_settlements WHERE reverses=e.id) THEN RAISE EXCEPTION 'Settlement cannot be reversed twice';END IF;
   IF length(trim(coalesce(_payload->>'note',''))) NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'A reversal reason is required';END IF;
   INSERT INTO afyadawa_private.vendor_settlements(invoice_id,kind,amount,method,reference,note,paid_date,actor_id,reverses) VALUES(v.id,e.kind,e.amount,e.method,'REV-'||e.id::text,_payload->>'note',current_date,auth.uid(),e.id) RETURNING id INTO result;
  ELSE
   amount_value:=(_payload->>'amount')::numeric;
   IF amount_value IS NULL OR amount_value<=0 OR amount_value>=1e12 OR amount_value<>round(amount_value,2) OR (_action='payment' AND amount_value>balance) OR (_action='refund' AND amount_value> -balance) THEN RAISE EXCEPTION 'Settlement exceeds the outstanding balance or vendor credit';END IF;
   SELECT coalesce(sum(amount),0) INTO credits FROM afyadawa_private.vendor_settlements e WHERE e.invoice_id=v.id AND e.kind='credit' AND e.reverses IS NULL AND NOT EXISTS(SELECT 1 FROM afyadawa_private.vendor_settlements x WHERE x.reverses=e.id);
   IF _action='credit' AND amount_value>v.amount-coalesce(afyadawa_private.vendor_source_credit(v.id),0)-credits THEN RAISE EXCEPTION 'Credit exceeds the invoice amount';END IF;
   IF coalesce(_payload->>'method','') NOT IN ('cash','bank','mpesa','tigopesa','airtel','card','credit_note') OR length(trim(coalesce(_payload->>'reference',''))) NOT BETWEEN 1 AND 200 OR length(coalesce(_payload->>'note',''))>2000 OR NOT isfinite((_payload->>'paid_date')::date) OR (_payload->>'paid_date')::date<v.issued_date OR (_payload->>'paid_date')::date>(clock_timestamp() AT TIME ZONE 'Africa/Dar_es_Salaam')::date THEN RAISE EXCEPTION 'Enter payment date, method and reference';END IF;
   IF _action='credit' AND _payload->>'method'<>'credit_note' THEN RAISE EXCEPTION 'A credit note reference is required';END IF;
   INSERT INTO afyadawa_private.vendor_settlements(invoice_id,kind,amount,method,reference,note,paid_date,actor_id) VALUES(v.id,_action,amount_value,_payload->>'method',trim(_payload->>'reference'),coalesce(_payload->>'note',''),(_payload->>'paid_date')::date,auth.uid()) RETURNING id INTO result;
  END IF;
 ELSE RAISE EXCEPTION 'Unknown vendor action';END IF;
 INSERT INTO afyadawa_private.vendor_invoice_events(invoice_id,actor_id,action,details) VALUES(v.id,auth.uid(),_action,jsonb_build_object('before',old_v,'request',_payload,'result',result));
 INSERT INTO afyadawa_private.vendor_requests VALUES(_pharmacy,auth.uid(),_request,fingerprint,result);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.vendor_payables(uuid,uuid,uuid),public.vendor_payable_action(uuid,uuid,text,jsonb,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid IN ('public.vendor_payables(uuid,uuid,uuid)'::regprocedure,'public.vendor_payable_action(uuid,uuid,text,jsonb,uuid)'::regprocedure))) WHERE singleton;
