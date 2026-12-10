-- One shared wholesale order and one existing business invoice per supplier sale.
-- POS sale_payments remains the till ledger; the invoice ledger below covers wholesale receivables.
ALTER TABLE public.wholesale_orders ALTER COLUMN buyer_pharmacy_id DROP NOT NULL;
ALTER TABLE public.wholesale_orders ADD COLUMN supplier_customer_id uuid REFERENCES public.customers(id);
ALTER TABLE public.wholesale_orders ADD CONSTRAINT wholesale_real_customer CHECK(buyer_pharmacy_id IS NOT NULL OR supplier_customer_id IS NOT NULL);
ALTER TABLE public.wholesale_order_allocations ADD COLUMN stock_deducted boolean NOT NULL DEFAULT true;
CREATE TABLE afyadawa_private.supplier_manual_sales(
 order_id uuid PRIMARY KEY REFERENCES public.wholesale_orders(id),
 invoice_id uuid NOT NULL UNIQUE REFERENCES public.business_documents(id),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),branch_id uuid NOT NULL REFERENCES public.branches(id),
 customer_id uuid NOT NULL REFERENCES public.customers(id),kind text NOT NULL CHECK(kind IN ('cash','credit')),
 category text NOT NULL CHECK(category IN ('retail','wholesale')),due_date date NOT NULL,
 counter boolean NOT NULL DEFAULT false,accepted_at timestamptz,created_by uuid NOT NULL REFERENCES auth.users(id),
 request_id uuid NOT NULL,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(pharmacy_id,request_id)
);
CREATE TABLE afyadawa_private.supplier_invoice_payments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES afyadawa_private.supplier_manual_sales(order_id),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),amount numeric(14,2) NOT NULL CHECK(amount>0),
 method text NOT NULL CHECK(method IN ('cash','mpesa','tigopesa','airtel','card','bank')),reference text NOT NULL,
 paid_at timestamptz NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),actor_id uuid NOT NULL REFERENCES auth.users(id),
 request_id uuid NOT NULL,payload jsonb NOT NULL,UNIQUE(pharmacy_id,request_id)
);
ALTER TABLE afyadawa_private.supplier_manual_sales ADD COLUMN shift_id uuid REFERENCES public.employee_shifts(id);
ALTER TABLE afyadawa_private.supplier_invoice_payments ADD COLUMN shift_id uuid REFERENCES public.employee_shifts(id);
CREATE UNIQUE INDEX supplier_payment_reference ON afyadawa_private.supplier_invoice_payments(pharmacy_id,method,lower(reference)) WHERE method<>'cash';
ALTER TABLE afyadawa_private.supplier_manual_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.supplier_invoice_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.supplier_manual_sales,afyadawa_private.supplier_invoice_payments FROM PUBLIC;

CREATE FUNCTION afyadawa_private.supplier_sale_shift(_pharmacy uuid,_branch uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts;policy jsonb;zone text;
BEGIN
 policy:=afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch);
 SELECT * INTO s FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND branch_id=_branch AND ended_at IS NULL FOR UPDATE;
 IF s.id IS NULL AND coalesce((policy->>'require_active')::boolean,true) THEN RAISE EXCEPTION 'Start your assigned shift before selling or recording payments'; END IF;
 IF s.id IS NOT NULL THEN
  IF s.status='on_break' THEN RAISE EXCEPTION 'Resume your shift before selling'; END IF;
  zone:=coalesce((SELECT settings->'operations'->'branch_timezones'->>_branch::text FROM pharmacies WHERE id=_pharmacy),(SELECT settings->'shifts'->>'timezone' FROM pharmacies WHERE id=_pharmacy),'Africa/Dar_es_Salaam');
  IF NOT coalesce((policy->>'allow_overnight')::boolean,true) AND (s.started_at AT TIME ZONE zone)::date<>(clock_timestamp() AT TIME ZONE zone)::date THEN RAISE EXCEPTION 'End the previous-day shift before selling'; END IF;
  IF clock_timestamp()>s.started_at+make_interval(hours=>coalesce((policy->>'maximum_hours')::int,24),mins=>s.extended_minutes) THEN RAISE EXCEPTION 'Maximum shift duration reached; end the shift or request an approved extension'; END IF;
 END IF;
 RETURN s.id;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.supplier_sale_shift(uuid,uuid) FROM PUBLIC;

CREATE FUNCTION afyadawa_private.manual_reserved(_product uuid,_branch uuid,_batch uuid DEFAULT NULL) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(sum(a.quantity),0)::integer FROM wholesale_order_allocations a
 JOIN wholesale_order_items i ON i.id=a.item_id JOIN wholesale_orders o ON o.id=a.order_id
 JOIN inventory_batches b ON b.id=a.source_batch_id
 WHERE NOT a.stock_deducted AND o.status NOT IN ('cancelled','rejected') AND i.supplier_product_id=_product AND b.branch_id=_branch AND (_batch IS NULL OR b.id=_batch)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.manual_reserved(uuid,uuid,uuid) FROM PUBLIC;
-- Keep every old reservation source, adding only undeducted manual allocations.
CREATE OR REPLACE FUNCTION public.transfer_available_qty(_product uuid,_branch uuid,_exclude uuid DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result integer;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 result:=greatest(0,afyadawa_auth_impl.source_813081648bb8f1c38f95(_product,_branch,_exclude)-afyadawa_private.manual_reserved(_product,_branch,NULL));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.continuity_batch_available(_batch uuid,_physical integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result integer;b inventory_batches;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO b FROM inventory_batches WHERE id=_batch;
 result:=greatest(0,afyadawa_auth_impl.source_390a9ff609cea3f0063b(_batch,_physical)-afyadawa_private.manual_reserved(b.product_id,b.branch_id,b.id));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.orderable_stock(_product uuid,_exclude_order uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE physical bigint;promised bigint;supplier uuid;
BEGIN
 SELECT pharmacy_id INTO supplier FROM products WHERE id=_product AND is_active AND merged_into IS NULL;
 IF supplier IS NULL THEN RETURN 0; END IF;
 SELECT coalesce(sum(transfer_available_qty(_product,id,NULL)),0) INTO physical FROM branches WHERE pharmacy_id=supplier AND is_active;
 SELECT coalesce(sum(i.quantity),0) INTO promised FROM wholesale_order_items i JOIN wholesale_orders o ON o.id=i.order_id
 WHERE i.supplier_product_id=_product AND o.supplier_id=supplier AND o.status IN ('quote_requested','quoted','payment_submitted') AND o.id IS DISTINCT FROM _exclude_order
 AND NOT EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales m WHERE m.order_id=o.id);
 RETURN greatest(0,physical-promised)::integer;
END $$;

CREATE FUNCTION afyadawa_private.manual_balance(_customer uuid,_include_pending boolean DEFAULT false) RETURNS numeric
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(sum(greatest(0,d.total-coalesce((SELECT sum(p.amount) FROM afyadawa_private.supplier_invoice_payments p WHERE p.order_id=m.order_id),0))),0)
 FROM afyadawa_private.supplier_manual_sales m JOIN wholesale_orders o ON o.id=m.order_id JOIN business_documents d ON d.id=m.invoice_id
 WHERE m.customer_id=_customer AND o.status NOT IN ('cancelled','rejected') AND (_include_pending OR m.accepted_at IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.manual_balance(uuid,boolean) FROM PUBLIC;

CREATE FUNCTION public.supplier_customer_snapshot(_pharmacy uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,NULL,false);PERFORM require_business_permission(_pharmacy,NULL,'crm.view',false);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('outstanding',afyadawa_private.manual_balance(c.id,false),'committed',afyadawa_private.manual_balance(c.id,true),'overdue',coalesce((SELECT sum(greatest(0,d.total-coalesce((SELECT sum(p.amount) FROM afyadawa_private.supplier_invoice_payments p WHERE p.order_id=m.order_id),0))) FROM afyadawa_private.supplier_manual_sales m JOIN wholesale_orders o ON o.id=m.order_id JOIN business_documents d ON d.id=m.invoice_id WHERE m.customer_id=c.id AND m.accepted_at IS NOT NULL AND m.due_date<current_date AND o.status NOT IN ('cancelled','rejected')),0)) ORDER BY c.full_name),'[]') INTO result FROM customers c WHERE c.pharmacy_id=_pharmacy;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.record_supplier_invoice_payment(_order uuid,_amount numeric,_method text,_reference text,_paid_at timestamptz,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');m afyadawa_private.supplier_manual_sales;o wholesale_orders;d business_documents;p afyadawa_private.supplier_invoice_payments;payload jsonb;balance numeric;result uuid;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE order_id=_order;SELECT * INTO o FROM wholesale_orders WHERE id=m.order_id FOR UPDATE;
 IF o.id IS NULL THEN RAISE EXCEPTION 'Invoice unavailable' USING ERRCODE='42501'; END IF;
 PERFORM afyadawa_private.require_supplier_sales(m.pharmacy_id,m.branch_id,true);PERFORM require_business_permission(m.pharmacy_id,m.branch_id,'sales.payments',true);PERFORM require_business_permission(m.pharmacy_id,m.branch_id,'finance.reconcile',true);
 payload:=jsonb_build_object('order',_order,'amount',_amount,'method',_method,'reference',trim(coalesce(_reference,'')),'paid_at',_paid_at,'actor',auth.uid());
 SELECT * INTO p FROM afyadawa_private.supplier_invoice_payments WHERE pharmacy_id=m.pharmacy_id AND request_id=_request;
 IF FOUND THEN IF p.payload<>payload THEN RAISE EXCEPTION 'Payment retry differs from the original transaction'; END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN p.id; END IF;
 IF o.status IN ('cancelled','rejected') OR m.accepted_at IS NULL THEN RAISE EXCEPTION 'The customer must accept this order before recording further payments'; END IF;
 IF _request IS NULL OR _amount IS NULL OR _amount<=0 OR _amount<>round(_amount,2) OR _method NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') OR _paid_at IS NULL OR _paid_at>now()+interval '5 minutes' OR _paid_at<m.created_at OR length(coalesce(_reference,''))>200 OR (_method<>'cash' AND length(trim(coalesce(_reference,'')))=0) THEN RAISE EXCEPTION 'Enter a valid amount, payment method, transaction date and reference'; END IF;
 SELECT * INTO STRICT d FROM business_documents WHERE id=m.invoice_id;
 balance:=d.total-coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=o.id),0);
 IF _amount>balance THEN RAISE EXCEPTION 'Payment exceeds the outstanding invoice balance (%)',balance; END IF;
 INSERT INTO afyadawa_private.supplier_invoice_payments(order_id,pharmacy_id,amount,method,reference,paid_at,actor_id,request_id,payload) VALUES(o.id,m.pharmacy_id,_amount,_method,trim(coalesce(_reference,'')),_paid_at,auth.uid(),_request,payload) RETURNING id INTO result;
 UPDATE afyadawa_private.supplier_invoice_payments SET shift_id=afyadawa_private.supplier_sale_shift(m.pharmacy_id,m.branch_id) WHERE id=result;
 IF _amount=balance THEN UPDATE business_documents SET status='paid' WHERE id=m.invoice_id; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(m.pharmacy_id,auth.uid(),'record_invoice_payment','wholesale_order',o.id::text,jsonb_build_object('payment_id',result,'amount',_amount,'balance',balance-_amount));
 -- A revision update uses the platform's existing order events and notification trigger.
 UPDATE wholesale_orders SET supplier_note=coalesce(supplier_note,'') WHERE id=o.id;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.create_supplier_sale(_pharmacy uuid,_branch uuid,_payload jsonb,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');c customers;p products;b inventory_batches;item jsonb;qty integer;needed integer;take_qty integer;price numeric;gross numeric;line_tax numeric;line_net numeric;subtotal numeric:=0;tax numeric:=0;total numeric;discount numeric;paid numeric;category text;kind text;method text;counter boolean;lines jsonb:='[]';oid uuid:=gen_random_uuid();iid uuid;doc uuid:=gen_random_uuid();existing afyadawa_private.supplier_manual_sales;terms integer;rx boolean;invoice_no text;sale_shift uuid;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,true);PERFORM require_business_permission(_pharmacy,_branch,'sales.payments',true);PERFORM require_business_permission(_pharmacy,_branch,'procurement.manage',true);PERFORM require_business_permission(_pharmacy,_branch,'documents.invoice',true);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF _request IS NULL OR _payload-ARRAY['customer_id','kind','category','items','discount','paid','tendered','method','reference','grace_days','counter','rx_checked','note','draft_id','draft_revision']<>'{}'::jsonb OR jsonb_typeof(_payload->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Choose a customer and between 1 and 100 products'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-order-capacity:'||_pharmacy::text,481));
 SELECT * INTO existing FROM afyadawa_private.supplier_manual_sales WHERE pharmacy_id=_pharmacy AND request_id=_request;
 IF FOUND THEN IF existing.payload<>_payload OR existing.created_by<>auth.uid() OR existing.branch_id<>_branch THEN RAISE EXCEPTION 'Sale retry differs from the original transaction'; END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN existing.order_id; END IF;
 sale_shift:=afyadawa_private.supplier_sale_shift(_pharmacy,_branch);
 IF _payload->>'draft_id' IS NOT NULL THEN
  PERFORM 1 FROM afyadawa_private.supplier_sale_drafts WHERE id=(_payload->>'draft_id')::uuid AND pharmacy_id=_pharmacy AND branch_id=_branch AND actor_id=auth.uid() AND revision=(_payload->>'draft_revision')::int FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This held sale was already submitted or changed; reload held sales'; END IF;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active warehouse'; END IF;
 SELECT * INTO c FROM customers WHERE id=(_payload->>'customer_id')::uuid AND pharmacy_id=_pharmacy AND is_active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active customer from this supplier'; END IF;
 category:=_payload->>'category';kind:=_payload->>'kind';method:=_payload->>'method';counter:=coalesce((_payload->>'counter')::boolean,false);rx:=coalesce((_payload->>'rx_checked')::boolean,false);discount:=coalesce((_payload->>'discount')::numeric,0);paid:=coalesce((_payload->>'paid')::numeric,0);terms:=coalesce((_payload->>'grace_days')::int,c.grace_days);
 IF category NOT IN ('retail','wholesale') OR kind NOT IN ('cash','credit') OR method NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') OR discount<0 OR discount<>round(discount,2) OR paid<0 OR paid<>round(paid,2) OR terms NOT BETWEEN 0 AND 365 OR length(coalesce(_payload->>'note',''))>2000 OR length(coalesce(_payload->>'reference',''))>200 THEN RAISE EXCEPTION 'Invalid price category, payment or credit terms'; END IF;
 IF discount>0 THEN PERFORM require_business_permission(_pharmacy,_branch,'sales.discount',true); END IF;
 IF kind='credit' THEN PERFORM require_business_permission(_pharmacy,_branch,'finance.reconcile',true); END IF;
 IF counter AND c.connected_pharmacy_id IS NOT NULL THEN RAISE EXCEPTION 'Connected pharmacies must approve and receive their order through the shared order workflow'; END IF;
 IF NOT counter AND length(trim(coalesce(c.address,'')))=0 THEN RAISE EXCEPTION 'Add a delivery address to this customer before creating a shipment'; END IF;
 IF (SELECT count(DISTINCT v->>'product_id') FROM jsonb_array_elements(_payload->'items')v)<>jsonb_array_length(_payload->'items') THEN RAISE EXCEPTION 'Each product must appear once; combine its quantity'; END IF;
 -- Lock all product identities in a stable order before FEFO batch allocation.
 PERFORM 1 FROM products WHERE id IN (SELECT (v->>'product_id')::uuid FROM jsonb_array_elements(_payload->'items')v) ORDER BY id FOR UPDATE;
 FOR item IN SELECT v FROM jsonb_array_elements(_payload->'items')v ORDER BY v->>'product_id' LOOP
  IF item-ARRAY['product_id','quantity','unit_price']<>'{}'::jsonb OR jsonb_typeof(item->'quantity')<>'number' OR (item->>'quantity')::numeric<>trunc((item->>'quantity')::numeric) THEN RAISE EXCEPTION 'Enter a whole product quantity'; END IF;
  qty:=(item->>'quantity')::int;
  SELECT * INTO p FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=_pharmacy AND is_active AND merged_into IS NULL;
  IF NOT FOUND OR qty<1 THEN RAISE EXCEPTION 'Choose an active product and positive quantity'; END IF;
  IF qty>least(transfer_available_qty(p.id,_branch,NULL),afyadawa_private.orderable_stock(p.id,NULL)) THEN RAISE EXCEPTION '%: quantity exceeds available unreserved, unexpired stock',p.name; END IF;
  IF p.is_prescription_required AND NOT rx THEN RAISE EXCEPTION 'Verify the prescription requirements before selling %',p.name; END IF;
  price:=CASE WHEN category='wholesale' THEN coalesce(p.wholesale_price,p.selling_price) ELSE p.selling_price END;
  IF item ? 'unit_price' AND (item->>'unit_price')::numeric IS DISTINCT FROM price THEN
   PERFORM require_business_permission(_pharmacy,_branch,'products.edit',true);
   IF (item->>'unit_price')::numeric<price THEN PERFORM require_business_permission(_pharmacy,_branch,'sales.discount',true); END IF;
   price:=(item->>'unit_price')::numeric;
   IF price IS NULL OR price<>round(price,2) OR price>999999999999.99 THEN RAISE EXCEPTION 'Enter a valid unit price with at most two decimal places'; END IF;
  END IF;
  IF price<=0 THEN RAISE EXCEPTION 'Configure a positive selling price for %',p.name; END IF;
  gross:=round(price*qty,2);line_tax:=CASE WHEN p.sales_tax_inclusive THEN round(gross-gross/(1+p.sales_tax_rate/100),2) ELSE round(gross*p.sales_tax_rate/100,2) END;line_net:=CASE WHEN p.sales_tax_inclusive THEN gross-line_tax ELSE gross END;
  subtotal:=subtotal+line_net;tax:=tax+line_tax;
  lines:=lines||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',qty,'unit_price',price,'net',line_net,'tax',line_tax,'tax_rate',p.sales_tax_rate,'tax_inclusive',p.sales_tax_inclusive,'total',line_net+line_tax));
 END LOOP;
 IF discount>subtotal THEN RAISE EXCEPTION 'Discount exceeds the invoice subtotal'; END IF;
 -- Discount is proportional across lines; tax follows the discounted taxable base.
 tax:=CASE WHEN subtotal>0 THEN round(tax*(subtotal-discount)/subtotal,2) ELSE 0 END;total:=subtotal-discount+tax;
 IF total<=0 OR paid>total THEN RAISE EXCEPTION 'Invoice must have a positive total and payment cannot exceed it'; END IF;
 IF kind='cash' AND paid<>total THEN RAISE EXCEPTION 'Cash sales must be paid in full'; END IF;
 IF method<>'cash' AND paid>0 AND length(trim(coalesce(_payload->>'reference','')))=0 THEN RAISE EXCEPTION 'Enter the payment transaction reference'; END IF;
 IF method='cash' AND coalesce((_payload->>'tendered')::numeric,paid)<paid THEN RAISE EXCEPTION 'Cash received is less than the payment'; END IF;
 IF kind='credit' AND total-paid>c.credit_limit-afyadawa_private.manual_balance(c.id,true) THEN RAISE EXCEPTION 'This sale exceeds the customer available credit limit'; END IF;
 invoice_no:='SI-'||to_char(current_date,'YYMMDD')||'-'||upper(substr(replace(oid::text,'-',''),1,10));
 INSERT INTO wholesale_orders(id,order_number,buyer_pharmacy_id,supplier_id,branch_id,status,total_amount,payment_method,payment_reference,created_by,contact_name,contact_phone,delivery_address,delivery_note,order_origin,supplier_customer_id)
 VALUES(oid,'SO-'||substr(invoice_no,4),c.connected_pharmacy_id,_pharmacy,c.receiving_branch_id,'quoted',total,method,coalesce(_payload->>'reference',''),auth.uid(),c.full_name,c.phone,c.address,coalesce(_payload->>'note',''),'supplier',c.id);
 IF c.connected_pharmacy_id IS NULL THEN UPDATE wholesale_orders SET reviewed_at=now(),reviewed_by=auth.uid() WHERE id=oid; END IF;
 INSERT INTO business_documents(id,pharmacy_id,doc_type,doc_number,status,customer,items,subtotal,discount,tax_rate,tax,total,payment_info,source_order_id,created_by,notes)
 VALUES(doc,_pharmacy,'invoice',invoice_no,'issued',jsonb_build_object('name',c.full_name,'phone',c.phone,'email',c.email,'address',c.address,'tin',c.tin),lines,subtotal,discount,0,tax,total,CASE WHEN kind='credit' THEN 'Credit · due '||(current_date+terms)::text ELSE method END,oid,auth.uid(),CASE WHEN c.connected_pharmacy_id IS NOT NULL THEN 'Supplier proposal: pharmacy acceptance required. ' ELSE '' END||coalesce(_payload->>'note',''));
 INSERT INTO afyadawa_private.supplier_manual_sales(order_id,invoice_id,pharmacy_id,branch_id,customer_id,kind,category,due_date,counter,accepted_at,created_by,request_id,payload)
 VALUES(oid,doc,_pharmacy,_branch,c.id,kind,category,current_date+CASE WHEN kind='credit' THEN terms ELSE 0 END,counter,CASE WHEN c.connected_pharmacy_id IS NULL THEN now() ELSE NULL END,auth.uid(),_request,_payload);
 UPDATE afyadawa_private.supplier_manual_sales SET shift_id=sale_shift WHERE order_id=oid;
 FOR item IN SELECT v FROM jsonb_array_elements(lines)v LOOP
  qty:=(item->>'quantity')::int;
  INSERT INTO wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price) VALUES(oid,(item->>'product_id')::uuid,item->>'name',qty,(item->>'unit_price')::numeric,(item->>'total')::numeric) RETURNING id INTO iid;
  needed:=qty;
  FOR b IN SELECT * FROM inventory_batches WHERE product_id=(item->>'product_id')::uuid AND branch_id=_branch AND expiry_date>=current_date AND quality_status='released' AND quantity>0 ORDER BY expiry_date,created_at,id FOR UPDATE LOOP
   take_qty:=least(needed,afyadawa_private.continuity_batch_available(b.id,b.quantity));IF take_qty<=0 THEN CONTINUE; END IF;
   INSERT INTO wholesale_order_allocations(order_id,item_id,source_batch_id,batch_number,expiry_date,quantity,stock_deducted) VALUES(oid,iid,b.id,b.batch_number,b.expiry_date,take_qty,false);
   needed:=needed-take_qty;EXIT WHEN needed=0;
  END LOOP;
  IF needed<>0 THEN RAISE EXCEPTION 'Stock changed while saving; refresh available products'; END IF;
 END LOOP;
 IF paid>0 THEN
  INSERT INTO afyadawa_private.supplier_invoice_payments(order_id,pharmacy_id,amount,method,reference,paid_at,actor_id,request_id,payload) VALUES(oid,_pharmacy,paid,method,trim(coalesce(_payload->>'reference','')),now(),auth.uid(),_request,jsonb_build_object('initial_sale',oid));
  UPDATE afyadawa_private.supplier_invoice_payments SET shift_id=sale_shift WHERE order_id=oid;
 END IF;
 IF paid=total THEN UPDATE business_documents SET status='paid' WHERE id=doc; END IF;
 IF c.connected_pharmacy_id IS NULL THEN
  PERFORM set_config('afyadawa.manual_accept',oid::text,true);
  UPDATE wholesale_orders SET status='confirmed' WHERE id=oid;
  PERFORM set_config('afyadawa.manual_accept','',true);
 END IF;
 IF _payload->>'draft_id' IS NOT NULL THEN DELETE FROM afyadawa_private.supplier_sale_drafts WHERE id=(_payload->>'draft_id')::uuid; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'create_supplier_sale','wholesale_order',oid::text,jsonb_build_object('invoice_id',doc,'customer_id',c.id,'kind',kind,'paid',paid,'total',total,'awaiting_buyer',c.connected_pharmacy_id IS NOT NULL));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN oid;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.respond_supplier_sale(_order uuid,_accept boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');o wholesale_orders;m afyadawa_private.supplier_manual_sales;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO o FROM wholesale_orders WHERE id=_order FOR UPDATE;SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE order_id=o.id;
 IF m.order_id IS NULL OR o.buyer_pharmacy_id IS NULL THEN RAISE EXCEPTION 'Supplier proposal unavailable' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.manage',true);PERFORM require_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying',false);
 IF (_accept AND o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed')) OR (NOT _accept AND o.status='rejected') THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF o.status<>'quoted' THEN RAISE EXCEPTION 'This proposal was already reviewed'; END IF;
 IF _accept THEN
  PERFORM 1 FROM inventory_batches WHERE id IN (SELECT source_batch_id FROM wholesale_order_allocations WHERE order_id=o.id) ORDER BY id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.order_id=o.id AND (b.quality_status<>'released' OR b.expiry_date<current_date OR b.quantity<a.quantity)) THEN RAISE EXCEPTION 'Reserved stock needs supplier review before this proposal can be accepted'; END IF;
  UPDATE afyadawa_private.supplier_manual_sales SET accepted_at=now() WHERE order_id=o.id;
 END IF;
 PERFORM set_config('afyadawa.manual_accept',o.id::text,true);
 UPDATE wholesale_orders SET status=CASE WHEN _accept THEN 'confirmed' ELSE 'rejected' END,reviewed_at=now(),reviewed_by=m.created_by WHERE id=o.id;
 PERFORM set_config('afyadawa.manual_accept','',true);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(o.buyer_pharmacy_id,auth.uid(),CASE WHEN _accept THEN 'accept_supplier_sale' ELSE 'decline_supplier_sale' END,'wholesale_order',o.id::text,jsonb_build_object('invoice_id',m.invoice_id,'total',o.total_amount));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION afyadawa_private.deduct_manual_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a record;
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status='dispatched' THEN
  FOR a IN SELECT x.*,b.product_id,b.branch_id,b.pharmacy_id,b.quantity physical,b.quality_status source_quality,b.expiry_date source_expiry FROM wholesale_order_allocations x JOIN inventory_batches b ON b.id=x.source_batch_id WHERE x.order_id=NEW.id AND NOT x.stock_deducted ORDER BY b.id,x.id FOR UPDATE OF b,x LOOP
   IF a.physical<a.quantity OR a.source_quality<>'released' OR a.source_expiry<current_date OR a.quality_status NOT IN ('approved','legacy') OR a.warehouse_status NOT IN ('packed','legacy') THEN RAISE EXCEPTION 'Reserved shipment requires stock, expiry and packing review'; END IF;
   UPDATE wholesale_order_allocations SET stock_deducted=true WHERE id=a.id;
   UPDATE inventory_batches SET quantity=quantity-a.quantity WHERE id=a.source_batch_id;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(a.pharmacy_id,a.product_id,a.source_batch_id,'wholesale_out',-a.quantity,NEW.id,'Manual supplier sale dispatch',auth.uid());
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_deduct_manual_dispatch BEFORE UPDATE OF status ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.deduct_manual_dispatch();
REVOKE ALL ON FUNCTION afyadawa_private.deduct_manual_dispatch() FROM PUBLIC;

CREATE FUNCTION afyadawa_private.guard_manual_order() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales WHERE order_id=OLD.id) THEN
  IF NEW.total_amount IS DISTINCT FROM OLD.total_amount OR NEW.buyer_pharmacy_id IS DISTINCT FROM OLD.buyer_pharmacy_id OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id OR NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN RAISE EXCEPTION 'Issued supplier invoices are immutable; decline the proposal and create a corrected sale'; END IF;
  IF NEW.status='payment_submitted' OR (OLD.status='quoted' AND NEW.status='confirmed' AND current_setting('afyadawa.manual_accept',true) IS DISTINCT FROM OLD.id::text) THEN RAISE EXCEPTION 'Use the supplier invoice approval action for this proposal'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_manual_order BEFORE UPDATE ON public.wholesale_orders FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_manual_order();
CREATE FUNCTION afyadawa_private.guard_manual_line() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales WHERE order_id=OLD.order_id) THEN RAISE EXCEPTION 'Issued supplier invoice items are immutable; decline the proposal and create a corrected sale'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_manual_line BEFORE UPDATE OR DELETE ON public.wholesale_order_items FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_manual_line();
REVOKE ALL ON FUNCTION afyadawa_private.guard_manual_order(),afyadawa_private.guard_manual_line() FROM PUBLIC;

-- Protect reserved batches even when an older POS, transfer or offline path chooses them.
CREATE FUNCTION afyadawa_private.protect_manual_stock() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.quantity<OLD.quantity AND NEW.quantity<afyadawa_private.manual_reserved(OLD.product_id,OLD.branch_id,OLD.id) THEN RAISE EXCEPTION 'This batch is reserved for a supplier order; choose another available batch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_manual_stock BEFORE UPDATE OF quantity ON public.inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.protect_manual_stock();
REVOKE ALL ON FUNCTION afyadawa_private.protect_manual_stock() FROM PUBLIC;

CREATE FUNCTION public.complete_supplier_counter_sale(_order uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');counter_prior text:=coalesce(current_setting('afyadawa.counter_dispatch',true),'');o wholesale_orders;m afyadawa_private.supplier_manual_sales;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO o FROM wholesale_orders WHERE id=_order FOR UPDATE;SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE order_id=o.id;
 IF m.order_id IS NULL OR NOT m.counter OR o.buyer_pharmacy_id IS NOT NULL THEN RAISE EXCEPTION 'A verified external counter sale is required'; END IF;
 PERFORM afyadawa_private.require_supplier_sales(m.pharmacy_id,m.branch_id,true);
 PERFORM require_business_permission(m.pharmacy_id,m.branch_id,'warehouse.fulfill',true);PERFORM require_business_permission(m.pharmacy_id,m.branch_id,'quality.manage',true);
 IF o.status='delivered' THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF o.status NOT IN ('confirmed','preparing') THEN RAISE EXCEPTION 'This counter sale cannot be fulfilled'; END IF;
 -- Existing explicit packing attestation validates source batches and records each audit action.
 PERFORM confirm_wholesale_packing(o.id);
 PERFORM set_config('afyadawa.counter_dispatch',o.id::text,true);
 UPDATE wholesale_orders SET status='dispatched' WHERE id=o.id;
 UPDATE wholesale_orders SET status='delivered' WHERE id=o.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(m.pharmacy_id,auth.uid(),'counter_handover','wholesale_order',o.id::text,jsonb_build_object('checked_packed_and_handed_over',true));
 PERFORM set_config('afyadawa.counter_dispatch',counter_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.counter_dispatch',counter_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.complete_supplier_counter_sale(uuid) FROM PUBLIC;
DO $$ DECLARE d text;BEGIN
 SELECT pg_get_functiondef('afyadawa_private.shipment_order_guard()'::regprocedure) INTO d;
 IF strpos(d,'BEGIN')=0 THEN RAISE EXCEPTION 'Shipment guard definition changed'; END IF;
 EXECUTE replace(d,'BEGIN','BEGIN'||chr(10)||' IF current_setting(''afyadawa.counter_dispatch'',true)=NEW.id::text AND EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales WHERE order_id=NEW.id AND counter) THEN RETURN NEW; END IF;');
END $$;

CREATE FUNCTION public.supplier_sales_snapshot(_pharmacy uuid,_branch uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,_branch,false);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT coalesce(jsonb_agg(jsonb_build_object('order_id',o.id,'order_number',o.order_number,'status',o.status,'customer_id',c.id,'customer_name',c.full_name,'kind',m.kind,'due_date',m.due_date,'accepted',m.accepted_at IS NOT NULL,'counter',m.counter,'created_at',m.created_at,'invoice',to_jsonb(d),'paid',coalesce((SELECT sum(p.amount) FROM afyadawa_private.supplier_invoice_payments p WHERE p.order_id=o.id),0),'payments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'amount',p.amount,'method',p.method,'reference',p.reference,'paid_at',p.paid_at) ORDER BY p.recorded_at) FROM afyadawa_private.supplier_invoice_payments p WHERE p.order_id=o.id),'[]')) ORDER BY m.created_at DESC),'[]') INTO result FROM afyadawa_private.supplier_manual_sales m JOIN wholesale_orders o ON o.id=m.order_id JOIN customers c ON c.id=m.customer_id JOIN business_documents d ON d.id=m.invoice_id WHERE m.pharmacy_id=_pharmacy AND (_branch IS NULL OR m.branch_id=_branch);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.supplier_sale_order_summary(_order uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');o wholesale_orders;m afyadawa_private.supplier_manual_sales;d business_documents;result jsonb;
BEGIN
 IF NOT afyadawa_private.order_case_access(_order,NULL,false) THEN RAISE EXCEPTION 'Order unavailable' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO o FROM wholesale_orders WHERE id=_order;SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE order_id=_order;
 IF NOT ((has_business_permission(o.supplier_id,NULL,'procurement.view') AND has_business_permission(o.supplier_id,NULL,'prices.selling')) OR (has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view') AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying'))) THEN RAISE EXCEPTION 'Invoice price access required' USING ERRCODE='42501'; END IF;
 IF NOT FOUND THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN NULL; END IF;
 SELECT * INTO d FROM business_documents WHERE id=m.invoice_id;
 result:=jsonb_build_object('kind',m.kind,'due_date',m.due_date,'accepted',m.accepted_at IS NOT NULL,'invoice',to_jsonb(d),'paid',coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=_order),0),'payments',coalesce((SELECT jsonb_agg(jsonb_build_object('amount',amount,'method',method,'reference',reference,'paid_at',paid_at) ORDER BY recorded_at) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=_order),'[]'));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.supplier_sales_finance_records(_pharmacy uuid,_starts_at timestamptz,_ends_at timestamptz,_actor uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'procurement.view',false);PERFORM require_business_permission(_pharmacy,NULL,'prices.selling',false);
 IF _actor IS NULL OR _actor IS DISTINCT FROM auth.uid() THEN PERFORM require_business_permission(_pharmacy,NULL,'reports.finance',false); END IF;
 IF _ends_at<=_starts_at THEN RAISE EXCEPTION 'Invalid reporting period'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT jsonb_build_object('payments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'saleId',o.id,'number',o.order_number,'amount',p.amount,'method',p.method,'at',p.paid_at,'status',o.status)) FROM afyadawa_private.supplier_invoice_payments p JOIN wholesale_orders o ON o.id=p.order_id WHERE p.pharmacy_id=_pharmacy AND p.paid_at>=_starts_at AND p.paid_at<_ends_at AND (_actor IS NULL OR p.actor_id=_actor)),'[]'),
 'invoices',coalesce((SELECT jsonb_agg(jsonb_build_object('order_id',m.order_id,'tax',d.tax,'discount',d.discount,'customer_id',m.customer_id)) FROM afyadawa_private.supplier_manual_sales m JOIN wholesale_orders o ON o.id=m.order_id JOIN business_documents d ON d.id=m.invoice_id WHERE m.pharmacy_id=_pharmacy AND o.reviewed_at>=_starts_at AND o.reviewed_at<_ends_at AND (_actor IS NULL OR o.reviewed_by=_actor)),'[]')) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_sales_finance_records(uuid,timestamptz,timestamptz,uuid) FROM PUBLIC;

-- Reconciliation keeps its existing authorization/blind-declaration gates.
-- Include actual supplier invoice receipts in the same shift payment buckets.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_55ecff02f9c73e49ef74(uuid)'::regprocedure) INTO d;
 needle:='pm AS (SELECT lower(p.payment_method) m, sum(p.amount) a FROM public.sale_payments p JOIN sl ON sl.id = p.sale_id GROUP BY 1)';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review native shift payment aggregation before extending it'; END IF;
 EXECUTE replace(d,needle,'pm AS (SELECT lower(p.payment_method) m, sum(p.amount) a FROM public.sale_payments p JOIN sl ON sl.id=p.sale_id GROUP BY 1 UNION ALL SELECT method m,sum(amount) a FROM afyadawa_private.supplier_invoice_payments WHERE shift_id=s.id AND pharmacy_id=s.pharmacy_id GROUP BY method)');
 SELECT pg_get_functiondef('public.create_shipment_documents(uuid,integer,text)'::regprocedure) INTO d;
 needle:='(SELECT name FROM pharmacies WHERE id=o.buyer_pharmacy_id)';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review shipment customer snapshot before extending it'; END IF;
 EXECUTE replace(d,needle,'coalesce((SELECT name FROM pharmacies WHERE id=o.buyer_pharmacy_id),o.contact_name)');
END $$;

REVOKE ALL ON FUNCTION public.supplier_customer_snapshot(uuid),public.create_supplier_sale(uuid,uuid,jsonb,uuid),public.respond_supplier_sale(uuid,boolean),public.record_supplier_invoice_payment(uuid,numeric,text,text,timestamptz,uuid),public.supplier_sales_snapshot(uuid,uuid),public.supplier_sale_order_summary(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_customer_snapshot','create_supplier_sale','respond_supplier_sale','record_supplier_invoice_payment','supplier_sales_snapshot','supplier_sale_order_summary','complete_supplier_counter_sale','supplier_sales_finance_records'))) WHERE singleton;
