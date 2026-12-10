-- Returns reuse original POS/wholesale identities. No original invoice or payment is rewritten.
CREATE TABLE afyadawa_private.sales_returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number text NOT NULL UNIQUE,
 seller_id uuid NOT NULL REFERENCES public.pharmacies, buyer_id uuid REFERENCES public.pharmacies,
 seller_branch uuid NOT NULL REFERENCES public.branches, buyer_branch uuid REFERENCES public.branches,
 requester_business uuid NOT NULL REFERENCES public.pharmacies, requested_by uuid NOT NULL REFERENCES auth.users,
 channel text NOT NULL CHECK(channel IN ('pos','wholesale')), source_id uuid NOT NULL, item_id uuid NOT NULL,
 source_batch uuid NOT NULL REFERENCES public.inventory_batches, product_id uuid NOT NULL REFERENCES public.products,
 quantity integer NOT NULL CHECK(quantity>0), credit numeric(14,2) NOT NULL CHECK(credit>=0),
 reason text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','shipped','received','rejected','cancelled')),
 request_id uuid NOT NULL, request jsonb NOT NULL, review_note text, reviewed_by uuid REFERENCES auth.users,
 reviewed_at timestamptz, shipped_at timestamptz, received_at timestamptz, received_by uuid REFERENCES auth.users,
 received_batch uuid REFERENCES public.inventory_batches, credit_number text UNIQUE, refund_due numeric(14,2) NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(requester_business,request_id)
);
CREATE TABLE afyadawa_private.sales_return_holds (
 return_id uuid NOT NULL REFERENCES afyadawa_private.sales_returns,
 original_batch uuid NOT NULL REFERENCES public.inventory_batches,
 held_batch uuid NOT NULL UNIQUE REFERENCES public.inventory_batches, quantity integer NOT NULL CHECK(quantity>0),
 PRIMARY KEY(return_id,original_batch)
);
CREATE TABLE afyadawa_private.sales_return_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), return_id uuid NOT NULL REFERENCES afyadawa_private.sales_returns,
 action text NOT NULL, actor_id uuid NOT NULL REFERENCES auth.users, note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE afyadawa_private.sales_return_refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), return_id uuid NOT NULL REFERENCES afyadawa_private.sales_returns,
 amount numeric(14,2) NOT NULL CHECK(amount>0), method text NOT NULL, reference text NOT NULL,
 request_id uuid NOT NULL, actor_id uuid NOT NULL REFERENCES auth.users, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(return_id,request_id)
);
ALTER TABLE afyadawa_private.sales_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.sales_return_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.sales_return_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.sales_return_refunds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.sales_returns,afyadawa_private.sales_return_holds,afyadawa_private.sales_return_events,afyadawa_private.sales_return_refunds FROM PUBLIC;
CREATE INDEX sales_returns_source ON afyadawa_private.sales_returns(channel,source_id,item_id,status);

CREATE FUNCTION afyadawa_private.guard_return_hold() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM afyadawa_private.sales_return_holds WHERE held_batch=OLD.id) AND (coalesce(current_setting('afyadawa.return_inventory_write',true),'off')<>'on' OR coalesce(current_setting('afyadawa.rpc_definer',true),'off')<>'on') THEN
  RAISE EXCEPTION 'Stock held for a return can only change through its return workflow';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_return_hold() FROM PUBLIC;
CREATE TRIGGER inventory_return_hold BEFORE UPDATE OR DELETE ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_return_hold();

-- A held return may be withdrawn or shipped without releasing it for ordinary sales.
CREATE OR REPLACE FUNCTION afyadawa_private.quality_stock_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.quantity<OLD.quantity AND OLD.quality_status<>'released' AND NOT (
  coalesce(current_setting('afyadawa.return_inventory_write',true),'off')='on'
  AND coalesce(current_setting('afyadawa.rpc_definer',true),'off')='on'
  AND EXISTS(SELECT 1 FROM afyadawa_private.sales_return_holds WHERE held_batch=OLD.id)
 ) THEN RAISE EXCEPTION USING ERRCODE='PST01',MESSAGE='This batch has a quality hold. It cannot be sold, dispatched or reduced through an ordinary stock operation.'; END IF;
 IF NEW.quality_status IS DISTINCT FROM OLD.quality_status AND current_setting('afyadawa.quality_review',true) IS DISTINCT FROM 'on' THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Use the authorized quality review workflow'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION afyadawa_private.return_credit(_channel text,_source uuid) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(sum(credit),0) FROM afyadawa_private.sales_returns WHERE channel=_channel AND source_id=_source AND status='received'
$$;

CREATE FUNCTION afyadawa_private.return_source(_channel text,_source uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE answer jsonb;
BEGIN
 IF _channel='pos' THEN
  SELECT jsonb_build_object('id',s.id,'channel','pos','number',s.invoice_number,'seller_id',s.pharmacy_id,'buyer_id',NULL,'branch_id',s.branch_id,'buyer_branch',NULL,'customer',coalesce(c.full_name,'Walk-in customer'),'seller_name',p.name,'at',s.created_at,'created_by',coalesce(pr.full_name,'Recorded employee'),'subtotal',s.subtotal,'tax',coalesce(s.tax,0),'discount',coalesce(s.discount,0),'total',s.total,'paid',coalesce((SELECT sum(amount) FROM sale_payments WHERE sale_id=s.id),0),'status',s.payment_status,
   'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'product_id',x.product_id,'name',coalesce(x.report_product_name,prod.name),'quantity',x.quantity,'unit_price',x.unit_price,'amount',x.total_price,'credited_total',x.share,'batches',CASE WHEN b.id IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('id',b.id,'number',b.batch_number,'expiry',b.expiry_date,'quantity',x.quantity,'branch',b.branch_id)) END)) FROM (
    SELECT i.*,round(s.total*sum(i.total_price) OVER(ORDER BY i.id)/nullif(sum(i.total_price) OVER(),0),2)-round(s.total*(sum(i.total_price) OVER(ORDER BY i.id)-i.total_price)/nullif(sum(i.total_price) OVER(),0),2) share FROM sale_items i WHERE i.sale_id=s.id
   ) x JOIN products prod ON prod.id=x.product_id LEFT JOIN inventory_batches b ON b.id=x.batch_id),'[]')) INTO answer
  FROM sales s JOIN pharmacies p ON p.id=s.pharmacy_id LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN profiles pr ON pr.id=s.cashier_id WHERE s.id=_source AND s.payment_status NOT IN ('cancelled','void','refunded');
 ELSIF _channel='wholesale' THEN
  SELECT jsonb_build_object('id',o.id,'channel','wholesale','number',o.order_number,'seller_id',o.supplier_id,'buyer_id',o.buyer_pharmacy_id,'branch_id',NULL,'buyer_branch',o.branch_id,'customer',coalesce(buyer.name,c.full_name,o.contact_name,'Customer not recorded'),'seller_name',seller.name,'at',o.created_at,'created_by',coalesce(pr.full_name,'Recorded employee'),'subtotal',coalesce(d.subtotal,o.total_amount),'tax',coalesce(d.tax,0),'discount',coalesce(d.discount,0),'total',o.total_amount,'paid',CASE WHEN m.order_id IS NULL THEN o.total_amount ELSE coalesce((SELECT sum(amount) FROM afyadawa_private.supplier_invoice_payments WHERE order_id=o.id),0) END,'status',o.status,
   'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',x.id,'product_id',x.supplier_product_id,'name',x.product_name,'quantity',x.quantity,'unit_price',x.unit_price,'amount',x.total_price,'credited_total',x.share,'batches',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'number',a.batch_number,'expiry',a.expiry_date,'quantity',a.quantity,'branch',b.branch_id)) FROM wholesale_order_allocations a JOIN inventory_batches b ON b.id=a.source_batch_id WHERE a.item_id=x.id AND a.stock_deducted),'[]'))) FROM (
    SELECT i.*,round(o.total_amount*sum(i.total_price) OVER(ORDER BY i.id)/nullif(sum(i.total_price) OVER(),0),2)-round(o.total_amount*(sum(i.total_price) OVER(ORDER BY i.id)-i.total_price)/nullif(sum(i.total_price) OVER(),0),2) share FROM wholesale_order_items i WHERE i.order_id=o.id
   ) x),'[]')) INTO answer
  FROM wholesale_orders o JOIN pharmacies seller ON seller.id=o.supplier_id LEFT JOIN pharmacies buyer ON buyer.id=o.buyer_pharmacy_id LEFT JOIN customers c ON c.id=o.supplier_customer_id LEFT JOIN profiles pr ON pr.id=o.created_by LEFT JOIN afyadawa_private.supplier_manual_sales m ON m.order_id=o.id LEFT JOIN business_documents d ON d.id=m.invoice_id WHERE o.id=_source AND o.status IN ('delivered','completed');
 ELSE RAISE EXCEPTION 'Unknown sale channel'; END IF;
 IF answer IS NULL THEN RAISE EXCEPTION 'Only recorded delivered sales are available for return' USING ERRCODE='42501'; END IF;
 RETURN answer || jsonb_build_object('credited',afyadawa_private.return_credit(_channel,_source));
END $$;

CREATE FUNCTION afyadawa_private.require_return_access(_business uuid,_data jsonb,_branch uuid,_write boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Return business access denied' USING ERRCODE='42501'; END IF;
 IF _business=(_data->>'seller_id')::uuid THEN
  IF _data->>'channel'='wholesale' THEN
   PERFORM require_business_permission(_business,NULL,'procurement.view',false);
   PERFORM require_business_permission(_business,NULL,'prices.selling',false);
  END IF;
  PERFORM require_business_permission(_business,_branch,CASE WHEN _data->>'channel'='pos' THEN 'sales.history' ELSE 'procurement.view' END,false);
  PERFORM require_business_permission(_business,_branch,'prices.selling',false);
  IF _write THEN PERFORM require_business_permission(_business,_branch,'sales.create',true); END IF;
 ELSIF _business=(_data->>'buyer_id')::uuid THEN
  PERFORM require_business_permission(_business,(_data->>'buyer_branch')::uuid,'procurement.view',false);
  PERFORM require_business_permission(_business,(_data->>'buyer_branch')::uuid,'prices.buying',false);
  IF _write THEN PERFORM require_business_permission(_business,(_data->>'buyer_branch')::uuid,'procurement.manage',true); END IF;
 ELSE RAISE EXCEPTION 'Original sale does not belong to this business' USING ERRCODE='42501'; END IF;
END $$;

CREATE FUNCTION public.request_sales_return(_business uuid,_channel text,_source uuid,_item uuid,_batch uuid,_quantity integer,_reason text,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE hold_prior text:=coalesce(current_setting('afyadawa.return_inventory_write',true),'off');prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');data jsonb;line jsonb;origin inventory_batches;b inventory_batches;quantity_left integer;take integer;used integer;batch_used integer;refund numeric;id uuid:=gen_random_uuid();held uuid;r afyadawa_private.sales_returns;request jsonb;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM set_config('afyadawa.return_inventory_write','on',true);
 IF _channel='wholesale' THEN PERFORM 1 FROM wholesale_orders WHERE wholesale_orders.id=_source FOR UPDATE;
 ELSE PERFORM 1 FROM sales WHERE sales.id=_source FOR UPDATE; END IF;
 data:=afyadawa_private.return_source(_channel,_source);SELECT * INTO origin FROM inventory_batches WHERE inventory_batches.id=_batch;
 PERFORM afyadawa_private.require_return_access(_business,data,origin.branch_id,true);
 IF _request IS NULL OR _quantity IS NULL OR _quantity<1 OR length(trim(coalesce(_reason,''))) NOT BETWEEN 3 AND 1000 THEN RAISE EXCEPTION 'Enter a quantity and a return reason (3–1000 characters)'; END IF;
 request:=jsonb_build_array(_channel,_source,_item,_batch,_quantity,trim(_reason));
 PERFORM pg_advisory_xact_lock(hashtextextended('sales-return:'||_channel||':'||_source::text,0));
 SELECT * INTO r FROM afyadawa_private.sales_returns WHERE requester_business=_business AND request_id=_request;
 IF FOUND THEN IF r.request<>request OR r.requested_by<>auth.uid() THEN RAISE EXCEPTION 'Return retry differs from the original request'; END IF; PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN r.id; END IF;
 IF data->>'buyer_id' IS NOT NULL AND _business<>(data->>'buyer_id')::uuid THEN RAISE EXCEPTION 'The connected pharmacy must request its own return'; END IF;
 IF data->>'buyer_id' IS NOT NULL AND data->>'status'<>'completed' THEN RAISE EXCEPTION 'Receive the original pharmacy order before requesting a return'; END IF;
 SELECT value INTO line FROM jsonb_array_elements(data->'items') WHERE value->>'id'=_item::text;
 IF line IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(line->'batches') x WHERE x->>'id'=_batch::text) THEN RAISE EXCEPTION 'Choose a traced batch from this original sale'; END IF;
 SELECT coalesce(sum(quantity),0),coalesce(sum(quantity) FILTER(WHERE source_batch=_batch),0) INTO used,batch_used FROM afyadawa_private.sales_returns WHERE channel=_channel AND source_id=_source AND item_id=_item AND status NOT IN ('rejected','cancelled');
 IF used+_quantity>(line->>'quantity')::int OR batch_used+_quantity>(SELECT (x->>'quantity')::int FROM jsonb_array_elements(line->'batches') x WHERE x->>'id'=_batch::text) THEN RAISE EXCEPTION 'Return quantity exceeds the remaining purchased quantity'; END IF;
 refund:=round((line->>'credited_total')::numeric*(used+_quantity)/(line->>'quantity')::numeric,2)-round((line->>'credited_total')::numeric*used/(line->>'quantity')::numeric,2);
 IF refund+coalesce((SELECT sum(credit) FROM afyadawa_private.sales_returns WHERE channel=_channel AND source_id=_source AND status NOT IN ('rejected','cancelled')),0)>(data->>'total')::numeric THEN RAISE EXCEPTION 'Return credit exceeds the original sale'; END IF;
 INSERT INTO afyadawa_private.sales_returns(id,number,seller_id,buyer_id,seller_branch,buyer_branch,requester_business,requested_by,channel,source_id,item_id,source_batch,product_id,quantity,credit,reason,request_id,request)
 VALUES(id,'RET-'||to_char(current_date,'YYMMDD')||'-'||upper(substr(id::text,1,8)),(data->>'seller_id')::uuid,(data->>'buyer_id')::uuid,origin.branch_id,(data->>'buyer_branch')::uuid,_business,auth.uid(),_channel,_source,_item,_batch,(line->>'product_id')::uuid,_quantity,refund,trim(_reason),_request,request);
 IF data->>'buyer_id' IS NOT NULL THEN
  -- Set aside only original received batches; these units cannot be sold while approval is pending.
  quantity_left:=_quantity;
  FOR b IN SELECT ib.* FROM inventory_batches ib WHERE ib.pharmacy_id=_business AND ib.branch_id=(data->>'buyer_branch')::uuid AND ib.batch_number=origin.batch_number AND ib.expiry_date=origin.expiry_date AND ib.product_id=afyadawa_private.match_product(_business,(SELECT to_jsonb(p) FROM products p WHERE p.id=origin.product_id)) AND EXISTS(SELECT 1 FROM stock_movements sm WHERE sm.batch_id=ib.id AND sm.pharmacy_id=_business AND sm.reference_id=_source AND sm.movement_type='stock_in') ORDER BY ib.id FOR UPDATE LOOP
   EXIT WHEN quantity_left=0;take:=least(quantity_left,afyadawa_private.continuity_batch_available(b.id,b.quantity));IF take<=0 THEN CONTINUE; END IF;
   UPDATE inventory_batches SET quantity=quantity-take WHERE inventory_batches.id=b.id;
   INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit,quality_status,quality_reason) VALUES(_business,b.branch_id,b.product_id,'RETURN-HOLD-'||id::text||'-'||b.id::text,b.expiry_date,take,b.cost_per_unit,'quarantined','Set aside for return '||id::text) RETURNING inventory_batches.id INTO held;
   INSERT INTO afyadawa_private.sales_return_holds VALUES(id,b.id,held,take);
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(_business,b.product_id,b.id,'return_hold',-take,id,'Set aside original order stock for return',auth.uid()),(_business,b.product_id,held,'return_hold',take,id,'Quarantined pending return approval',auth.uid());
   quantity_left:=quantity_left-take;
  END LOOP;
  IF quantity_left<>0 THEN RAISE EXCEPTION 'Not enough unreserved stock from the original received batches to return'; END IF;
 END IF;
 INSERT INTO afyadawa_private.sales_return_events(return_id,action,actor_id,note) VALUES(id,'requested',auth.uid(),trim(_reason));
 PERFORM notify_user((SELECT owner_id FROM pharmacies WHERE pharmacies.id=(data->>'seller_id')::uuid),(data->>'seller_id')::uuid,'info','Sales return requested','A return is awaiting review.','#sales-returns');
 PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.update_sales_return(_business uuid,_return uuid,_action text,_note text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE hold_prior text:=coalesce(current_setting('afyadawa.return_inventory_write',true),'off');prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');r afyadawa_private.sales_returns;data jsonb;h record;b inventory_batches;returned_batch uuid;remaining numeric;paid numeric;credited numeric;due numeric;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM set_config('afyadawa.return_inventory_write','on',true);
 SELECT * INTO r FROM afyadawa_private.sales_returns WHERE id=_return;
 IF NOT FOUND THEN RAISE EXCEPTION 'Return unavailable' USING ERRCODE='42501'; END IF;
 IF r.channel='wholesale' THEN PERFORM 1 FROM wholesale_orders WHERE id=r.source_id FOR UPDATE;
 ELSE PERFORM 1 FROM sales WHERE id=r.source_id FOR UPDATE; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('sales-return:'||r.channel||':'||r.source_id::text,0));
 SELECT * INTO r FROM afyadawa_private.sales_returns WHERE id=_return FOR UPDATE;
 data:=afyadawa_private.return_source(r.channel,r.source_id);
 PERFORM afyadawa_private.require_return_access(_business,data,r.seller_branch,true);
 IF _action IN ('approve','reject','receive') THEN
  IF _business<>r.seller_id OR NOT can_reconcile_shift(r.seller_id,r.seller_branch) THEN RAISE EXCEPTION 'Seller management approval required' USING ERRCODE='42501'; END IF;
  PERFORM require_business_permission(r.seller_id,r.seller_branch,'sales.payments',true);
 END IF;
 IF (_action='approve' AND r.status IN ('approved','shipped','received')) OR (_action='reject' AND r.status='rejected') OR (_action='cancel' AND r.status='cancelled') OR (_action='ship' AND r.status IN ('shipped','received')) OR (_action='receive' AND r.status='received') THEN PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN; END IF;
 IF _action IN ('reject','cancel') THEN
  IF r.status<>'pending' OR (_action='cancel' AND (_business<>r.requester_business OR auth.uid()<>r.requested_by AND NOT is_pharmacy_owner(_business) AND NOT is_platform_admin())) THEN RAISE EXCEPTION 'This return can no longer be withdrawn or rejected'; END IF;
  IF length(trim(coalesce(_note,'')))<3 THEN RAISE EXCEPTION 'Add a review reason'; END IF;
  FOR h IN SELECT sh.*,ib.product_id,ib.quantity held_quantity FROM afyadawa_private.sales_return_holds sh JOIN inventory_batches ib ON ib.id=sh.held_batch WHERE sh.return_id=r.id ORDER BY ib.id FOR UPDATE OF ib LOOP
   IF h.held_quantity<>h.quantity THEN RAISE EXCEPTION 'Return hold changed; inventory review required'; END IF;
   UPDATE inventory_batches SET quantity=quantity+h.quantity WHERE id=h.original_batch;
   UPDATE inventory_batches SET quantity=0 WHERE id=h.held_batch;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(r.buyer_id,h.product_id,h.original_batch,'return_cancel',h.quantity,r.id,'Restored cancelled return hold',auth.uid()),(r.buyer_id,h.product_id,h.held_batch,'return_cancel',-h.quantity,r.id,'Cancelled return hold',auth.uid());
  END LOOP;
  UPDATE afyadawa_private.sales_returns SET status=CASE WHEN _action='reject' THEN 'rejected' ELSE 'cancelled' END,review_note=trim(_note),reviewed_by=auth.uid(),reviewed_at=now() WHERE id=r.id;
 ELSIF _action='approve' THEN
  IF r.status<>'pending' THEN RAISE EXCEPTION 'Return is not pending approval'; END IF;
  UPDATE afyadawa_private.sales_returns SET status='approved',review_note=nullif(trim(_note),''),reviewed_by=auth.uid(),reviewed_at=now() WHERE id=r.id;
 ELSIF _action='ship' THEN
  IF r.status<>'approved' OR r.buyer_id IS NULL OR _business<>r.buyer_id THEN RAISE EXCEPTION 'Only the buyer can dispatch an approved return'; END IF;
  FOR h IN SELECT sh.*,ib.product_id,ib.quantity held_quantity FROM afyadawa_private.sales_return_holds sh JOIN inventory_batches ib ON ib.id=sh.held_batch WHERE sh.return_id=r.id ORDER BY ib.id FOR UPDATE OF ib LOOP
   IF h.held_quantity<>h.quantity THEN RAISE EXCEPTION 'Return hold changed; inventory review required'; END IF;
   UPDATE inventory_batches SET quantity=0 WHERE id=h.held_batch;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(r.buyer_id,h.product_id,h.held_batch,'return_out',-h.quantity,r.id,'Approved goods sent back to supplier',auth.uid());
  END LOOP;
  UPDATE afyadawa_private.sales_returns SET status='shipped',shipped_at=now() WHERE id=r.id;
 ELSIF _action='receive' THEN
  IF (r.buyer_id IS NOT NULL AND r.status<>'shipped') OR (r.buyer_id IS NULL AND r.status<>'approved') THEN RAISE EXCEPTION 'Approve and dispatch the return before confirming physical receipt'; END IF;
  IF length(trim(coalesce(_note,'')))<3 THEN RAISE EXCEPTION 'Record physical receipt and condition'; END IF;
  PERFORM require_business_permission(r.seller_id,r.seller_branch,'inventory.receive',true);
  SELECT * INTO b FROM inventory_batches WHERE id=r.source_batch;
  INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit,quality_status,quality_reason) VALUES(r.seller_id,r.seller_branch,r.product_id,'RETURN-'||r.number,b.expiry_date,r.quantity,b.cost_per_unit,'quarantined','Returned goods: '||trim(_note)) RETURNING id INTO returned_batch;
  INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(r.seller_id,r.product_id,returned_batch,'return_in',r.quantity,r.id,'Returned goods received into quarantine',auth.uid());
  credited:=afyadawa_private.return_credit(r.channel,r.source_id);paid:=(data->>'paid')::numeric;
  remaining:=greatest(0,(data->>'total')::numeric-credited-paid);due:=greatest(0,r.credit-remaining);
  UPDATE afyadawa_private.sales_returns SET status='received',received_at=now(),received_by=auth.uid(),received_batch=returned_batch,credit_number='CN-'||r.number,refund_due=due WHERE id=r.id;
 ELSE RAISE EXCEPTION 'Unknown return action'; END IF;
 INSERT INTO afyadawa_private.sales_return_events(return_id,action,actor_id,note) VALUES(r.id,_action,auth.uid(),nullif(trim(_note),''));
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'sales_return_'||_action,'sales_return',r.id::text,jsonb_build_object('source_id',r.source_id,'quantity',r.quantity,'credit',r.credit));
 PERFORM notify_user(r.requested_by,r.requester_business,'info','Sales return '||_action,r.number,'#sales-returns');
 PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.return_inventory_write',hold_prior,true);PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.record_sales_return_refund(_business uuid,_return uuid,_amount numeric,_method text,_reference text,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');r afyadawa_private.sales_returns;payment afyadawa_private.sales_return_refunds;data jsonb;id uuid:=gen_random_uuid();s employee_shifts;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO r FROM afyadawa_private.sales_returns WHERE sales_returns.id=_return FOR UPDATE;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Return unavailable' USING ERRCODE='42501'; END IF;
 data:=afyadawa_private.return_source(r.channel,r.source_id);PERFORM afyadawa_private.require_return_access(_business,data,r.seller_branch,true);
 IF _business<>r.seller_id OR NOT can_reconcile_shift(_business,r.seller_branch) THEN RAISE EXCEPTION 'Seller finance permission required' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_business,r.seller_branch,'sales.payments',true);
 SELECT * INTO payment FROM afyadawa_private.sales_return_refunds WHERE return_id=r.id AND request_id=_request;
 IF FOUND THEN IF payment.amount IS DISTINCT FROM _amount OR payment.method IS DISTINCT FROM _method OR payment.reference IS DISTINCT FROM trim(_reference) OR payment.actor_id<>auth.uid() THEN RAISE EXCEPTION 'Refund retry differs from the recorded payment'; END IF;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN payment.id; END IF;
 IF r.status<>'received' OR _request IS NULL OR coalesce(_amount,0)<=0 OR _amount<>round(_amount,2) OR coalesce(_method,'') NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') OR length(trim(coalesce(_reference,''))) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Record an actual refund payment, method and reference'; END IF;
 IF _amount>r.refund_due-coalesce((SELECT sum(amount) FROM afyadawa_private.sales_return_refunds WHERE return_id=r.id),0) THEN RAISE EXCEPTION 'Refund exceeds the recorded amount due'; END IF;
 IF _method='cash' THEN
  SELECT * INTO s FROM employee_shifts WHERE pharmacy_id=_business AND branch_id=r.seller_branch AND user_id=auth.uid() AND ended_at IS NULL AND status='active' FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Open an active shift in this branch before recording a cash refund'; END IF;
  INSERT INTO shift_cash_movements(shift_id,pharmacy_id,kind,amount,note,created_by) VALUES(s.id,_business,'refund',_amount,r.number||' '||trim(_reference),auth.uid());
 END IF;
 INSERT INTO afyadawa_private.sales_return_refunds(id,return_id,amount,method,reference,request_id,actor_id) VALUES(id,r.id,_amount,_method,trim(_reference),_request,auth.uid());
 INSERT INTO afyadawa_private.sales_return_events(return_id,action,actor_id,note) VALUES(r.id,'refund_recorded',auth.uid(),_amount::text||' '||_method||' '||trim(_reference));
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'sales_return_refund','sales_return',r.id::text,jsonb_build_object('payment_id',id,'amount',_amount,'method',_method));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.sales_return_workspace(_business uuid,_branch uuid,_starts_at timestamptz,_ends_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');sources jsonb:='[]';returns jsonb:='[]';notes jsonb:='[]';record record;data jsonb;entry jsonb;allowed boolean;side text;
BEGIN
 IF auth.uid() IS NULL OR NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501'; END IF;
 IF _ends_at<=_starts_at THEN RAISE EXCEPTION 'Invalid date range'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 FOR record IN SELECT 'pos' channel,s.id,s.branch_id branch FROM sales s WHERE s.pharmacy_id=_business AND (_branch IS NULL OR s.branch_id=_branch) AND s.created_at>=_starts_at AND s.created_at<_ends_at AND s.payment_status NOT IN ('void','cancelled','refunded')
 UNION ALL SELECT 'wholesale',o.id,CASE WHEN o.buyer_pharmacy_id=_business THEN o.branch_id ELSE _branch END FROM wholesale_orders o WHERE (_business IN(o.supplier_id,o.buyer_pharmacy_id)) AND o.status IN ('delivered','completed') AND o.created_at>=_starts_at AND o.created_at<_ends_at AND (_branch IS NULL OR o.buyer_pharmacy_id=_business AND o.branch_id=_branch OR o.supplier_id=_business AND EXISTS(SELECT 1 FROM wholesale_order_allocations a JOIN inventory_batches ib ON ib.id=a.source_batch_id WHERE a.order_id=o.id AND ib.branch_id=_branch)) ORDER BY channel,id LIMIT 1000 LOOP
  data:=afyadawa_private.return_source(record.channel,record.id);
  BEGIN PERFORM afyadawa_private.require_return_access(_business,data,record.branch,false); EXCEPTION WHEN insufficient_privilege THEN CONTINUE; END;
  sources:=sources||jsonb_build_array(data);
 END LOOP;
 FOR record IN SELECT r.* FROM afyadawa_private.sales_returns r WHERE _business IN(r.seller_id,r.buyer_id) AND (_branch IS NULL OR r.seller_id=_business AND r.seller_branch=_branch OR r.buyer_id=_business AND r.buyer_branch=_branch) AND r.created_at>=_starts_at AND r.created_at<_ends_at ORDER BY r.created_at DESC LIMIT 1000 LOOP
  data:=afyadawa_private.return_source(record.channel,record.source_id);
  BEGIN PERFORM afyadawa_private.require_return_access(_business,data,record.seller_branch,false); EXCEPTION WHEN insufficient_privilege THEN CONTINUE; END;
  entry:=to_jsonb(record)-'request' ||jsonb_build_object('source_number',data->>'number','source_at',data->>'at','customer',data->>'customer','seller_name',data->>'seller_name','product_name',(SELECT name FROM products WHERE id=record.product_id),'bought_quantity',(SELECT x->'quantity' FROM jsonb_array_elements(data->'items') x WHERE x->>'id'=record.item_id::text),'refund_paid',coalesce((SELECT sum(amount) FROM afyadawa_private.sales_return_refunds WHERE return_id=record.id),0),'events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at) FROM afyadawa_private.sales_return_events e WHERE return_id=record.id),'[]'),'can_review',record.seller_id=_business AND can_reconcile_shift(_business,record.seller_branch));
  returns:=returns||jsonb_build_array(entry);
 END LOOP;
 -- Only linked source documents are returnable. Unlinked document drafts remain in Documents.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'number',d.doc_number,'source_id',coalesce(d.source_sale_id,d.source_order_id),'channel',CASE WHEN d.source_sale_id IS NULL THEN 'wholesale' ELSE 'pos' END,'customer',d.customer->>'name','at',d.created_at,'created_by',coalesce(p.full_name,'Recorded employee')) ORDER BY d.created_at DESC),'[]') INTO notes FROM business_documents d LEFT JOIN profiles p ON p.id=d.created_by WHERE d.pharmacy_id=_business AND d.doc_type='delivery_note' AND d.created_at>=_starts_at AND d.created_at<_ends_at AND EXISTS(SELECT 1 FROM jsonb_array_elements(sources) x WHERE x->>'id'=coalesce(d.source_sale_id,d.source_order_id)::text);
 -- Wholesale delivery notes use the existing DN-<order number> document identity.
 -- Include these fulfillment documents even when no separate manual document was saved.
 SELECT notes||coalesce(jsonb_agg(jsonb_build_object('id','order:'||(x->>'id'),'number','DN-'||(x->>'number'),'source_id',x->>'id','channel','wholesale','customer',x->>'customer','at',x->>'at','created_by',x->>'created_by')),'[]') INTO notes
 FROM jsonb_array_elements(sources) x WHERE x->>'channel'='wholesale' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(notes) n WHERE n->>'source_id'=x->>'id');
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN jsonb_build_object('sources',sources,'returns',returns,'delivery_notes',notes,'limit',1000);
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

REVOKE ALL ON FUNCTION afyadawa_private.return_credit(text,uuid),afyadawa_private.return_source(text,uuid),afyadawa_private.require_return_access(uuid,jsonb,uuid,boolean) FROM PUBLIC;
-- Credits lower receivables without rewriting the original issued invoice or paid history.
DO $$ DECLARE d text;needle text; BEGIN
 SELECT pg_get_functiondef('afyadawa_private.manual_balance(uuid,boolean)'::regprocedure) INTO d;
 needle:='d.total-coalesce';IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review return credit balance integration'; END IF;
 EXECUTE replace(d,needle,'d.total-afyadawa_private.return_credit(''wholesale'',o.id)-coalesce');
 SELECT pg_get_functiondef('public.record_supplier_invoice_payment(uuid,numeric,text,text,timestamptz,uuid)'::regprocedure) INTO d;
 needle:='balance:=d.total-coalesce';IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review return credit payment integration'; END IF;
 EXECUTE replace(d,needle,'balance:=d.total-afyadawa_private.return_credit(''wholesale'',o.id)-coalesce');
 SELECT pg_get_functiondef('public.supplier_sales_snapshot(uuid,uuid)'::regprocedure) INTO d;
 needle:='''invoice'',to_jsonb(d)';IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review return snapshot integration'; END IF;
 EXECUTE replace(d,needle,'''credited'',afyadawa_private.return_credit(''wholesale'',o.id),'||needle);
 SELECT pg_get_functiondef('public.supplier_sale_order_summary(uuid)'::regprocedure) INTO d;
 EXECUTE replace(d,needle,'''credited'',afyadawa_private.return_credit(''wholesale'',o.id),'||needle);
 SELECT pg_get_functiondef('public.supplier_customer_snapshot(uuid)'::regprocedure) INTO d;
 EXECUTE replace(d,'d.total-coalesce','d.total-afyadawa_private.return_credit(''wholesale'',o.id)-coalesce');
END $$;
REVOKE ALL ON FUNCTION public.request_sales_return(uuid,text,uuid,uuid,uuid,integer,text,uuid),public.update_sales_return(uuid,uuid,text,text),public.record_sales_return_refund(uuid,uuid,numeric,text,text,uuid),public.sales_return_workspace(uuid,uuid,timestamptz,timestamptz) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name' IN ('record_supplier_invoice_payment','supplier_sales_snapshot','supplier_sale_order_summary','supplier_customer_snapshot') THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef((f->>'signature')::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('request_sales_return','update_sales_return','record_sales_return_refund','sales_return_workspace'))) WHERE singleton;
