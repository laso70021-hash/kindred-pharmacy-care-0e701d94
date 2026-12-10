-- Supplier-owned upstream purchasing. Platform-linked orders retain their shared
-- procurement/wholesale lifecycle; external vendors never become tenant accounts.
CREATE TABLE afyadawa_private.purchasing_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies,
 branch_id uuid NOT NULL REFERENCES public.branches, supplier_id uuid NOT NULL REFERENCES public.suppliers,
 number text NOT NULL UNIQUE, status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','pending','approved','partial','received','rejected','cancelled')),
 category text NOT NULL CHECK(category IN ('retail','wholesale')), tax_rate numeric(5,2) NOT NULL CHECK(tax_rate BETWEEN 0 AND 100),
 note text NOT NULL DEFAULT '', revision integer NOT NULL DEFAULT 1, created_by uuid NOT NULL REFERENCES auth.users,
 reviewed_by uuid REFERENCES auth.users, review_note text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE afyadawa_private.purchasing_lines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES afyadawa_private.purchasing_orders,
 product_id uuid NOT NULL REFERENCES public.products, quantity integer NOT NULL CHECK(quantity>0),
 unit_cost numeric(14,2) NOT NULL CHECK(unit_cost>=0), UNIQUE(order_id,product_id)
);
CREATE TABLE afyadawa_private.purchasing_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies,
 branch_id uuid NOT NULL REFERENCES public.branches, supplier_id uuid NOT NULL REFERENCES public.suppliers,
 order_id uuid REFERENCES afyadawa_private.purchasing_orders, number text NOT NULL UNIQUE, invoice text NOT NULL,
 received_date date NOT NULL, category text NOT NULL CHECK(category IN ('retail','wholesale')),
 tax_rate numeric(5,2) NOT NULL CHECK(tax_rate BETWEEN 0 AND 100), status text NOT NULL DEFAULT 'posted' CHECK(status IN ('posted','reversed')),
 note text NOT NULL DEFAULT '', created_by uuid NOT NULL REFERENCES auth.users, created_at timestamptz NOT NULL DEFAULT now(),
 reversed_by uuid REFERENCES auth.users, reversal_note text
);
CREATE UNIQUE INDEX purchasing_invoice_once ON afyadawa_private.purchasing_receipts(pharmacy_id,supplier_id,lower(trim(invoice))) WHERE status='posted';
CREATE TABLE afyadawa_private.purchasing_receipt_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), receipt_id uuid NOT NULL REFERENCES afyadawa_private.purchasing_receipts,
 line_id uuid REFERENCES afyadawa_private.purchasing_lines, product_id uuid NOT NULL REFERENCES public.products,
 batch_id uuid NOT NULL UNIQUE REFERENCES public.inventory_batches, quantity integer NOT NULL CHECK(quantity>0),
 unit_cost numeric(14,2) NOT NULL CHECK(unit_cost>=0), selling_price numeric(14,2) NOT NULL CHECK(selling_price>0)
);
CREATE TABLE afyadawa_private.purchasing_returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES public.pharmacies,
 branch_id uuid NOT NULL REFERENCES public.branches, item_id uuid NOT NULL REFERENCES afyadawa_private.purchasing_receipt_items,
 number text NOT NULL UNIQUE, quantity integer NOT NULL CHECK(quantity>0), credit numeric(14,2) NOT NULL CHECK(credit>=0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','cancelled')),
 reason text NOT NULL, requested_by uuid NOT NULL REFERENCES auth.users, reviewed_by uuid REFERENCES auth.users,
 review_note text, created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz
);
CREATE TABLE afyadawa_private.purchasing_refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), return_id uuid NOT NULL REFERENCES afyadawa_private.purchasing_returns,
 amount numeric(14,2) NOT NULL CHECK(amount>0), method text NOT NULL, reference text NOT NULL,
 created_by uuid NOT NULL REFERENCES auth.users, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE afyadawa_private.purchasing_requests (
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies, request_id uuid NOT NULL, fingerprint text NOT NULL,
 result uuid NOT NULL, PRIMARY KEY(pharmacy_id,request_id)
);
CREATE INDEX purchasing_orders_scope ON afyadawa_private.purchasing_orders(pharmacy_id,branch_id,created_at);
CREATE INDEX purchasing_receipts_scope ON afyadawa_private.purchasing_receipts(pharmacy_id,branch_id,created_at);
CREATE INDEX purchasing_returns_scope ON afyadawa_private.purchasing_returns(pharmacy_id,branch_id,created_at);
DO $$ DECLARE t text;BEGIN
 FOREACH t IN ARRAY ARRAY['purchasing_orders','purchasing_lines','purchasing_receipts','purchasing_receipt_items','purchasing_returns','purchasing_refunds','purchasing_requests'] LOOP
  EXECUTE format('ALTER TABLE afyadawa_private.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON afyadawa_private.%I FROM PUBLIC',t);
 END LOOP;
END $$;

CREATE FUNCTION afyadawa_private.require_purchasing(_business uuid,_branch uuid,_permission text,_write boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type='supplier') OR NOT(user_belongs_to_pharmacy(_business) OR is_platform_admin()) THEN RAISE EXCEPTION 'Supplier purchasing access denied' USING ERRCODE='42501'; END IF;
 IF _branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_business AND is_active) OR NOT can_access_branch(_business,_branch) THEN RAISE EXCEPTION 'Choose an authorized active warehouse' USING ERRCODE='42501'; END IF;
 PERFORM require_business_permission(_business,_branch,_permission,_write);
 PERFORM require_business_permission(_business,_branch,'prices.buying',false);
 IF _write AND NOT pharmacy_is_current(_business) THEN RAISE EXCEPTION 'A current subscription is required' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.require_purchasing(uuid,uuid,text,boolean) FROM PUBLIC;

CREATE FUNCTION afyadawa_private.purchasing_order_state(_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE afyadawa_private.purchasing_orders o SET status=CASE
 WHEN NOT EXISTS(SELECT 1 FROM afyadawa_private.purchasing_lines l WHERE l.order_id=o.id AND l.quantity>coalesce((SELECT sum(i.quantity) FROM afyadawa_private.purchasing_receipt_items i JOIN afyadawa_private.purchasing_receipts r ON r.id=i.receipt_id WHERE i.line_id=l.id AND r.status='posted'),0)) THEN 'received'
 WHEN EXISTS(SELECT 1 FROM afyadawa_private.purchasing_receipts r WHERE r.order_id=o.id AND r.status='posted') THEN 'partial' ELSE 'approved' END,
 revision=revision+1 WHERE o.id=_id;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.purchasing_order_state(uuid) FROM PUBLIC;

CREATE FUNCTION public.supplier_purchasing_action(_business uuid,_branch uuid,_action text,_payload jsonb,_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');fingerprint text;cached record;result uuid;vendor uuid;
 o afyadawa_private.purchasing_orders;r afyadawa_private.purchasing_receipts;ret afyadawa_private.purchasing_returns;
 li afyadawa_private.purchasing_lines;ri afyadawa_private.purchasing_receipt_items;ib inventory_batches;prod products;
 x jsonb;qty integer;cost numeric;sell numeric;tax numeric;cat text;bn text;expiry date;received date;used integer;total numeric;reference text;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM afyadawa_private.require_purchasing(_business,_branch,'procurement.manage',true);
 IF _request IS NULL OR jsonb_typeof(_payload) IS DISTINCT FROM 'object' OR octet_length(_payload::text)>100000 THEN RAISE EXCEPTION 'Invalid purchase request'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('supplier-purchasing:'||_business::text,0));
 fingerprint:=md5(jsonb_build_object('branch',_branch,'action',_action,'payload',_payload)::text);
 SELECT * INTO cached FROM afyadawa_private.purchasing_requests WHERE pharmacy_id=_business AND request_id=_request;
 IF FOUND THEN
  IF cached.fingerprint<>fingerprint THEN RAISE EXCEPTION 'Retry differs from the original purchase action'; END IF;
  PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN cached.result;
 END IF;
 IF _action='save_order' THEN
  vendor:=try_uuid(_payload->>'supplier_id');
  IF NOT EXISTS(SELECT 1 FROM suppliers WHERE id=vendor AND pharmacy_id=_business AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Choose a supplier contact owned by your business'; END IF;
  cat:=_payload->>'category';tax:=(_payload->>'tax_rate')::numeric;
  IF cat NOT IN ('retail','wholesale') OR cat IS NULL OR tax IS NULL OR tax NOT BETWEEN 0 AND 100 OR jsonb_typeof(_payload->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Choose products, price category and a valid VAT rate'; END IF;
  IF nullif(_payload->>'id','') IS NOT NULL THEN
   SELECT * INTO o FROM afyadawa_private.purchasing_orders WHERE id=try_uuid(_payload->>'id') AND pharmacy_id=_business AND branch_id=_branch FOR UPDATE;
   IF o.id IS NULL OR o.status<>'draft' OR o.revision IS DISTINCT FROM (_payload->>'revision')::integer THEN RAISE EXCEPTION 'Only the current draft can be edited'; END IF;
   DELETE FROM afyadawa_private.purchasing_lines WHERE order_id=o.id;
   UPDATE afyadawa_private.purchasing_orders SET supplier_id=vendor,category=cat,tax_rate=tax,note=left(coalesce(_payload->>'note',''),2000),revision=revision+1 WHERE id=o.id;result:=o.id;
  ELSE
   result:=gen_random_uuid();
   INSERT INTO afyadawa_private.purchasing_orders(id,pharmacy_id,branch_id,supplier_id,number,category,tax_rate,note,created_by) VALUES(result,_business,_branch,vendor,'PO-'||to_char(now(),'YYMMDD')||'-'||upper(substr(result::text,1,8)),cat,tax,left(coalesce(_payload->>'note',''),2000),auth.uid());
  END IF;
  FOR x IN SELECT value FROM jsonb_array_elements(_payload->'items') LOOP
   IF coalesce(x->>'quantity','')!~'^[1-9][0-9]{0,5}$' THEN RAISE EXCEPTION 'Enter whole positive quantities'; END IF;
   SELECT * INTO prod FROM products WHERE id=try_uuid(x->>'product_id') AND pharmacy_id=_business AND is_active IS NOT FALSE;
   cost:=(x->>'unit_cost')::numeric;IF prod.id IS NULL OR cost IS NULL OR cost<0 OR cost>9999999999 THEN RAISE EXCEPTION 'Choose your own products and valid purchase prices'; END IF;
   INSERT INTO afyadawa_private.purchasing_lines(order_id,product_id,quantity,unit_cost) VALUES(result,prod.id,(x->>'quantity')::integer,cost);
  END LOOP;
 ELSIF _action IN ('submit_order','approve_order','reject_order','cancel_order') THEN
  SELECT * INTO o FROM afyadawa_private.purchasing_orders WHERE id=try_uuid(_payload->>'id') AND pharmacy_id=_business AND branch_id=_branch FOR UPDATE;
  IF o.id IS NULL OR o.revision IS DISTINCT FROM (_payload->>'revision')::integer THEN RAISE EXCEPTION 'Purchase order changed; reload before continuing'; END IF;
  result:=o.id;
  IF _action='submit_order' THEN
   IF o.status<>'draft' THEN RAISE EXCEPTION 'Only drafts can be submitted'; END IF;
   UPDATE afyadawa_private.purchasing_orders SET status=CASE WHEN is_pharmacy_owner(_business) OR is_platform_admin() THEN 'approved' ELSE 'pending' END,reviewed_by=CASE WHEN is_pharmacy_owner(_business) OR is_platform_admin() THEN auth.uid() ELSE NULL END,revision=revision+1 WHERE id=o.id;
  ELSIF _action IN ('approve_order','reject_order') THEN
   IF NOT _can_approve_procurement(_business,_branch,coalesce((SELECT sum(quantity*unit_cost)*(1+o.tax_rate/100) FROM afyadawa_private.purchasing_lines WHERE order_id=o.id),ret.credit,(SELECT sum(i.quantity*i.unit_cost)*(1+r.tax_rate/100) FROM afyadawa_private.purchasing_receipt_items i WHERE i.receipt_id=r.id),0)) THEN RAISE EXCEPTION 'Authorized purchase approver and amount limit required' USING ERRCODE='42501'; END IF;
   IF o.status<>'pending' OR (o.created_by=auth.uid() AND NOT is_pharmacy_owner(_business) AND NOT is_platform_admin()) THEN RAISE EXCEPTION 'Independent purchase approval required'; END IF;
   IF _action='reject_order' AND length(trim(coalesce(_payload->>'note','')))<3 THEN RAISE EXCEPTION 'Add a rejection reason'; END IF;
   UPDATE afyadawa_private.purchasing_orders SET status=CASE WHEN _action='approve_order' THEN 'approved' ELSE 'rejected' END,reviewed_by=auth.uid(),review_note=left(_payload->>'note',2000),revision=revision+1 WHERE id=o.id;
  ELSE
   IF o.status NOT IN ('draft','pending','approved') OR EXISTS(SELECT 1 FROM afyadawa_private.purchasing_receipts WHERE order_id=o.id) THEN RAISE EXCEPTION 'Received orders cannot be cancelled'; END IF;
   IF length(trim(coalesce(_payload->>'note','')))<3 THEN RAISE EXCEPTION 'Add a cancellation reason'; END IF;
   UPDATE afyadawa_private.purchasing_orders SET status='cancelled',review_note=left(_payload->>'note',2000),revision=revision+1 WHERE id=o.id;
  END IF;
 ELSIF _action='receive' THEN
  PERFORM require_business_permission(_business,_branch,'inventory.receive',true);
  PERFORM require_business_permission(_business,_branch,'prices.selling',false);
  IF jsonb_typeof(_payload->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 500 OR length(trim(coalesce(_payload->>'invoice',''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invoice number and received products are required'; END IF;
  vendor:=try_uuid(_payload->>'supplier_id');cat:=_payload->>'category';tax:=(_payload->>'tax_rate')::numeric;received:=(_payload->>'received_date')::date;
  IF received IS NULL OR received>current_date OR received<current_date-3650 OR cat IS NULL OR cat NOT IN ('retail','wholesale') OR tax IS NULL OR tax NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Check receiving date, category and VAT'; END IF;
  IF NOT EXISTS(SELECT 1 FROM suppliers WHERE id=vendor AND pharmacy_id=_business AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Choose your own active supplier contact'; END IF;
  IF nullif(_payload->>'order_id','') IS NOT NULL THEN
   SELECT * INTO o FROM afyadawa_private.purchasing_orders WHERE id=try_uuid(_payload->>'order_id') AND pharmacy_id=_business AND branch_id=_branch AND supplier_id=vendor FOR UPDATE;
   IF o.id IS NULL OR o.status NOT IN ('approved','partial') THEN RAISE EXCEPTION 'Receive only an approved order for this supplier and warehouse'; END IF;
   IF tax<>o.tax_rate OR cat<>o.category THEN RAISE EXCEPTION 'Use the approved order VAT and price category'; END IF;
  END IF;
  result:=gen_random_uuid();
  INSERT INTO afyadawa_private.purchasing_receipts(id,pharmacy_id,branch_id,supplier_id,order_id,number,invoice,received_date,category,tax_rate,note,created_by) VALUES(result,_business,_branch,vendor,o.id,'GRN-'||to_char(now(),'YYMMDD')||'-'||upper(substr(result::text,1,8)),trim(_payload->>'invoice'),received,cat,tax,left(coalesce(_payload->>'note',''),2000),auth.uid());
  FOR x IN SELECT value FROM jsonb_array_elements(_payload->'items') LOOP
   IF coalesce(x->>'quantity','')!~'^[1-9][0-9]{0,5}$' THEN RAISE EXCEPTION 'Received quantities must be whole positive numbers'; END IF;
   qty:=(x->>'quantity')::integer;cost:=(x->>'unit_cost')::numeric;sell:=(x->>'selling_price')::numeric;bn:=trim(x->>'batch_number');expiry:=(x->>'expiry_date')::date;
   SELECT * INTO prod FROM products WHERE id=try_uuid(x->>'product_id') AND pharmacy_id=_business AND is_active IS NOT FALSE FOR UPDATE;
   IF prod.id IS NULL OR cost IS NULL OR cost<0 OR cost>9999999999 OR sell IS NULL OR sell<=0 OR sell>9999999999 OR coalesce(length(bn),0) NOT BETWEEN 1 AND 100 OR expiry IS NULL OR expiry<greatest(received,current_date) THEN RAISE EXCEPTION 'Check product, batch, expiry and purchase/selling prices'; END IF;
   IF (cat='retail' AND sell IS DISTINCT FROM prod.selling_price) OR (cat='wholesale' AND sell IS DISTINCT FROM coalesce(prod.wholesale_price,prod.selling_price)) THEN PERFORM require_business_permission(_business,_branch,'products.edit',true); END IF;
   li:=NULL;
   IF o.id IS NOT NULL THEN
    SELECT * INTO li FROM afyadawa_private.purchasing_lines WHERE id=try_uuid(x->>'line_id') AND order_id=o.id AND product_id=prod.id FOR UPDATE;
    SELECT coalesce(sum(i.quantity),0) INTO used FROM afyadawa_private.purchasing_receipt_items i JOIN afyadawa_private.purchasing_receipts rr ON rr.id=i.receipt_id WHERE i.line_id=li.id AND rr.status='posted';
    IF li.id IS NULL OR qty>li.quantity-used OR cost<>li.unit_cost THEN RAISE EXCEPTION 'Received quantity or price exceeds the approved purchase order'; END IF;
   END IF;
   INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,expiry_date,quantity,cost_per_unit,received_date) VALUES(_business,_branch,prod.id,bn,expiry,qty,cost,received) RETURNING * INTO ib;
   INSERT INTO afyadawa_private.purchasing_receipt_items(receipt_id,line_id,product_id,batch_id,quantity,unit_cost,selling_price) VALUES(result,li.id,prod.id,ib.id,qty,cost,sell);
   UPDATE products SET cost_price=cost,selling_price=CASE WHEN cat='retail' THEN sell ELSE selling_price END,wholesale_price=CASE WHEN cat='wholesale' THEN sell ELSE wholesale_price END WHERE id=prod.id;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(_business,prod.id,ib.id,'stock_in',qty,result,'Supplier purchase receipt',auth.uid());
  END LOOP;
  IF o.id IS NOT NULL THEN PERFORM afyadawa_private.purchasing_order_state(o.id); END IF;
 ELSIF _action='reverse_receipt' THEN
  PERFORM require_business_permission(_business,_branch,'inventory.receive',true);IF NOT _can_approve_procurement(_business,_branch,coalesce((SELECT sum(quantity*unit_cost)*(1+o.tax_rate/100) FROM afyadawa_private.purchasing_lines WHERE order_id=o.id),ret.credit,(SELECT sum(i.quantity*i.unit_cost)*(1+r.tax_rate/100) FROM afyadawa_private.purchasing_receipt_items i WHERE i.receipt_id=r.id),0)) THEN RAISE EXCEPTION 'Authorized purchase approver and amount limit required' USING ERRCODE='42501'; END IF;
  SELECT * INTO r FROM afyadawa_private.purchasing_receipts WHERE id=try_uuid(_payload->>'id') AND pharmacy_id=_business AND branch_id=_branch FOR UPDATE;
  IF r.id IS NULL OR r.status<>'posted' THEN RAISE EXCEPTION 'Choose a posted receipt'; END IF;
  IF length(trim(coalesce(_payload->>'note','')))<3 THEN RAISE EXCEPTION 'Add a correction reason'; END IF;
  IF EXISTS(SELECT 1 FROM afyadawa_private.purchasing_returns rt JOIN afyadawa_private.purchasing_receipt_items i ON i.id=rt.item_id WHERE i.receipt_id=r.id AND rt.status IN ('pending','approved')) THEN RAISE EXCEPTION 'Resolve purchase returns before correcting this receipt'; END IF;
  FOR ri IN SELECT * FROM afyadawa_private.purchasing_receipt_items WHERE receipt_id=r.id ORDER BY batch_id LOOP
   SELECT * INTO ib FROM inventory_batches WHERE id=ri.batch_id FOR UPDATE;
   IF ib.quantity<>ri.quantity OR afyadawa_private.continuity_batch_available(ib.id,ib.quantity)<>ri.quantity OR EXISTS(SELECT 1 FROM stock_movements WHERE batch_id=ib.id AND reference_id IS DISTINCT FROM r.id) THEN RAISE EXCEPTION 'Receipt stock has been used, moved or reserved; use a stock/return review instead'; END IF;
   UPDATE inventory_batches SET quantity=0 WHERE id=ib.id;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(_business,ri.product_id,ib.id,'adjustment',-ri.quantity,r.id,'Purchase receipt reversal: '||left(_payload->>'note',500),auth.uid());
  END LOOP;
  UPDATE afyadawa_private.purchasing_receipts SET status='reversed',reversed_by=auth.uid(),reversal_note=left(_payload->>'note',2000) WHERE id=r.id;
  IF r.order_id IS NOT NULL THEN PERFORM afyadawa_private.purchasing_order_state(r.order_id); END IF;result:=r.id;
 ELSIF _action='request_return' THEN
  SELECT i.* INTO ri FROM afyadawa_private.purchasing_receipt_items i JOIN afyadawa_private.purchasing_receipts rr ON rr.id=i.receipt_id WHERE i.id=try_uuid(_payload->>'item_id') AND rr.pharmacy_id=_business AND rr.branch_id=_branch AND rr.status='posted' FOR UPDATE OF i;
  IF ri.id IS NULL OR coalesce(_payload->>'quantity','')!~'^[1-9][0-9]{0,5}$' OR length(trim(coalesce(_payload->>'reason','')))<3 THEN RAISE EXCEPTION 'Choose received goods, quantity and a return reason'; END IF;
  qty:=(_payload->>'quantity')::integer;
  SELECT coalesce(sum(quantity),0) INTO used FROM afyadawa_private.purchasing_returns WHERE item_id=ri.id AND status IN ('pending','approved');
  SELECT * INTO ib FROM inventory_batches WHERE id=ri.batch_id FOR UPDATE;
  IF qty>ri.quantity-used OR qty>afyadawa_private.continuity_batch_available(ib.id,ib.quantity) THEN RAISE EXCEPTION 'Return quantity exceeds the unreturned stock available from this receipt'; END IF;
  SELECT * INTO r FROM afyadawa_private.purchasing_receipts WHERE id=ri.receipt_id;
  result:=gen_random_uuid();
  INSERT INTO afyadawa_private.purchasing_returns(id,pharmacy_id,branch_id,item_id,number,quantity,credit,reason,requested_by) VALUES(result,_business,_branch,ri.id,'PR-'||to_char(now(),'YYMMDD')||'-'||upper(substr(result::text,1,8)),qty,round(qty*ri.unit_cost*(1+r.tax_rate/100),2),left(_payload->>'reason',2000),auth.uid());
 ELSIF _action IN ('approve_return','reject_return','cancel_return','record_refund') THEN
  SELECT * INTO ret FROM afyadawa_private.purchasing_returns WHERE id=try_uuid(_payload->>'id') AND pharmacy_id=_business AND branch_id=_branch FOR UPDATE;
  IF ret.id IS NULL THEN RAISE EXCEPTION 'Purchase return unavailable'; END IF;result:=ret.id;
  IF _action='record_refund' THEN
   PERFORM require_business_permission(_business,_branch,'finance.reconcile',true);
   cost:=(_payload->>'amount')::numeric;reference:=trim(_payload->>'reference');
   IF ret.status<>'approved' OR cost IS NULL OR cost<=0 OR cost>ret.credit-coalesce((SELECT sum(amount) FROM afyadawa_private.purchasing_refunds WHERE return_id=ret.id),0) OR length(coalesce(reference,'')) NOT BETWEEN 1 AND 200 OR _payload->>'method' IS NULL OR _payload->>'method' NOT IN ('cash','bank','mpesa','airtel','mixx','card') THEN RAISE EXCEPTION 'Check approved credit, refund amount, method and reference'; END IF;
   INSERT INTO afyadawa_private.purchasing_refunds(return_id,amount,method,reference,created_by) VALUES(ret.id,cost,_payload->>'method',reference,auth.uid());
  ELSE
   IF ret.status<>'pending' THEN RAISE EXCEPTION 'Only pending returns can be reviewed'; END IF;
   IF _action='cancel_return' THEN
    IF ret.requested_by<>auth.uid() AND NOT is_pharmacy_owner(_business) AND NOT is_platform_admin() THEN RAISE EXCEPTION 'Only the requester or owner may withdraw a return' USING ERRCODE='42501'; END IF;
   ELSE
    IF NOT _can_approve_procurement(_business,_branch,coalesce((SELECT sum(quantity*unit_cost)*(1+o.tax_rate/100) FROM afyadawa_private.purchasing_lines WHERE order_id=o.id),ret.credit,(SELECT sum(i.quantity*i.unit_cost)*(1+r.tax_rate/100) FROM afyadawa_private.purchasing_receipt_items i WHERE i.receipt_id=r.id),0)) THEN RAISE EXCEPTION 'Authorized purchase approver and amount limit required' USING ERRCODE='42501'; END IF;
    IF ret.requested_by=auth.uid() AND NOT is_pharmacy_owner(_business) AND NOT is_platform_admin() THEN RAISE EXCEPTION 'Independent return approval required'; END IF;
   END IF;
   IF length(trim(coalesce(_payload->>'note','')))<3 THEN RAISE EXCEPTION 'Add a return review or dispatch reference'; END IF;
   IF _action='approve_return' THEN
    PERFORM require_business_permission(_business,_branch,'inventory.receive',true);
    SELECT * INTO ri FROM afyadawa_private.purchasing_receipt_items WHERE id=ret.item_id;
    SELECT * INTO ib FROM inventory_batches WHERE id=ri.batch_id FOR UPDATE;
    IF ret.quantity>afyadawa_private.continuity_batch_available(ib.id,ib.quantity) THEN RAISE EXCEPTION 'Not enough unreserved stock remains to send back'; END IF;
    UPDATE inventory_batches SET quantity=quantity-ret.quantity WHERE id=ib.id;
    INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) VALUES(_business,ri.product_id,ib.id,'return',-ret.quantity,ret.id,'Purchase return sent: '||left(_payload->>'note',500),auth.uid());
   END IF;
   UPDATE afyadawa_private.purchasing_returns SET status=CASE _action WHEN 'approve_return' THEN 'approved' WHEN 'reject_return' THEN 'rejected' ELSE 'cancelled' END,reviewed_by=auth.uid(),reviewed_at=now(),review_note=left(_payload->>'note',2000) WHERE id=ret.id;
  END IF;
 ELSE RAISE EXCEPTION 'Unknown purchasing action'; END IF;
 INSERT INTO afyadawa_private.purchasing_requests VALUES(_business,_request,fingerprint,result);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_business,auth.uid(),'purchasing_'||_action,'supplier_purchase',result::text,jsonb_build_object('branch_id',_branch,'request_id',_request));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE FUNCTION public.supplier_purchasing_snapshot(_business uuid,_branch uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');answer jsonb;BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);PERFORM afyadawa_private.require_purchasing(_business,_branch,'procurement.view',false);PERFORM require_business_permission(_business,_branch,'prices.selling',false);
 answer:=jsonb_build_object(
 'suppliers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'active',is_active IS NOT FALSE) ORDER BY name),'[]') FROM suppliers WHERE pharmacy_id=_business),
 'products',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'sku',sku,'cost',coalesce(cost_price,0),'retail',selling_price,'wholesale',coalesce(wholesale_price,selling_price)) ORDER BY name),'[]') FROM products WHERE pharmacy_id=_business AND is_active IS NOT FALSE),
 'orders',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC),'[]') FROM (SELECT o.*,s.name supplier,coalesce(pr.full_name,'Recorded employee') created_by_name,(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.name),'[]') FROM (SELECT l.*,p.name,coalesce((SELECT sum(i.quantity) FROM afyadawa_private.purchasing_receipt_items i JOIN afyadawa_private.purchasing_receipts r ON r.id=i.receipt_id WHERE i.line_id=l.id AND r.status='posted'),0) received FROM afyadawa_private.purchasing_lines l JOIN products p ON p.id=l.product_id WHERE l.order_id=o.id) x) items FROM afyadawa_private.purchasing_orders o JOIN suppliers s ON s.id=o.supplier_id LEFT JOIN profiles pr ON pr.id=o.created_by WHERE o.pharmacy_id=_business AND o.branch_id=_branch) t),
 'receipts',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC),'[]') FROM (SELECT r.*,s.name supplier,coalesce(pr.full_name,'Recorded employee') created_by_name,o.number order_number,(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.name),'[]') FROM (SELECT i.*,p.name,b.batch_number,b.expiry_date,afyadawa_private.continuity_batch_available(b.id,b.quantity) available,coalesce((SELECT sum(rt.quantity) FROM afyadawa_private.purchasing_returns rt WHERE rt.item_id=i.id AND rt.status IN ('pending','approved')),0) returned FROM afyadawa_private.purchasing_receipt_items i JOIN products p ON p.id=i.product_id JOIN inventory_batches b ON b.id=i.batch_id WHERE i.receipt_id=r.id) x) items FROM afyadawa_private.purchasing_receipts r JOIN suppliers s ON s.id=r.supplier_id LEFT JOIN profiles pr ON pr.id=r.created_by LEFT JOIN afyadawa_private.purchasing_orders o ON o.id=r.order_id WHERE r.pharmacy_id=_business AND r.branch_id=_branch) t),
 'returns',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC),'[]') FROM (SELECT rt.*,p.name product_name,i.quantity bought_quantity,r.number receipt_number,r.invoice,r.received_date,s.name supplier,coalesce((SELECT sum(amount) FROM afyadawa_private.purchasing_refunds WHERE return_id=rt.id),0) refund_paid,coalesce((SELECT jsonb_agg(jsonb_build_object('amount',amount,'method',method,'reference',reference,'at',created_at) ORDER BY created_at) FROM afyadawa_private.purchasing_refunds WHERE return_id=rt.id),'[]') refunds FROM afyadawa_private.purchasing_returns rt JOIN afyadawa_private.purchasing_receipt_items i ON i.id=rt.item_id JOIN afyadawa_private.purchasing_receipts r ON r.id=i.receipt_id JOIN suppliers s ON s.id=r.supplier_id JOIN products p ON p.id=i.product_id WHERE rt.pharmacy_id=_business AND rt.branch_id=_branch) t));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_purchasing_snapshot(uuid,uuid),public.supplier_purchasing_action(uuid,uuid,text,jsonb,uuid) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_purchasing_snapshot','supplier_purchasing_action'))) WHERE singleton;
