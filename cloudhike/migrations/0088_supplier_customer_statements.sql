-- Read-only account statements. Reuse canonical orders, issued documents and
-- append-only payment/return ledgers; names are never used to join customers.
CREATE FUNCTION public.supplier_customer_statement(_pharmacy uuid,_customer uuid,_from timestamptz DEFAULT NULL,_to timestamptz DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');c customers;result jsonb;BEGIN
 PERFORM afyadawa_private.require_supplier_sales(_pharmacy,NULL,false);
 PERFORM require_business_permission(_pharmacy,NULL,'crm.view',false);
 PERFORM require_business_permission(_pharmacy,NULL,'finance.reconcile',false);
 IF _from IS NOT NULL AND _to IS NOT NULL AND _from>=_to THEN RAISE EXCEPTION 'Choose a valid statement date range';END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO c FROM customers WHERE id=_customer AND pharmacy_id=_pharmacy;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Customer unavailable in this business' USING ERRCODE='42501';END IF;
 WITH sources AS (
  SELECT o.*,m.invoice_id,m.created_at manual_at,d.doc_number,d.total invoice_total,
   coalesce((SELECT min(e.created_at) FROM wholesale_order_events e WHERE e.order_id=o.id AND e.status='confirmed'),
    CASE WHEN o.status IN ('confirmed','preparing','dispatched','in_transit','delivered','completed') THEN coalesce(o.reviewed_at,m.accepted_at,d.created_at,o.created_at) END) posted_at
  FROM wholesale_orders o LEFT JOIN afyadawa_private.supplier_manual_sales m ON m.order_id=o.id
  LEFT JOIN business_documents d ON d.id=m.invoice_id
  WHERE o.supplier_id=_pharmacy AND (m.customer_id=c.id OR (o.supplier_customer_id IS NULL AND c.connected_pharmacy_id IS NOT NULL AND o.buyer_pharmacy_id=c.connected_pharmacy_id))
 ), journal AS (
  SELECT 'invoice:'||s.id id,s.id order_id,s.posted_at at,0 seq,'Invoice' kind,coalesce(s.doc_number,s.order_number) reference,s.order_number,
   coalesce(s.invoice_total,s.total_amount) debit,0::numeric credit FROM sources s WHERE s.posted_at IS NOT NULL
  UNION ALL
  SELECT 'payment:'||p.id,p.order_id,p.paid_at,1,'Payment',coalesce(nullif(p.reference,''),p.method),s.order_number,0,p.amount
   FROM afyadawa_private.supplier_invoice_payments p JOIN sources s ON s.id=p.order_id WHERE p.pharmacy_id=_pharmacy
  UNION ALL
  SELECT 'payment:'||s.id,s.id,s.posted_at,1,'Payment',coalesce(nullif(s.payment_reference,''),s.payment_method),s.order_number,0,s.total_amount
   FROM sources s WHERE s.invoice_id IS NULL AND s.posted_at IS NOT NULL
  UNION ALL
  SELECT 'credit:'||r.id,r.source_id,r.received_at,2,'Return credit',coalesce(r.credit_number,r.number),s.order_number,0,r.credit
   FROM afyadawa_private.sales_returns r JOIN sources s ON s.id=r.source_id WHERE r.channel='wholesale' AND r.seller_id=_pharmacy AND r.status='received'
  UNION ALL
  SELECT 'refund:'||f.id,r.source_id,f.created_at,3,'Refund',coalesce(nullif(f.reference,''),f.method),s.order_number,f.amount,0
   FROM afyadawa_private.sales_return_refunds f JOIN afyadawa_private.sales_returns r ON r.id=f.return_id JOIN sources s ON s.id=r.source_id WHERE r.channel='wholesale' AND r.seller_id=_pharmacy
  UNION ALL
  SELECT 'cancel:'||s.id,s.id,coalesce((SELECT min(e.created_at) FROM wholesale_order_events e WHERE e.order_id=s.id AND e.status IN ('cancelled','rejected')),s.reviewed_at,s.posted_at),4,'Invoice cancellation',coalesce(s.doc_number,s.order_number),s.order_number,0,
   greatest(0,coalesce(s.invoice_total,s.total_amount)-afyadawa_private.return_credit('wholesale',s.id)) FROM sources s WHERE s.posted_at IS NOT NULL AND s.status IN ('cancelled','rejected')
 ), balances AS (
  SELECT *,sum(debit-credit) OVER(ORDER BY at,seq,id ROWS UNBOUNDED PRECEDING) balance FROM journal
 ), totals AS (
  SELECT coalesce(sum(debit-credit) FILTER(WHERE at<coalesce(_from,'-infinity'::timestamptz)),0) opening,
   coalesce(sum(debit) FILTER(WHERE at>=coalesce(_from,'-infinity'::timestamptz) AND at<coalesce(_to,'infinity'::timestamptz)),0) debits,
   coalesce(sum(credit) FILTER(WHERE at>=coalesce(_from,'-infinity'::timestamptz) AND at<coalesce(_to,'infinity'::timestamptz)),0) credits
  FROM journal
 ) SELECT jsonb_build_object('customer',jsonb_build_object('id',c.id,'name',c.full_name,'phone',c.phone,'email',c.email,'address',c.address),
  'issuer',(SELECT jsonb_build_object('name',name,'address',address,'city',city,'phone',phone) FROM pharmacies WHERE id=_pharmacy),
  'opening',t.opening,'debits',t.debits,'credits',t.credits,'closing',t.opening+t.debits-t.credits,'generated_at',clock_timestamp(),
  'entries',coalesce((SELECT jsonb_agg(to_jsonb(b)-'seq' ORDER BY at,seq,id) FROM balances b WHERE at>=coalesce(_from,'-infinity'::timestamptz) AND at<coalesce(_to,'infinity'::timestamptz)),'[]')) INTO result FROM totals t;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.supplier_customer_statement(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_build_array(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.supplier_customer_statement(uuid,uuid,timestamptz,timestamptz)'::regprocedure)) WHERE singleton;
