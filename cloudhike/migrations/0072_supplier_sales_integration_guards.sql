-- Integrate the new reservations with existing inventory views and fulfillment,
-- and keep invoice/receipt amounts authoritative for credit orders.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_a6bf988a2840abb66882(uuid,uuid[])'::regprocedure) INTO d;
 needle:=' ) r WHERE';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review inventory reservation union'; END IF;
 EXECUTE replace(d,needle,' UNION ALL SELECT i.supplier_product_id,b.branch_id,a.quantity::bigint FROM wholesale_order_allocations a JOIN wholesale_order_items i ON i.id=a.item_id JOIN wholesale_orders o ON o.id=a.order_id JOIN inventory_batches b ON b.id=a.source_batch_id WHERE o.supplier_id=_pharmacy AND NOT a.stock_deducted AND o.status NOT IN (''cancelled'',''rejected'') AND b.expiry_date>=current_date AND b.quality_status=''released'''||chr(10)||needle);
 SELECT pg_get_functiondef('afyadawa_private.manual_reserved(uuid,uuid,uuid)'::regprocedure) INTO d;
 needle:='AND (_batch IS NULL OR b.id=_batch)';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review manual reservation expiry filtering'; END IF;
 EXECUTE replace(d,needle,needle||' AND b.expiry_date>=current_date AND b.quality_status=''released''');
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_ba09caa74d28d3855968(uuid,text,text)'::regprocedure) INTO d;
 needle:='greatest(0,batch.quantity-protected)';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review legacy wholesale batch allocation'; END IF;
 EXECUTE replace(d,needle,'afyadawa_private.continuity_batch_available(batch.id,batch.quantity)');

 SELECT pg_get_functiondef('public.create_supplier_sale(uuid,uuid,jsonb,uuid)'::regprocedure) INTO d;
 needle:='invoice_no text;';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review manual invoice settlement variables'; END IF;
 d:=replace(d,needle,needle||'settled_remaining numeric;settled_line numeric;settled_count integer;initial_gross numeric;');
 needle:=' FOR item IN SELECT v FROM jsonb_array_elements(lines)v LOOP';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review manual invoice line settlement'; END IF;
 d:=replace(d,needle,' settled_remaining:=total;settled_count:=jsonb_array_length(lines);SELECT sum((v->>''total'')::numeric) INTO initial_gross FROM jsonb_array_elements(lines)v;'||chr(10)||needle);
 needle:='  INSERT INTO wholesale_order_items(';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review manual settlement allocation point'; END IF;
 d:=replace(d,needle,'  settled_count:=settled_count-1;settled_line:=CASE WHEN settled_count=0 THEN settled_remaining ELSE least(settled_remaining,round((item->>''total'')::numeric*total/initial_gross,2)) END;settled_remaining:=settled_remaining-settled_line;'||chr(10)||needle);
 needle:='qty,(item->>''unit_price'')::numeric,(item->>''total'')::numeric) RETURNING id INTO iid';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review buyer receiving cost source'; END IF;
 d:=replace(d,needle,'qty,round(settled_line/qty,2),settled_line) RETURNING id INTO iid');EXECUTE d;

 SELECT pg_get_functiondef('public.supplier_sale_order_summary(uuid)'::regprocedure) INTO d;
 needle:='jsonb_build_object(''amount'',amount,''method'',method';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review payment receipt identity'; END IF;
 EXECUTE replace(d,needle,'jsonb_build_object(''id'',id,''amount'',amount,''method'',method');
 SELECT pg_get_functiondef('public.authorize_order_document(uuid,text)'::regprocedure) INTO d;
 needle:=' IF allowed AND NOT (CASE _type';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review canonical manual order document routing'; END IF;
 EXECUTE replace(d,needle,' IF _type<>''delivery_note'' AND EXISTS(SELECT 1 FROM afyadawa_private.supplier_manual_sales WHERE order_id=_order) THEN allowed:=false;reason:=''Use this order''''s canonical supplier invoice and recorded payment receipts.''; END IF;'||chr(10)||needle);
 SELECT pg_get_functiondef('public.save_supplier_customer(uuid,uuid,jsonb)'::regprocedure) INTO d;
 EXECUTE replace(d,'IF lim<0 OR lim<>round(lim,2)','IF lim<0 OR lim>999999999999.99 OR lim<>round(lim,2)');
 SELECT pg_get_functiondef('public.record_supplier_invoice_payment(uuid,numeric,text,text,timestamptz,uuid)'::regprocedure) INTO d;
 IF strpos(d,'_paid_at<m.created_at')=0 THEN RAISE EXCEPTION 'Review payment date precision'; END IF;
 EXECUTE replace(d,'_paid_at<m.created_at','_paid_at<date_trunc(''minute'',m.created_at)');
END $$;
CREATE FUNCTION public.supplier_payment_receipt(_payment uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');p afyadawa_private.supplier_invoice_payments;m afyadawa_private.supplier_manual_sales;o wholesale_orders;result jsonb;allowed boolean:=false;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to view payment receipts' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO p FROM afyadawa_private.supplier_invoice_payments WHERE id=_payment;SELECT * INTO m FROM afyadawa_private.supplier_manual_sales WHERE order_id=p.order_id;SELECT * INTO o FROM wholesale_orders WHERE id=m.order_id;
 IF o.id IS NOT NULL THEN
  allowed:=(has_business_permission(o.supplier_id,m.branch_id,'documents.receipt') AND has_business_permission(o.supplier_id,m.branch_id,'prices.selling') AND can_reconcile_shift(o.supplier_id,m.branch_id)) OR
   (can_access_branch(o.buyer_pharmacy_id,o.branch_id) AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view') AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'prices.buying') AND has_business_permission(o.buyer_pharmacy_id,o.branch_id,'documents.view'));
 END IF;
 IF NOT allowed THEN RAISE EXCEPTION 'Assigned invoice receipt access required' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('payment',jsonb_build_object('id',p.id,'amount',p.amount,'method',p.method,'reference',p.reference,'paid_at',p.paid_at),'invoice',to_jsonb(d),'issuer',ph.name,'order_number',o.order_number,'status',o.status,'paid',coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=o.id),0)) INTO result FROM business_documents d JOIN pharmacies ph ON ph.id=m.pharmacy_id WHERE d.id=m.invoice_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(m.pharmacy_id,auth.uid(),'document_authorized','supplier_payment',p.id::text,jsonb_build_object('order_id',o.id,'type','receipt'));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_payment_receipt(uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('create_supplier_sale','save_supplier_customer','supplier_sale_order_summary','authorize_order_document','record_supplier_invoice_payment') THEN jsonb_set(f,'{definition}',to_jsonb((SELECT pg_get_functiondef(p.oid) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=f->>'name' LIMIT 1))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.supplier_payment_receipt(uuid)'::regprocedure)) WHERE singleton;
