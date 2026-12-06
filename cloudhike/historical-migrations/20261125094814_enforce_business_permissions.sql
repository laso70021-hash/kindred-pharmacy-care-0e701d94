-- Actual grants, not role display names, determine database authorization.
CREATE FUNCTION public.require_business_permission(_pharmacy uuid,_branch uuid,_permission text,_write boolean DEFAULT true) RETURNS void LANGUAGE plpgsql STABLE SET search_path=public AS $$
BEGIN IF NOT coalesce(public.has_business_permission(_pharmacy,_branch,_permission,_write),false) THEN RAISE EXCEPTION 'Access denied: %',_permission USING ERRCODE='42501'; END IF; END $$;
REVOKE ALL ON FUNCTION public.require_business_permission(uuid,uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.require_business_permission(uuid,uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_access_branch(_pharmacy uuid,_branch uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy) OR EXISTS(
 SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
 AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
 WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END));
$$;

-- Price-safe inventory RPCs. Base-table policies below do not expose private
-- cost fields to staff who can read quantities but cannot read buying prices.
CREATE FUNCTION public.workspace_products(_pharmacy uuid,_branches uuid[] DEFAULT NULL,_catalogue boolean DEFAULT false,_from integer DEFAULT 0,_to integer DEFAULT 999) RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE buying boolean; selling boolean; b uuid;
BEGIN
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _catalogue THEN
  IF NOT has_any_business_permission(_pharmacy,'products.catalogue') THEN RAISE EXCEPTION 'Catalogue access denied'; END IF;
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSIF _branches IS NULL THEN
  PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
  buying:=has_business_permission(_pharmacy,NULL,'prices.buying'); selling:=has_business_permission(_pharmacy,NULL,'prices.selling');
 ELSE
  IF cardinality(_branches)=0 THEN RETURN; END IF;
  buying:=true; selling:=true;
  FOREACH b IN ARRAY _branches LOOP
   PERFORM require_business_permission(_pharmacy,b,'inventory.view',false);
   PERFORM require_business_permission(_pharmacy,b,'products.view',false);
   buying:=buying AND has_business_permission(_pharmacy,b,'prices.buying'); selling:=selling AND has_business_permission(_pharmacy,b,'prices.selling');
  END LOOP;
 END IF;
 RETURN QUERY SELECT to_jsonb(p)||jsonb_build_object('cost_price',CASE WHEN buying THEN p.cost_price ELSE NULL END,'selling_price',CASE WHEN selling THEN p.selling_price ELSE NULL END,'categories',jsonb_build_object('name',c.name))
 FROM products p LEFT JOIN categories c ON c.id=p.category_id AND c.pharmacy_id=p.pharmacy_id
 WHERE p.pharmacy_id=_pharmacy AND (_catalogue OR EXISTS(SELECT 1 FROM inventory_batches ib WHERE ib.product_id=p.id AND ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches)) AND has_business_permission(_pharmacy,ib.branch_id,'inventory.view')))
 ORDER BY p.name,p.id OFFSET _from LIMIT least(_to-_from+1,1000);
END $$;
CREATE FUNCTION public.workspace_batches(_pharmacy uuid,_branches uuid[] DEFAULT NULL,_from integer DEFAULT 0,_to integer DEFAULT 999) RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b uuid;
BEGIN
 IF auth.uid() IS NULL OR _from<0 OR _to<_from OR _to-_from>999 THEN RAISE EXCEPTION 'Invalid inventory request'; END IF;
 IF _branches IS NULL THEN PERFORM require_business_permission(_pharmacy,NULL,'inventory.organization',false);
 ELSE
  IF cardinality(_branches)=0 THEN RETURN; END IF;
  FOREACH b IN ARRAY _branches LOOP PERFORM require_business_permission(_pharmacy,b,'inventory.view',false); END LOOP;
 END IF;
 RETURN QUERY SELECT to_jsonb(ib)||jsonb_build_object('cost_per_unit',CASE WHEN has_business_permission(_pharmacy,ib.branch_id,'prices.buying') THEN ib.cost_per_unit ELSE NULL END,'products',jsonb_build_object('name',p.name,'strength',p.strength,'dosage_form',p.dosage_form,'min_stock_level',p.min_stock_level,'selling_price',CASE WHEN has_business_permission(_pharmacy,ib.branch_id,'prices.selling') THEN p.selling_price ELSE NULL END),'branches',jsonb_build_object('name',br.name))
 FROM inventory_batches ib JOIN products p ON p.id=ib.product_id AND p.pharmacy_id=ib.pharmacy_id JOIN branches br ON br.id=ib.branch_id AND br.pharmacy_id=ib.pharmacy_id
 WHERE ib.pharmacy_id=_pharmacy AND (_branches IS NULL OR ib.branch_id=ANY(_branches)) AND has_business_permission(_pharmacy,ib.branch_id,'inventory.view')
 ORDER BY ib.expiry_date,ib.id OFFSET _from LIMIT least(_to-_from+1,1000);
END $$;
REVOKE ALL ON FUNCTION public.workspace_products(uuid,uuid[],boolean,integer,integer),public.workspace_batches(uuid,uuid[],integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workspace_products(uuid,uuid[],boolean,integer,integer),public.workspace_batches(uuid,uuid[],integer,integer) TO authenticated;

-- Policies are replaced together: permissive FOR ALL policies otherwise widen SELECT.
DO $$ DECLARE p record; BEGIN FOR p IN SELECT tablename,policyname FROM pg_policies WHERE schemaname='public' AND tablename=ANY(ARRAY['products','inventory_batches','sales','sale_items','sale_payments','prescriptions','branches','suppliers','categories','stock_movements','stock_alerts','expenses','purchase_orders','purchase_order_items','wholesale_orders','wholesale_order_items','wholesale_order_events','business_documents','audit_logs','pharmacies']) LOOP EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,p.tablename); END LOOP; END $$;
CREATE POLICY business_read ON public.pharmacies FOR SELECT TO authenticated USING(is_platform_admin() OR user_belongs_to_pharmacy(id));
CREATE POLICY business_update ON public.pharmacies FOR UPDATE TO authenticated USING(has_business_permission(id,NULL,'settings.manage',true)) WITH CHECK(has_business_permission(id,NULL,'settings.manage',true));
CREATE POLICY business_insert ON public.pharmacies FOR INSERT TO authenticated WITH CHECK(is_platform_admin());
CREATE POLICY business_delete ON public.pharmacies FOR DELETE TO authenticated USING(is_platform_admin() AND NOT EXISTS(SELECT 1 FROM branches WHERE pharmacy_id=pharmacies.id) AND NOT EXISTS(SELECT 1 FROM products WHERE pharmacy_id=pharmacies.id) AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=pharmacies.id) AND NOT EXISTS(SELECT 1 FROM sales WHERE pharmacy_id=pharmacies.id));
CREATE POLICY product_private_read ON public.products FOR SELECT TO authenticated USING(
 (has_business_permission(pharmacy_id,NULL,'products.catalogue') AND has_business_permission(pharmacy_id,NULL,'prices.buying') AND has_business_permission(pharmacy_id,NULL,'prices.selling'))
 OR EXISTS(SELECT 1 FROM inventory_batches ib WHERE ib.product_id=products.id AND ib.pharmacy_id=products.pharmacy_id AND has_business_permission(ib.pharmacy_id,ib.branch_id,'products.view') AND has_business_permission(ib.pharmacy_id,ib.branch_id,'prices.buying') AND has_business_permission(ib.pharmacy_id,ib.branch_id,'prices.selling')));
CREATE POLICY product_create ON public.products FOR INSERT TO authenticated WITH CHECK(has_business_permission(pharmacy_id,NULL,'products.create',true));
CREATE POLICY product_update ON public.products FOR UPDATE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'products.edit',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'products.edit',true));
CREATE POLICY product_delete ON public.products FOR DELETE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'products.delete',true));
CREATE POLICY batch_private_read ON public.inventory_batches FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'inventory.view') AND has_business_permission(pharmacy_id,branch_id,'prices.buying'));
CREATE POLICY sales_read ON public.sales FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'sales.history'));
CREATE POLICY sale_items_read ON public.sale_items FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM sales s WHERE s.id=sale_items.sale_id));
CREATE POLICY sale_payments_read ON public.sale_payments FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM sales s WHERE s.id=sale_payments.sale_id));
CREATE POLICY rx_read ON public.prescriptions FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'prescriptions.view'));
CREATE POLICY rx_create ON public.prescriptions FOR INSERT TO authenticated WITH CHECK(created_by=auth.uid() AND status='pending' AND dispensed_by IS NULL AND sale_id IS NULL AND has_business_permission(pharmacy_id,branch_id,'prescriptions.create',true));
CREATE POLICY branches_read ON public.branches FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,id,'branches.view'));
CREATE POLICY branches_create ON public.branches FOR INSERT TO authenticated WITH CHECK(has_business_permission(pharmacy_id,NULL,'branches.create',true));
CREATE POLICY branches_update ON public.branches FOR UPDATE TO authenticated USING(has_business_permission(pharmacy_id,id,'branches.manage',true)) WITH CHECK(has_business_permission(pharmacy_id,id,'branches.manage',true));
CREATE POLICY branches_delete ON public.branches FOR DELETE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'branches.create',true) AND NOT EXISTS(SELECT 1 FROM inventory_batches b WHERE b.branch_id=branches.id) AND NOT EXISTS(SELECT 1 FROM sales s WHERE s.branch_id=branches.id));
CREATE POLICY suppliers_read ON public.suppliers FOR SELECT TO authenticated USING(has_any_business_permission(pharmacy_id,'suppliers.view'));
CREATE POLICY suppliers_create ON public.suppliers FOR INSERT TO authenticated WITH CHECK(has_business_permission(pharmacy_id,NULL,'suppliers.create',true));
CREATE POLICY suppliers_update ON public.suppliers FOR UPDATE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'suppliers.edit',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'suppliers.edit',true));
CREATE POLICY suppliers_delete ON public.suppliers FOR DELETE TO authenticated USING(has_business_permission(pharmacy_id,NULL,'suppliers.edit',true));
CREATE POLICY categories_read ON public.categories FOR SELECT TO authenticated USING(has_any_business_permission(pharmacy_id,'products.view') OR has_any_business_permission(pharmacy_id,'products.catalogue'));
CREATE POLICY categories_write ON public.categories FOR ALL TO authenticated USING(has_business_permission(pharmacy_id,NULL,'products.edit',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'products.edit',true));
CREATE POLICY movements_read ON public.stock_movements FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'inventory.view') OR EXISTS(SELECT 1 FROM inventory_batches b WHERE b.id=stock_movements.batch_id AND b.pharmacy_id=stock_movements.pharmacy_id AND has_business_permission(b.pharmacy_id,b.branch_id,'inventory.view')));
CREATE POLICY alerts_read ON public.stock_alerts FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'inventory.alerts'));
CREATE POLICY alerts_write ON public.stock_alerts FOR ALL TO authenticated USING(has_business_permission(pharmacy_id,NULL,'inventory.alerts',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'inventory.alerts',true));
CREATE POLICY expenses_read ON public.expenses FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'reports.finance'));
CREATE POLICY expenses_write ON public.expenses FOR ALL TO authenticated USING(has_business_permission(pharmacy_id,NULL,'expenses.manage',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'expenses.manage',true));
CREATE POLICY purchase_read ON public.purchase_orders FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'procurement.view'));
CREATE POLICY purchase_write ON public.purchase_orders FOR ALL TO authenticated USING(has_business_permission(pharmacy_id,NULL,'procurement.manage',true)) WITH CHECK(has_business_permission(pharmacy_id,NULL,'procurement.manage',true));
CREATE POLICY purchase_item_read ON public.purchase_order_items FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id));
CREATE POLICY purchase_item_write ON public.purchase_order_items FOR ALL TO authenticated USING(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true))) WITH CHECK(EXISTS(SELECT 1 FROM purchase_orders p WHERE p.id=purchase_order_items.purchase_order_id AND has_business_permission(p.pharmacy_id,NULL,'procurement.manage',true)));
CREATE POLICY wholesale_read ON public.wholesale_orders FOR SELECT TO authenticated USING(has_business_permission(buyer_pharmacy_id,branch_id,'procurement.view') OR has_business_permission(supplier_id,NULL,'procurement.view'));
CREATE POLICY wholesale_items_read ON public.wholesale_order_items FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.id=wholesale_order_items.order_id));
CREATE POLICY wholesale_events_read ON public.wholesale_order_events FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.id=wholesale_order_events.order_id));
CREATE POLICY documents_read ON public.business_documents FOR SELECT TO authenticated USING(CASE WHEN source_sale_id IS NULL THEN has_business_permission(pharmacy_id,NULL,'documents.view') ELSE EXISTS(SELECT 1 FROM sales s WHERE s.id=business_documents.source_sale_id AND s.pharmacy_id=business_documents.pharmacy_id AND has_business_permission(s.pharmacy_id,s.branch_id,'documents.view')) END);
CREATE POLICY audit_private_read ON public.audit_logs FOR SELECT TO authenticated USING(is_platform_admin() OR is_pharmacy_owner(pharmacy_id));
CREATE POLICY audit_admin_insert ON public.audit_logs FOR INSERT TO authenticated WITH CHECK(is_platform_admin() AND user_id=auth.uid());
CREATE OR REPLACE FUNCTION public.create_sale(_pharmacy uuid, _branch uuid, _items jsonb, _method text, _discount numeric, _reference text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _b record; _qty int; _need int; _take int;
  _sub numeric := 0; _disc numeric := greatest(coalesce(_discount,0),0); _stock bigint;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'sales.create',true);PERFORM public.require_business_permission(_pharmacy,_branch,'sales.payments',true);IF coalesce(_discount,0)>0 THEN PERFORM public.require_business_permission(_pharmacy,_branch,'sales.discount',true); END IF;
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier']::user_role[]) THEN
    RAISE EXCEPTION 'You cannot sell for this pharmacy (check your role and subscription)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE) THEN
    RAISE EXCEPTION 'Choose an open branch'; END IF;
  IF NOT coalesce(public.can_access_branch(_pharmacy,_branch),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF; IF _method NOT IN ('cash','mpesa','tigopesa','airtel','card','bank') THEN RAISE EXCEPTION 'Unknown payment method'; END IF;
  IF jsonb_array_length(coalesce(_items,'[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'The cart is empty'; END IF;

  INSERT INTO sales(id, pharmacy_id, branch_id, cashier_id, invoice_number, subtotal, discount, tax, total, payment_status, payment_method)
  VALUES (_id, _pharmacy, _branch, auth.uid(), 'INV-' || to_char(now(),'YYMMDD') || '-' || upper(substr(_id::text,1,5)), 0, 0, 0, 0, 'paid', _method);

  FOR _it IN SELECT * FROM jsonb_array_elements(_items) ORDER BY value->>'product_id' LOOP
    _qty := (_it->>'quantity')::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>'product_id') AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product is not available'; END IF; PERFORM 1 FROM products WHERE id=_p.id FOR UPDATE;
    SELECT public.transfer_available_qty(_p.id,_branch,NULL) INTO _stock;
    IF _qty > _stock THEN RAISE EXCEPTION 'Only % of % left in this branch', _stock, _p.name; END IF;
    _need := _qty;
    FOR _b IN SELECT * FROM inventory_batches WHERE product_id=_p.id AND branch_id=_branch AND quantity>0 AND expiry_date>=current_date
      ORDER BY expiry_date FOR UPDATE LOOP
      EXIT WHEN _need <= 0;
      _take := least(_need, _b.quantity);
      UPDATE inventory_batches SET quantity = quantity - _take, updated_at = now() WHERE id=_b.id;
      INSERT INTO sale_items(sale_id, product_id, batch_id, quantity, unit_price, total_price)
      VALUES (_id, _p.id, _b.id, _take, _p.selling_price, _p.selling_price*_take);
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_pharmacy, _p.id, _b.id, 'sale', -_take, _id, 'Sale', auth.uid());
      _need := _need - _take;
    END LOOP;
    _sub := _sub + _p.selling_price*_qty;
  END LOOP;
  _disc := least(_disc, _sub);
  UPDATE sales SET subtotal=_sub, discount=_disc, total=_sub-_disc WHERE id=_id;
  INSERT INTO sale_payments(sale_id, amount, payment_method, reference_code, paid_at)
  VALUES (_id, _sub-_disc, _method, nullif(trim(_reference),''), now());
  RETURN _id;
END $function$
;

CREATE OR REPLACE FUNCTION public.review_prescription(_id uuid, _decision text, _method text, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _rx record; _sale uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.prescriptions WHERE id=_id),(SELECT branch_id FROM public.prescriptions WHERE id=_id),'prescriptions.dispense',true);
  SELECT * INTO _rx FROM prescriptions WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Prescription not found'; END IF;
  IF NOT public.can_write_pharmacy(_rx.pharmacy_id, ARRAY['manager','pharmacist']::user_role[]) THEN
    RAISE EXCEPTION 'Only a pharmacist or manager can dispense'; END IF;
  IF NOT coalesce(public.can_access_branch(_rx.pharmacy_id,_rx.branch_id),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF _rx.status <> 'pending' THEN RAISE EXCEPTION 'Already handled'; END IF;
  IF _decision = 'reject' THEN
    UPDATE prescriptions SET status='rejected', review_note=_note, dispensed_by=auth.uid(), dispensed_at=now() WHERE id=_id;
    RETURN NULL;
  ELSIF _decision <> 'dispense' THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  IF _rx.branch_id IS NULL THEN RAISE EXCEPTION 'Prescription has no branch'; END IF;
  _sale := public.create_sale(_rx.pharmacy_id, _rx.branch_id, _rx.items, _method, 0, NULL);
  UPDATE sales SET is_prescription_sale = true, prescription_notes = concat_ws(' · ', _rx.patient_name, _rx.prescriber, _rx.notes) WHERE id=_sale;
  UPDATE prescriptions SET status='dispensed', sale_id=_sale, review_note=_note, dispensed_by=auth.uid(), dispensed_at=now() WHERE id=_id;
  RETURN _sale;
END $function$
;

CREATE OR REPLACE FUNCTION public.correct_batch_stock(_pharmacy uuid, _batch uuid, _quantity integer, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b inventory_batches%ROWTYPE; reserved bigint; other_stock bigint;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy),'inventory.adjust',true);
 IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]) THEN RAISE EXCEPTION 'Stock correction is not permitted'; END IF;
 IF _quantity IS NULL OR _quantity<0 OR trim(coalesce(_reason,''))='' THEN RAISE EXCEPTION 'Non-negative quantity and a reason are required'; END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch AND pharmacy_id=_pharmacy;
 IF NOT FOUND OR NOT coalesce(public.can_access_branch(_pharmacy,b.branch_id),false) THEN RAISE EXCEPTION 'Batch access denied'; END IF;
 PERFORM 1 FROM products WHERE id=b.product_id FOR UPDATE;
 SELECT * INTO b FROM inventory_batches WHERE id=_batch FOR UPDATE;
 SELECT coalesce(sum(i.approved_qty),0) INTO reserved FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id WHERE t.pharmacy_id=_pharmacy AND t.from_branch_id=b.branch_id AND t.status='approved' AND i.product_id=b.product_id;
 SELECT coalesce(sum(quantity),0) INTO other_stock FROM inventory_batches WHERE product_id=b.product_id AND branch_id=b.branch_id AND id<>_batch AND expiry_date>=current_date;
 IF b.expiry_date>=current_date AND other_stock+_quantity<reserved THEN RAISE EXCEPTION 'Stock is reserved for an approved transfer'; END IF;
 UPDATE inventory_batches SET quantity=_quantity,updated_at=now() WHERE id=_batch;
 INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by) VALUES(_pharmacy,b.product_id,_batch,'adjustment',_quantity-b.quantity,_reason,auth.uid());
END $function$
;

CREATE OR REPLACE FUNCTION public.place_wholesale_order(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _method text, _reference text, _receipt_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _qty int; _stock bigint; _total numeric := 0;
BEGIN
 PERFORM public.require_business_permission(_buyer,_branch,'procurement.manage',true);
 IF NOT coalesce(public.can_access_branch(_buyer,_branch),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT public.can_write_pharmacy(_buyer, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'You cannot place orders for this pharmacy (check your role and subscription)'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _buyer AND business_type = 'pharmacy') THEN
    RAISE EXCEPTION 'Only pharmacies can order from suppliers'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _supplier AND business_type = 'supplier') OR NOT public.pharmacy_is_current(_supplier) THEN
    RAISE EXCEPTION 'This supplier is not available'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id = _branch AND pharmacy_id = _buyer) THEN
    RAISE EXCEPTION 'Choose one of your branches to receive the stock'; END IF;
  IF coalesce(trim(_reference),'') = '' AND coalesce(_receipt_path,'') = '' THEN
    RAISE EXCEPTION 'Add the payment reference or attach the receipt'; END IF;
  IF _receipt_path IS NOT NULL AND split_part(_receipt_path,'/',1) <> auth.uid()::text THEN
    RAISE EXCEPTION 'Invalid receipt'; END IF;
  IF jsonb_array_length(coalesce(_items,'[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'The order is empty'; END IF;

  INSERT INTO wholesale_orders(id, order_number, buyer_pharmacy_id, supplier_id, branch_id, payment_method, payment_reference, receipt_path, created_by)
  VALUES (_id, 'WO-' || to_char(now(),'YYMMDD') || '-' || upper(substr(_id::text,1,5)), _buyer, _supplier, _branch, _method, nullif(trim(_reference),''), _receipt_path, auth.uid());

  FOR _it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := (_it->>'quantity')::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>'product_id') AND pharmacy_id = _supplier AND is_active IS NOT FALSE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product is no longer available'; END IF;
    SELECT coalesce(sum(quantity),0) INTO _stock FROM inventory_batches WHERE product_id = _p.id AND quantity > 0 AND expiry_date >= current_date;
    IF _qty > _stock THEN RAISE EXCEPTION 'Only % of % in stock', _stock, _p.name; END IF;
    INSERT INTO wholesale_order_items(order_id, supplier_product_id, product_name, quantity, unit_price, total_price)
    VALUES (_id, _p.id, _p.name || coalesce(' ' || nullif(_p.strength,''),''), _qty, _p.selling_price, _p.selling_price * _qty);
    _total := _total + _p.selling_price * _qty;
  END LOOP;
  UPDATE wholesale_orders SET total_amount = _total WHERE id = _id;
  RETURN _id;
END $function$
;

CREATE OR REPLACE FUNCTION public.request_wholesale_quote(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _qty int; _total numeric := 0;
BEGIN
 PERFORM public.require_business_permission(_buyer,_branch,'procurement.manage',true);
 IF NOT coalesce(public.can_access_branch(_buyer,_branch),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT public.can_write_pharmacy(_buyer, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'You cannot request quotes for this pharmacy'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _buyer AND business_type = 'pharmacy') THEN
    RAISE EXCEPTION 'Only pharmacies can request quotes'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pharmacies WHERE id = _supplier AND business_type = 'supplier') OR NOT public.pharmacy_is_current(_supplier) THEN
    RAISE EXCEPTION 'This supplier is not available'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id = _branch AND pharmacy_id = _buyer) THEN
    RAISE EXCEPTION 'Choose one of your branches to receive the stock'; END IF;
  IF jsonb_array_length(coalesce(_items,'[]'::jsonb)) = 0 THEN RAISE EXCEPTION 'The request is empty'; END IF;
  INSERT INTO wholesale_orders(id, order_number, buyer_pharmacy_id, supplier_id, branch_id, status, payment_method, delivery_note, created_by)
  VALUES (_id, 'QR-' || to_char(now(),'YYMMDD') || '-' || upper(substr(_id::text,1,5)), _buyer, _supplier, _branch, 'quote_requested', 'pending', nullif(trim(_note),''), auth.uid());
  FOR _it IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _qty := (_it->>'quantity')::int;
    IF _qty IS NULL OR _qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
    SELECT * INTO _p FROM products WHERE id = public.try_uuid(_it->>'product_id') AND pharmacy_id = _supplier AND is_active IS NOT FALSE;
    IF NOT FOUND THEN RAISE EXCEPTION 'A product is no longer available'; END IF;
    INSERT INTO wholesale_order_items(order_id, supplier_product_id, product_name, quantity, unit_price, total_price)
    VALUES (_id, _p.id, _p.name || coalesce(' ' || nullif(_p.strength,''),''), _qty, _p.selling_price, _p.selling_price * _qty);
    _total := _total + _p.selling_price * _qty;
  END LOOP;
  UPDATE wholesale_orders SET total_amount = _total WHERE id = _id;
  RETURN _id;
END $function$
;

CREATE OR REPLACE FUNCTION public.respond_wholesale_quote(_order uuid, _accept boolean, _method text, _reference text, _receipt_path text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record;
BEGIN
 PERFORM public.require_business_permission((SELECT buyer_pharmacy_id FROM public.wholesale_orders WHERE id=_order),(SELECT branch_id FROM public.wholesale_orders WHERE id=_order),'procurement.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF FOUND AND NOT coalesce(public.can_access_branch(_o.buyer_pharmacy_id,_o.branch_id),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quote not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.buyer_pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the requesting pharmacy can answer this quote'; END IF;
  IF NOT _accept THEN
    IF _o.status NOT IN ('quote_requested','quoted') THEN RAISE EXCEPTION 'This quote is no longer open'; END IF;
    PERFORM set_config('app.order_note', 'Declined by pharmacy', true);
    UPDATE wholesale_orders SET status='cancelled' WHERE id=_order; RETURN;
  END IF;
  IF _o.status <> 'quoted' THEN RAISE EXCEPTION 'Wait for the supplier to send prices'; END IF;
  IF coalesce(trim(_reference),'') = '' AND coalesce(_receipt_path,'') = '' THEN
    RAISE EXCEPTION 'Add the payment reference or attach the receipt'; END IF;
  IF _receipt_path IS NOT NULL AND split_part(_receipt_path,'/',1) <> auth.uid()::text THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
  UPDATE wholesale_orders SET status='payment_submitted', payment_method=_method, payment_reference=nullif(trim(_reference),''), receipt_path=_receipt_path WHERE id=_order;
END $function$
;

CREATE OR REPLACE FUNCTION public.set_wholesale_order_delivery(_order uuid, _contact_name text, _contact_phone text, _address text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record;
BEGIN
 PERFORM public.require_business_permission((SELECT buyer_pharmacy_id FROM public.wholesale_orders WHERE id=_order),(SELECT branch_id FROM public.wholesale_orders WHERE id=_order),'procurement.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order;
  IF NOT FOUND OR NOT public.user_belongs_to_pharmacy(_o.buyer_pharmacy_id) THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF _o.status <> 'payment_submitted' THEN RAISE EXCEPTION 'This order was already reviewed'; END IF;
  IF coalesce(trim(_contact_phone),'') = '' OR coalesce(trim(_address),'') = '' THEN RAISE EXCEPTION 'Add a contact phone and delivery address'; END IF;
  UPDATE wholesale_orders SET contact_name = left(trim(_contact_name),120), contact_phone = left(trim(_contact_phone),40),
    delivery_address = left(trim(_address),300), delivery_note = left(nullif(trim(_note),''),500) WHERE id = _order;
END $function$
;

CREATE OR REPLACE FUNCTION public.receive_wholesale_order(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record; _it record; _sp record; _a record; _bp uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT buyer_pharmacy_id FROM public.wholesale_orders WHERE id=_order),(SELECT branch_id FROM public.wholesale_orders WHERE id=_order),'procurement.receive',true);
  PERFORM set_config('app.wholesale_transfer','on',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF FOUND AND NOT coalesce(public.can_access_branch(_o.buyer_pharmacy_id,_o.branch_id),false) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.buyer_pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the buying pharmacy can receive this order'; END IF;
  IF _o.status NOT IN ('dispatched','in_transit','delivered') THEN RAISE EXCEPTION 'This order has not been dispatched yet'; END IF;
  FOR _it IN SELECT * FROM wholesale_order_items WHERE order_id = _order LOOP
    SELECT * INTO _sp FROM products WHERE id = _it.supplier_product_id;
    _bp := NULL;
    SELECT id INTO _bp FROM products WHERE pharmacy_id = _o.buyer_pharmacy_id
      AND lower(name) = lower(coalesce(_sp.name, _it.product_name)) AND coalesce(lower(strength),'') = coalesce(lower(_sp.strength),'') LIMIT 1;
    IF _bp IS NULL THEN
      INSERT INTO products(pharmacy_id, name, generic_name, dosage_form, strength, cost_price, selling_price, is_prescription_required, image_url, is_active)
      VALUES (_o.buyer_pharmacy_id, coalesce(_sp.name, _it.product_name), _sp.generic_name, _sp.dosage_form, _sp.strength, _it.unit_price,
        round(_it.unit_price * 1.3), coalesce(_sp.is_prescription_required,false), _sp.image_url, true) RETURNING id INTO _bp;
    ELSE
      UPDATE products SET cost_price = _it.unit_price, image_url = coalesce(image_url, _sp.image_url) WHERE id = _bp;
    END IF;
    FOR _a IN SELECT * FROM wholesale_order_allocations WHERE item_id = _it.id LOOP
      WITH nb AS (
        INSERT INTO inventory_batches(pharmacy_id, branch_id, product_id, batch_number, quantity, cost_per_unit, expiry_date, received_date)
        VALUES (_o.buyer_pharmacy_id, _o.branch_id, _bp, _a.batch_number, _a.quantity, _it.unit_price, _a.expiry_date, current_date) RETURNING id)
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      SELECT _o.buyer_pharmacy_id, _bp, nb.id, 'stock_in', _a.quantity, _order, 'Supplier order ' || _o.order_number, auth.uid() FROM nb;
    END LOOP;
  END LOOP;
  PERFORM set_config('app.order_note', coalesce(_note,''), true);
  UPDATE wholesale_orders SET status='completed' WHERE id=_order;
END $function$
;

CREATE OR REPLACE FUNCTION public.review_wholesale_order(_order uuid, _decision text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record; _it record; _b record; _need int; _take int;
BEGIN
 PERFORM public.require_business_permission((SELECT supplier_id FROM public.wholesale_orders WHERE id=_order),NULL,'procurement.manage',true);
  PERFORM set_config('app.wholesale_transfer','on',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.supplier_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the supplier can review this order'; END IF;
  IF NOT coalesce(public.can_access_branch(_o.supplier_id,NULL),false) THEN RAISE EXCEPTION 'Business-wide supplier access required'; END IF;
  IF _o.status <> 'payment_submitted' THEN RAISE EXCEPTION 'This order was already reviewed'; END IF;
  IF _decision = 'reject' THEN
    UPDATE wholesale_orders SET status='rejected', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_order;
    RETURN;
  ELSIF _decision <> 'accept' THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  FOR _it IN SELECT * FROM wholesale_order_items WHERE order_id = _order LOOP
    IF NOT EXISTS (SELECT 1 FROM products WHERE id = _it.supplier_product_id AND pharmacy_id = _o.supplier_id) THEN
      RAISE EXCEPTION '% is no longer in your catalog', _it.product_name; END IF;
    _need := _it.quantity;
    FOR _b IN SELECT * FROM inventory_batches WHERE product_id = _it.supplier_product_id AND quantity > 0 AND expiry_date >= current_date
      ORDER BY expiry_date FOR UPDATE LOOP
      EXIT WHEN _need <= 0;
      _take := least(_need, _b.quantity);
      UPDATE inventory_batches SET quantity = quantity - _take, updated_at = now() WHERE id = _b.id;
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_o.supplier_id, _it.supplier_product_id, _b.id, 'wholesale_out', -_take, _order, 'Order ' || _o.order_number, auth.uid());
      INSERT INTO wholesale_order_allocations(order_id, item_id, batch_number, expiry_date, quantity)
      VALUES (_order, _it.id, _b.batch_number, _b.expiry_date, _take);
      _need := _need - _take;
    END LOOP;
    IF _need > 0 THEN RAISE EXCEPTION 'Not enough stock of % to fill this order', _it.product_name; END IF;
  END LOOP;
  UPDATE wholesale_orders SET status='confirmed', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_order;
END $function$
;

CREATE OR REPLACE FUNCTION public.send_wholesale_quote(_order uuid, _prices jsonb, _note text, _decline boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record; _it record; _price numeric;
BEGIN
 PERFORM public.require_business_permission((SELECT supplier_id FROM public.wholesale_orders WHERE id=_order),NULL,'procurement.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.supplier_id, ARRAY['manager','inventory_manager']::user_role[]) THEN
    RAISE EXCEPTION 'Only the supplier can answer this request'; END IF;
  IF _o.status NOT IN ('quote_requested','quoted') THEN RAISE EXCEPTION 'This request is no longer open'; END IF;
  IF _decline THEN
    UPDATE wholesale_orders SET status='rejected', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now() WHERE id=_order; RETURN;
  END IF;
  FOR _it IN SELECT * FROM wholesale_order_items WHERE order_id = _order LOOP
    _price := coalesce((SELECT (e->>'unit_price')::numeric FROM jsonb_array_elements(coalesce(_prices,'[]')) e WHERE e->>'item_id' = _it.id::text LIMIT 1), _it.unit_price);
    IF _price < 0 THEN RAISE EXCEPTION 'Price cannot be negative'; END IF;
    UPDATE wholesale_order_items SET unit_price = _price, total_price = _price * quantity WHERE id = _it.id;
  END LOOP;
  UPDATE wholesale_orders SET status='quoted', supplier_note=_note, reviewed_by=auth.uid(), reviewed_at=now(),
    total_amount = (SELECT coalesce(sum(total_price),0) FROM wholesale_order_items WHERE order_id=_order) WHERE id=_order;
END $function$
;

CREATE OR REPLACE FUNCTION public.advance_wholesale_order(_order uuid, _status text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record; _next text;
BEGIN
 PERFORM public.require_business_permission((SELECT supplier_id FROM public.wholesale_orders WHERE id=_order),NULL,'deliveries.manage',true);
  SELECT * INTO _o FROM wholesale_orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;
  IF NOT public.can_write_pharmacy(_o.supplier_id, ARRAY['manager','inventory_manager','delivery_rider']::user_role[]) THEN
    RAISE EXCEPTION 'Only the supplier can update this order'; END IF;
  _next := CASE _o.status WHEN 'confirmed' THEN 'preparing' WHEN 'preparing' THEN 'dispatched'
    WHEN 'dispatched' THEN 'in_transit' WHEN 'in_transit' THEN 'delivered' END;
  IF _next IS NULL OR _status <> _next THEN RAISE EXCEPTION 'Order is % — next step is %', _o.status, coalesce(_next, 'none'); END IF;
  PERFORM set_config('app.order_note', coalesce(_note,''), true);
  UPDATE wholesale_orders SET status=_next WHERE id=_order;
END $function$
;

CREATE OR REPLACE FUNCTION public.request_stock_transfer(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text DEFAULT 'normal'::text, _reason text DEFAULT NULL::text, _notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid; _it jsonb; _n int := 0;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',true);
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','inventory_manager','accountant']::user_role[]) THEN RAISE EXCEPTION 'Not allowed to request stock'; END IF;
  IF NOT public.can_access_branch(_pharmacy, _to_branch) THEN RAISE EXCEPTION 'You can only request stock for your own branch'; END IF;
  IF NOT EXISTS (SELECT 1 FROM branches WHERE id=_to_branch AND pharmacy_id=_pharmacy AND coalesce(is_active,true)) THEN RAISE EXCEPTION 'Destination branch not found'; END IF;
  IF _from_branch IS NOT NULL AND (_from_branch=_to_branch OR NOT EXISTS (SELECT 1 FROM branches WHERE id=_from_branch AND pharmacy_id=_pharmacy)) THEN RAISE EXCEPTION 'Choose a different source branch'; END IF;
  IF _priority NOT IN ('low','normal','high','urgent') THEN _priority := 'normal'; END IF;
  INSERT INTO stock_transfers(pharmacy_id, transfer_number, from_branch_id, to_branch_id, priority, reason, notes, requested_by)
  VALUES (_pharmacy, 'TO-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(md5(gen_random_uuid()::text),1,5)), _from_branch, _to_branch, _priority, nullif(trim(_reason),''), nullif(trim(_notes),''), auth.uid())
  RETURNING id INTO _id;
  FOR _it IN SELECT * FROM jsonb_array_elements(coalesce(_items,'[]')) LOOP
    IF NOT EXISTS (SELECT 1 FROM products WHERE id=(_it->>'product_id')::uuid AND pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Unknown product'; END IF;
    IF coalesce((_it->>'quantity')::int,0) <= 0 THEN RAISE EXCEPTION 'Quantities must be above zero'; END IF;
    INSERT INTO stock_transfer_items(transfer_id, product_id, requested_qty) VALUES (_id, (_it->>'product_id')::uuid, (_it->>'quantity')::int);
    _n := _n + 1;
  END LOOP;
  IF _n = 0 THEN RAISE EXCEPTION 'Add at least one product'; END IF;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_id, 'requested', auth.uid(), _reason);
  RETURN _id;
END $function$
;

CREATE OR REPLACE FUNCTION public.review_stock_transfer(_transfer uuid, _decision text, _from_branch uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _t stock_transfers; _i record; _q int; _avail int; _any boolean := false;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),coalesce(_from_branch,(SELECT from_branch_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer)),'inventory.approve_transfer',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Only the owner or a manager can approve transfers'; END IF;
  IF NOT (coalesce(public.can_access_branch(_t.pharmacy_id,_t.to_branch_id),false) OR (_t.from_branch_id IS NOT NULL AND coalesce(public.can_access_branch(_t.pharmacy_id,_t.from_branch_id),false))) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
  IF _t.status <> 'pending' THEN RAISE EXCEPTION 'This request was already reviewed'; END IF;
  IF _decision = 'reject' THEN
    UPDATE stock_transfers SET status='rejected', decision_note=_note, approved_by=auth.uid(), approved_at=now(), updated_at=now() WHERE id=_transfer;
    INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'rejected',auth.uid(),_note);
    RETURN;
  END IF;
  _from_branch := coalesce(_from_branch, _t.from_branch_id);
  IF _from_branch IS NULL OR _from_branch=_t.to_branch_id OR NOT EXISTS (SELECT 1 FROM branches WHERE id=_from_branch AND pharmacy_id=_t.pharmacy_id) THEN RAISE EXCEPTION 'Choose a source branch'; END IF;
  IF NOT public.can_access_branch(_t.pharmacy_id, _from_branch) THEN RAISE EXCEPTION 'Source branch is outside your assigned branches'; END IF;
  FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer ORDER BY i.product_id LOOP
    PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; PERFORM 1 FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_from_branch ORDER BY id FOR UPDATE;
    SELECT (e->>'quantity')::int INTO _q FROM jsonb_array_elements(coalesce(_items,'[]')) e WHERE (e->>'item_id')::uuid=_i.id;
    _q := least(coalesce(_q, _i.requested_qty), _i.requested_qty);
    IF _q < 0 THEN _q := 0; END IF;
    _avail := public.transfer_available_qty(_i.product_id, _from_branch, _transfer);
    IF _q > _avail THEN RAISE EXCEPTION '% has only % available in the source branch', _i.name, greatest(_avail,0); END IF;
    UPDATE stock_transfer_items SET approved_qty=_q WHERE id=_i.id;
    IF _q > 0 THEN _any := true; END IF;
  END LOOP;
  IF NOT _any THEN RAISE EXCEPTION 'Approve at least one quantity, or reject the request'; END IF;
  UPDATE stock_transfers SET status='approved', from_branch_id=_from_branch, decision_note=_note, approved_by=auth.uid(), approved_at=now(), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'approved',auth.uid(),_note);
END $function$
;

CREATE OR REPLACE FUNCTION public.dispatch_stock_transfer(_transfer uuid, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _t stock_transfers; _i record; _b record; _left int; _take int;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT from_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.dispatch',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.from_branch_id) THEN RAISE EXCEPTION 'Not allowed to dispatch from this branch'; END IF;
  IF _t.status <> 'approved' THEN RAISE EXCEPTION 'Only approved transfers can be dispatched'; END IF;
  FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer AND coalesce(approved_qty,0)>0 ORDER BY i.product_id LOOP
    PERFORM 1 FROM products WHERE id=_i.product_id FOR UPDATE; _left := _i.approved_qty;
    FOR _b IN SELECT * FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_t.from_branch_id AND quantity>0 AND expiry_date>=current_date ORDER BY expiry_date, created_at FOR UPDATE LOOP
      EXIT WHEN _left = 0;
      _take := least(_left, _b.quantity);
      UPDATE inventory_batches SET quantity=quantity-_take, updated_at=now() WHERE id=_b.id;
      INSERT INTO stock_transfer_batches(item_id, source_batch_id, batch_number, expiry_date, cost_per_unit, quantity) VALUES (_i.id, _b.id, _b.batch_number, _b.expiry_date, _b.cost_per_unit, _take);
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_t.pharmacy_id, _i.product_id, _b.id, 'transfer_out', -_take, _transfer, 'Transfer '||_t.transfer_number, auth.uid());
      _left := _left - _take;
    END LOOP;
    IF _left > 0 THEN RAISE EXCEPTION 'Not enough unexpired stock of % to dispatch', _i.name; END IF;
    UPDATE stock_transfer_items SET dispatched_qty=_i.approved_qty WHERE id=_i.id;
  END LOOP;
  UPDATE stock_transfers SET status='in_transit', dispatched_by=auth.uid(), dispatched_at=now(), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'dispatched',auth.uid(),_note);
END $function$
;

CREATE OR REPLACE FUNCTION public.receive_stock_transfer(_transfer uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _t stock_transfers; _i record; _b record; _r int; _d int; _left int; _take int; _nb uuid; _short boolean := false; _e jsonb;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.receive',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager','pharmacist','cashier','accountant']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.to_branch_id) THEN RAISE EXCEPTION 'Not allowed to receive at this branch'; END IF;
  IF _t.status <> 'in_transit' THEN RAISE EXCEPTION 'This transfer was already received or is not in transit'; END IF;
  FOR _i IN SELECT * FROM stock_transfer_items WHERE transfer_id=_transfer AND coalesce(dispatched_qty,0)>0 LOOP
    SELECT e INTO _e FROM jsonb_array_elements(coalesce(_items,'[]')) e WHERE (e->>'item_id')::uuid=_i.id;
    _r := coalesce((_e->>'received')::int, _i.dispatched_qty);
    _d := coalesce((_e->>'damaged')::int, 0);
    IF _r < 0 OR _d < 0 OR _r + _d > _i.dispatched_qty THEN RAISE EXCEPTION 'Received plus damaged cannot exceed the dispatched quantity'; END IF;
    IF _r + _d < _i.dispatched_qty OR _d > 0 THEN _short := true; END IF;
    UPDATE stock_transfer_items SET received_qty=_r, damaged_qty=_d, note=nullif(trim(_e->>'note'),'') WHERE id=_i.id;
    _left := _r;
    FOR _b IN SELECT * FROM stock_transfer_batches WHERE item_id=_i.id ORDER BY expiry_date, created_at LOOP
      EXIT WHEN _left = 0;
      _take := least(_left, _b.quantity);
      INSERT INTO inventory_batches(pharmacy_id, branch_id, product_id, batch_number, quantity, cost_per_unit, expiry_date, received_date)
      VALUES (_t.pharmacy_id, _t.to_branch_id, _i.product_id, _b.batch_number, _take, _b.cost_per_unit, _b.expiry_date, current_date) RETURNING id INTO _nb;
      INSERT INTO stock_movements(pharmacy_id, product_id, batch_id, movement_type, quantity, reference_id, notes, created_by)
      VALUES (_t.pharmacy_id, _i.product_id, _nb, 'transfer_in', _take, _transfer, 'Transfer '||_t.transfer_number, auth.uid());
      _left := _left - _take;
    END LOOP;
  END LOOP;
  UPDATE stock_transfers SET status=CASE WHEN _short THEN 'partially_received' ELSE 'received' END, received_by=auth.uid(), received_at=now(), receive_note=_note, updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer, CASE WHEN _short THEN 'received_with_discrepancy' ELSE 'received' END, auth.uid(), _note);
  RETURN CASE WHEN _short THEN 'partially_received' ELSE 'received' END;
END $function$
;

CREATE OR REPLACE FUNCTION public.cancel_stock_transfer(_transfer uuid, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _t stock_transfers;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.stock_transfers WHERE id=_transfer),(SELECT to_branch_id FROM public.stock_transfers WHERE id=_transfer),'inventory.transfer',true);
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF _t.status NOT IN ('pending','approved') THEN RAISE EXCEPTION 'Only transfers not yet dispatched can be cancelled'; END IF;
  IF NOT (_t.requested_by = auth.uid() AND _t.status='pending') AND NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Not allowed to cancel'; END IF;
  UPDATE stock_transfers SET status='cancelled', decision_note=coalesce(_note, decision_note), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'cancelled',auth.uid(),_note);
END $function$
;

CREATE OR REPLACE FUNCTION public.add_employee_membership(_pharmacy uuid, _user uuid, _role user_role, _branch_ids uuid[], _phone text, _job_title text, _employment_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); owner boolean; new_id uuid; b uuid;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,NULL,'staff.invite',true);
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  owner := public.is_pharmacy_owner(_pharmacy) OR public.is_platform_admin() OR public.has_business_permission(_pharmacy,NULL,'staff.roles',true);
  IF NOT owner THEN RAISE EXCEPTION 'Only the owner or a manager can add employees'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  IF NOT (public.is_pharmacy_owner(_pharmacy) OR public.is_platform_admin()) AND EXISTS(SELECT 1 FROM pharmacy_access_roles r CROSS JOIN LATERAL unnest(r.permissions) p WHERE r.pharmacy_id=_pharmacy AND r.code=_role::text AND NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'Cannot delegate broader permissions'; END IF;
 IF _role NOT IN ('manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider') THEN RAISE EXCEPTION 'That role cannot be given to staff'; END IF;
  IF _role = 'manager' AND NOT owner THEN RAISE EXCEPTION 'Only the owner can add managers'; END IF;
  IF _user = uid THEN RAISE EXCEPTION 'You cannot add yourself'; END IF;
  IF EXISTS (SELECT 1 FROM public.pharmacy_memberships WHERE pharmacy_id = _pharmacy AND user_id = _user) THEN RAISE EXCEPTION 'This person is already on your team'; END IF;
  FOREACH b IN ARRAY COALESCE(_branch_ids, '{}') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = b AND pharmacy_id = _pharmacy) THEN RAISE EXCEPTION 'Branch does not belong to this business'; END IF;
  END LOOP;
  INSERT INTO public.pharmacy_memberships(pharmacy_id, user_id, role, branch_id, branch_ids, is_active, phone, job_title, employment_status)
  VALUES (_pharmacy, _user, _role, (_branch_ids)[1], COALESCE(_branch_ids, '{}'), true, NULLIF(trim(_phone),''), NULLIF(trim(_job_title),''), COALESCE(NULLIF(_employment_status,''),'active'))
  RETURNING id INTO new_id;
  INSERT INTO public.audit_logs(pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (_pharmacy, uid, 'employee_created', 'pharmacy_memberships', new_id::text, jsonb_build_object('role', _role, 'employee', _user));
  RETURN new_id;
END $function$
;

CREATE OR REPLACE FUNCTION public.create_business_document(_pharmacy uuid, _type text, _payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE prefix text; n int; items jsonb := '[]'::jsonb; it jsonb; sub numeric := 0; disc numeric; rate numeric; tx numeric; new_id uuid; sale_id uuid; q numeric; p numeric;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM sales WHERE id=public.try_uuid(_payload->>'source_sale_id') AND pharmacy_id=_pharmacy),'documents.manage',true);
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','accountant','inventory_manager']::public.user_role[]) THEN RAISE EXCEPTION 'Not allowed to create documents for this business'; END IF;
  prefix := CASE _type WHEN 'invoice' THEN 'INV' WHEN 'proforma' THEN 'PRO' WHEN 'delivery_note' THEN 'DN' WHEN 'label' THEN 'LBL' ELSE NULL END;
  IF prefix IS NULL THEN RAISE EXCEPTION 'Unknown document type'; END IF;
  sale_id := public.try_uuid(_payload->>'source_sale_id');
  IF sale_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.sales s WHERE s.id = sale_id AND s.pharmacy_id = _pharmacy) THEN RAISE EXCEPTION 'Sale not found'; END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object('name', pr.name, 'description', concat_ws(' ', pr.strength, pr.dosage_form), 'quantity', si.quantity, 'unit_price', si.unit_price, 'barcode', pr.barcode, 'batch', b.batch_number, 'expiry', b.expiry_date)), '[]')
      INTO _payload FROM public.sale_items si JOIN public.products pr ON pr.id = si.product_id LEFT JOIN public.inventory_batches b ON b.id = si.batch_id WHERE si.sale_id = sale_id;
    _payload := jsonb_build_object('items', _payload, 'discount', (SELECT COALESCE(discount,0) FROM public.sales WHERE id = sale_id), 'payment_info', (SELECT 'Paid by ' || COALESCE(payment_method,'cash') || ' · ' || invoice_number FROM public.sales WHERE id = sale_id), 'source_sale_id', sale_id);
  END IF;
  FOR it IN SELECT * FROM jsonb_array_elements(COALESCE(_payload->'items','[]')) LOOP
    q := COALESCE((it->>'quantity')::numeric, 0); p := COALESCE((it->>'unit_price')::numeric, 0);
    IF q <= 0 OR p < 0 OR COALESCE(trim(it->>'name'),'') = '' THEN RAISE EXCEPTION 'Each line needs a name, quantity above 0 and a price'; END IF;
    items := items || jsonb_build_object('name', it->>'name', 'description', it->>'description', 'quantity', q, 'unit_price', p, 'total', round(q*p, 2), 'barcode', it->>'barcode', 'batch', it->>'batch', 'expiry', it->>'expiry');
    sub := sub + round(q*p, 2);
  END LOOP;
  IF jsonb_array_length(items) = 0 THEN RAISE EXCEPTION 'Add at least one line'; END IF;
  disc := LEAST(GREATEST(COALESCE((_payload->>'discount')::numeric, 0), 0), sub);
  rate := LEAST(GREATEST(COALESCE((_payload->>'tax_rate')::numeric, 0), 0), 100);
  tx := round((sub - disc) * rate / 100, 2);
  PERFORM pg_advisory_xact_lock(hashtext(_pharmacy::text || prefix));
  SELECT COALESCE(MAX(NULLIF(regexp_replace(doc_number, '\D', '', 'g'), '')::int), 0) + 1 INTO n FROM public.business_documents WHERE pharmacy_id = _pharmacy AND doc_type = _type;
  INSERT INTO public.business_documents(pharmacy_id, doc_type, doc_number, status, customer, items, subtotal, discount, tax_rate, tax, total, payment_info, delivery_info, notes, source_sale_id, created_by)
  VALUES (_pharmacy, _type, prefix || '-' || lpad(n::text, 6, '0'),
    CASE WHEN _type = 'invoice' AND sale_id IS NOT NULL THEN 'paid' WHEN _type = 'proforma' THEN 'draft' ELSE 'issued' END,
    COALESCE(_payload->'customer', '{}'::jsonb), items, sub, disc, rate, tx, sub - disc + tx,
    _payload->>'payment_info', _payload->>'delivery_info', _payload->>'notes', sale_id, auth.uid())
  RETURNING id INTO new_id;
  INSERT INTO public.business_document_events(document_id, actor_id, action) VALUES (new_id, auth.uid(), 'created');
  RETURN new_id;
END $function$
;

CREATE OR REPLACE FUNCTION public.set_document_status(_id uuid, _status text, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d public.business_documents;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.business_documents WHERE id=_id),(SELECT s.branch_id FROM sales s JOIN business_documents d ON d.source_sale_id=s.id WHERE d.id=_id AND d.pharmacy_id=s.pharmacy_id),'documents.manage',true);
  SELECT * INTO d FROM public.business_documents WHERE id = _id FOR UPDATE;
  IF d.id IS NULL THEN RAISE EXCEPTION 'Document not found'; END IF;
  IF NOT public.can_write_pharmacy(d.pharmacy_id, ARRAY['manager','pharmacist','cashier','accountant','inventory_manager']::public.user_role[]) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _status NOT IN ('draft','issued','sent','paid','delivered','cancelled') THEN RAISE EXCEPTION 'Unknown status'; END IF;
  UPDATE public.business_documents SET status = _status, updated_at = now() WHERE id = _id;
  INSERT INTO public.business_document_events(document_id, actor_id, action, note) VALUES (_id, auth.uid(), 'status:' || _status, _note);
END $function$
;

CREATE OR REPLACE FUNCTION public.shift_summary(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.employee_shifts; r jsonb; uid uuid := auth.uid();
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.view',false);
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF NOT (s.user_id = uid OR s.handover_to = uid OR public.is_pharmacy_owner(s.pharmacy_id)
          OR public.has_pharmacy_role(s.pharmacy_id, ARRAY['manager','accountant']::public.user_role[]) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Not allowed'; END IF;
  WITH sl AS (SELECT * FROM public.sales WHERE shift_id = s.id),
  pm AS (SELECT lower(p.payment_method) m, sum(p.amount) a FROM public.sale_payments p JOIN sl ON sl.id = p.sale_id GROUP BY 1),
  cm AS (SELECT kind, sum(amount) a FROM public.shift_cash_movements WHERE shift_id = s.id GROUP BY 1)
  SELECT jsonb_build_object(
    'sales_count', (SELECT count(*) FROM sl),
    'gross', COALESCE((SELECT sum(subtotal) FROM sl), 0),
    'discounts', COALESCE((SELECT sum(COALESCE(discount,0)) FROM sl), 0),
    'net', COALESCE((SELECT sum(total) FROM sl), 0),
    'cash', COALESCE((SELECT sum(a) FROM pm WHERE m = 'cash'), 0),
    'mobile', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel')), 0),
    'card', COALESCE((SELECT sum(a) FROM pm WHERE m = 'card'), 0),
    'bank', COALESCE((SELECT sum(a) FROM pm WHERE m IN ('bank','bank_transfer')), 0),
    'other', COALESCE((SELECT sum(a) FROM pm WHERE m NOT IN ('cash','mobile','mobile_money','mpesa','m-pesa','tigopesa','airtel','card','bank','bank_transfer')), 0),
    'refunds', COALESCE((SELECT a FROM cm WHERE kind = 'refund'), 0),
    'paid_outs', COALESCE((SELECT a FROM cm WHERE kind = 'paid_out'), 0),
    'drops', COALESCE((SELECT a FROM cm WHERE kind = 'drop'), 0),
    'opening_cash', s.opening_cash
  ) INTO r;
  r := r || jsonb_build_object('expected_cash',
     (r->>'opening_cash')::numeric + (r->>'cash')::numeric - (r->>'refunds')::numeric - (r->>'paid_outs')::numeric - (r->>'drops')::numeric);
  RETURN r;
END $function$
;

CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.employee_shifts; e timestamptz; r jsonb;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.view',false);
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF s.user_id <> auth.uid() AND NOT public.can_write_pharmacy(s.pharmacy_id, ARRAY['manager']::public.user_role[]) AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Not allowed'; END IF;
  e := COALESCE(s.ended_at, now());
  SELECT jsonb_build_object(
    'sales', (SELECT count(*) FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e),
    'revenue', (SELECT COALESCE(sum(total),0) FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e),
    'by_method', COALESCE((SELECT jsonb_object_agg(m, amt) FROM (SELECT COALESCE(payment_method,'cash') m, sum(total) amt FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e GROUP BY 1) x), '{}'::jsonb),
    'rx', (SELECT count(*) FROM public.prescriptions WHERE pharmacy_id = s.pharmacy_id AND dispensed_by = s.user_id AND dispensed_at BETWEEN s.started_at AND e),
    'stock', (SELECT count(*) FROM public.stock_movements WHERE pharmacy_id = s.pharmacy_id AND created_by = s.user_id AND created_at BETWEEN s.started_at AND e)
  ) INTO r;
  RETURN r;
END $function$
;

CREATE OR REPLACE FUNCTION public.start_shift(_pharmacy uuid, _branch uuid, _minutes integer, _opening_cash numeric, _drawer text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); new_id uuid; t timestamptz := now();
BEGIN
 PERFORM public.require_business_permission(_pharmacy,_branch,'shifts.view',true);
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  IF _branch IS NOT NULL AND NOT public.can_access_branch(_pharmacy, _branch) THEN RAISE EXCEPTION 'No access to this branch'; END IF;
  IF COALESCE(_opening_cash, 0) < 0 THEN RAISE EXCEPTION 'Opening cash cannot be negative'; END IF;
  IF EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND handover_to = uid AND accepted_at IS NULL AND status = 'transferred') THEN
    RAISE EXCEPTION 'You have a pending handover — accept it first'; END IF;
  IF _drawer IS NOT NULL AND trim(_drawer) <> '' AND EXISTS (SELECT 1 FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND ended_at IS NULL AND lower(drawer_label) = lower(trim(_drawer)) AND COALESCE(branch_id::text,'') = COALESCE(_branch::text,'')) THEN
    RAISE EXCEPTION 'That cash drawer is already in use'; END IF;
  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, opening_cash, drawer_label)
    VALUES (_pharmacy, _branch, uid, t, GREATEST(COALESCE(_minutes, 480), 30), COALESCE(_opening_cash, 0), NULLIF(trim(_drawer), ''))
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'You already have an open shift'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, _pharmacy, uid, 'start', _minutes, 'Opening cash ' || COALESCE(_opening_cash,0));
  RETURN new_id;
END $function$
;

CREATE OR REPLACE FUNCTION public.review_shift(_shift uuid, _decision text, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.manage',true);
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF NOT (public.is_pharmacy_owner(s.pharmacy_id) OR public.has_pharmacy_role(s.pharmacy_id, ARRAY['manager']::public.user_role[]) OR public.is_platform_admin()) THEN
    RAISE EXCEPTION 'Only owners or managers can review shifts'; END IF;
  IF s.user_id = uid AND NOT public.is_pharmacy_owner(s.pharmacy_id) THEN RAISE EXCEPTION 'You cannot review your own shift'; END IF;
  IF s.ended_at IS NULL THEN RAISE EXCEPTION 'Shift is still open'; END IF;
  IF _decision NOT IN ('approved','flagged','explanation_requested') THEN RAISE EXCEPTION 'Unknown decision'; END IF;
  IF _decision <> 'approved' AND COALESCE(trim(_note),'') = '' THEN RAISE EXCEPTION 'Add a review note'; END IF;
  UPDATE public.employee_shifts SET review_status = _decision, review_note = NULLIF(trim(_note),''), reviewed_by = uid, reviewed_at = now(), updated_at = now() WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'review_' || _decision, _note);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, CASE WHEN _decision = 'approved' THEN 'success' ELSE 'warning' END,
    'Shift ' || COALESCE(s.shift_number,'') || ' ' || replace(_decision,'_',' '), _note, NULL);
END $function$
;

CREATE OR REPLACE FUNCTION public.platform_demand_trends(_supplier uuid)
 RETURNS TABLE(product text, strength text, units_90d bigint, units_30d bigint, units_prev_30d bigint, pharmacies bigint, your_stock bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 PERFORM public.require_business_permission(_supplier,NULL,'reports.view',false);
 IF NOT public.pharmacy_has_plan_feature(_supplier,'forecasting') THEN RAISE EXCEPTION 'Market demand forecasting requires an eligible plan and current subscription'; END IF;
 RETURN QUERY SELECT * FROM public.platform_demand_trends_internal(_supplier);
END $function$
;

CREATE OR REPLACE FUNCTION public.save_business_entry(_pharmacy uuid, _module text, _row jsonb, _id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_product uuid; v_branch uuid; v_category uuid; v_supplier uuid; v_branches uuid[]:='{}'; v text; v_image text; v_quantity int; v_batch uuid; v_expiry date; v_received date; v_cost numeric;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,CASE WHEN _module='batches' THEN (SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_row->>'branch_code')) LIMIT 1) ELSE NULL END,CASE _module WHEN 'products' THEN CASE WHEN _id IS NULL THEN 'products.create' ELSE 'products.edit' END WHEN 'batches' THEN 'inventory.receive' WHEN 'branches' THEN CASE WHEN _id IS NULL THEN 'branches.create' ELSE 'branches.manage' END WHEN 'staff' THEN 'staff.invite' WHEN 'settings' THEN 'settings.manage' WHEN 'suppliers' THEN CASE WHEN _id IS NULL THEN 'suppliers.create' ELSE 'suppliers.edit' END ELSE 'products.edit' END,true);
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF _module IN ('staff','settings') THEN
  IF NOT public.has_business_permission(_pharmacy,NULL,CASE WHEN _module='staff' THEN 'staff.invite' ELSE 'settings.manage' END,true) THEN RAISE EXCEPTION 'Only the owner or administrator can manage staff and business settings'; END IF;
 ELSIF _module='branches' THEN
  IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Branch management is not permitted'; END IF;
 ELSE
  IF NOT public.can_write_pharmacy(_pharmacy,ARRAY['manager','inventory_manager','pharmacist']::user_role[]) THEN RAISE EXCEPTION 'Stock management is not permitted'; END IF;
 END IF;

 IF _module='products' THEN
  v_image := nullif(btrim(_row->>'image_url'),'');
  IF v_image IS NOT NULL THEN
   IF left(v_image,length(_pharmacy::text)+1) <> _pharmacy::text||'/'
      OR v_image !~ '^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)+$'
      OR v_image ~ '(^|/)\.{1,2}(/|$)' THEN
    RAISE EXCEPTION 'image_url must be a product-images path inside this pharmacy folder';
   END IF;
  END IF;
  IF btrim(coalesce(_row->>'name',''))='' OR nullif(btrim(_row->>'selling_price'),'') IS NULL THEN RAISE EXCEPTION 'Product name and selling price are required'; END IF;
  IF nullif(btrim(_row->>'quantity'),'') IS NULL THEN v_quantity:=0;
  ELSE
   IF btrim(_row->>'quantity') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Opening stock quantity must be a non-negative whole number'; END IF;
   v_quantity:=btrim(_row->>'quantity')::int;
  END IF;
  IF _id IS NOT NULL AND v_quantity>0 THEN RAISE EXCEPTION 'Use batch receipt to add stock to an existing product'; END IF;
  IF v_quantity>0 THEN
   IF nullif(btrim(_row->>'branch_code'),'') IS NULL OR nullif(btrim(_row->>'batch_number'),'') IS NULL OR nullif(btrim(_row->>'expiry_date'),'') IS NULL THEN RAISE EXCEPTION 'Opening stock requires branch_code, batch_number and expiry_date'; END IF;
   IF (SELECT count(*) FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(btrim(_row->>'branch_code')) AND is_active IS TRUE)<>1 THEN RAISE EXCEPTION 'Unknown, ambiguous or closed branch_code'; END IF;
   SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(btrim(_row->>'branch_code')) AND is_active IS TRUE FOR SHARE;
   IF NOT coalesce(public.can_access_branch(_pharmacy,v_branch),false) THEN RAISE EXCEPTION 'Branch access is not permitted'; END IF;
   v_expiry:=btrim(_row->>'expiry_date')::date;
   v_received:=coalesce(nullif(btrim(_row->>'received_date'),'')::date,current_date);
   IF v_expiry<v_received THEN RAISE EXCEPTION 'Expiry date must not be before received date'; END IF;
   v_cost:=coalesce(nullif(btrim(_row->>'cost_per_unit'),'')::numeric,nullif(btrim(_row->>'cost_price'),'')::numeric,0);
   IF v_cost<0 OR v_cost::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid opening stock cost_per_unit'; END IF;
  END IF;
  IF nullif(_row->>'category_name','') IS NOT NULL THEN
   SELECT id INTO v_category FROM categories WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'category_name');
   IF v_category IS NULL OR (SELECT count(*) FROM categories WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'category_name'))<>1 THEN RAISE EXCEPTION 'Unknown or ambiguous category_name'; END IF;
  END IF;
  IF nullif(_row->>'supplier_name','') IS NOT NULL THEN
   SELECT id INTO v_supplier FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'supplier_name');
   IF v_supplier IS NULL OR (SELECT count(*) FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'supplier_name'))<>1 THEN RAISE EXCEPTION 'Unknown or ambiguous supplier_name'; END IF;
  END IF;
  IF _id IS NULL THEN
   INSERT INTO products(pharmacy_id,name,generic_name,brand_name,description,sku,barcode,dosage_form,strength,unit_of_measurement,packaging,cost_price,selling_price,min_stock_level,is_prescription_required,category_id,supplier_id,is_active,image_url)
   VALUES(_pharmacy,_row->>'name',_row->>'generic_name',_row->>'brand_name',_row->>'description',nullif(_row->>'sku',''),_row->>'barcode',_row->>'dosage_form',_row->>'strength',_row->>'unit_of_measurement',_row->>'packaging',coalesce(nullif(_row->>'cost_price','')::numeric,0),(_row->>'selling_price')::numeric,coalesce(nullif(_row->>'min_stock_level','')::integer,0),coalesce(nullif(_row->>'is_prescription_required','')::boolean,false),v_category,v_supplier,coalesce(nullif(_row->>'is_active','')::boolean,true),v_image) RETURNING id INTO v_id;
  ELSE
   UPDATE products SET name=_row->>'name',generic_name=_row->>'generic_name',brand_name=_row->>'brand_name',description=_row->>'description',sku=nullif(_row->>'sku',''),barcode=_row->>'barcode',dosage_form=_row->>'dosage_form',strength=_row->>'strength',unit_of_measurement=_row->>'unit_of_measurement',packaging=_row->>'packaging',cost_price=coalesce(nullif(_row->>'cost_price','')::numeric,0),selling_price=(_row->>'selling_price')::numeric,min_stock_level=coalesce(nullif(_row->>'min_stock_level','')::int,0),is_prescription_required=coalesce(nullif(_row->>'is_prescription_required','')::boolean,false),category_id=v_category,supplier_id=v_supplier,is_active=coalesce(nullif(_row->>'is_active','')::boolean,true),image_url=coalesce(v_image,image_url),updated_at=now() WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
  IF v_quantity>0 THEN
   INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,manufacturing_date,expiry_date,received_date)
   VALUES(_pharmacy,v_id,v_branch,btrim(_row->>'batch_number'),v_quantity,v_cost,nullif(btrim(_row->>'manufacturing_date'),'')::date,v_expiry,v_received) RETURNING id INTO v_batch;
   INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by)
   VALUES(_pharmacy,v_id,v_batch,'stock_in',v_quantity,'Opening stock / product creation',auth.uid());
  END IF;
 ELSIF _module='batches' THEN
  SELECT id INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND lower(sku)=lower(_row->>'product_sku');
  SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(_row->>'branch_code') AND is_active IS NOT FALSE;
  IF v_product IS NULL THEN RAISE EXCEPTION 'Unknown product_sku'; END IF;
  IF v_branch IS NULL THEN RAISE EXCEPTION 'Unknown or closed branch_code'; END IF;
  IF _id IS NOT NULL THEN RAISE EXCEPTION 'Use audited stock correction to change quantities'; END IF;
  IF EXISTS(SELECT 1 FROM inventory_batches WHERE pharmacy_id=_pharmacy AND product_id=v_product AND branch_id=v_branch AND lower(batch_number)=lower(_row->>'batch_number')) THEN RAISE EXCEPTION 'Batch already exists; use stock correction'; END IF;
  IF coalesce((_row->>'quantity')::int,0)<=0 THEN RAISE EXCEPTION 'Opening stock quantity must be greater than zero'; END IF;
  INSERT INTO inventory_batches(pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,manufacturing_date,expiry_date,received_date) VALUES(_pharmacy,v_product,v_branch,_row->>'batch_number',(_row->>'quantity')::int,coalesce(nullif(_row->>'cost_per_unit','')::numeric,0),nullif(_row->>'manufacturing_date','')::date,(_row->>'expiry_date')::date,coalesce(nullif(_row->>'received_date','')::date,current_date)) RETURNING id INTO v_id;
  INSERT INTO stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,notes,created_by) VALUES(_pharmacy,v_product,v_id,'stock_in',(_row->>'quantity')::int,'Opening stock / batch receipt',auth.uid());
 ELSIF _module='branches' THEN
  IF _id IS NULL THEN
   INSERT INTO branches(pharmacy_id,name,code,address,phone,is_main,is_active,manager_id) VALUES(_pharmacy,_row->>'name',nullif(_row->>'code',''),_row->>'address',_row->>'phone',false,coalesce(nullif(_row->>'is_active','')::boolean,true),nullif(_row->>'manager_id','')::uuid) RETURNING id INTO v_id;
  ELSE
   UPDATE branches SET name=_row->>'name',code=nullif(_row->>'code',''),address=_row->>'address',phone=_row->>'phone',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true),manager_id=nullif(_row->>'manager_id','')::uuid,updated_at=now() WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
  IF coalesce(nullif(_row->>'is_main','')::boolean,false) THEN
   UPDATE branches SET is_main=false WHERE pharmacy_id=_pharmacy AND id<>v_id;
   UPDATE branches SET is_main=true,is_active=true WHERE id=v_id;
  END IF;
 ELSIF _module='suppliers' THEN
  IF trim(coalesce(_row->>'name',''))='' THEN RAISE EXCEPTION 'Supplier name is required'; END IF;
  IF EXISTS(SELECT 1 FROM suppliers WHERE pharmacy_id=_pharmacy AND lower(name)=lower(_row->>'name') AND id IS DISTINCT FROM _id) THEN RAISE EXCEPTION 'Duplicate supplier name'; END IF;
  IF _id IS NULL THEN
   INSERT INTO suppliers(pharmacy_id,name,contact_name,email,phone,address,tax_id,is_active) VALUES(_pharmacy,_row->>'name',_row->>'contact_name',_row->>'email',_row->>'phone',_row->>'address',_row->>'tax_id',coalesce(nullif(_row->>'is_active','')::boolean,true)) RETURNING id INTO v_id;
  ELSE
   UPDATE suppliers SET name=_row->>'name',contact_name=_row->>'contact_name',email=_row->>'email',phone=_row->>'phone',address=_row->>'address',tax_id=_row->>'tax_id',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true) WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
 ELSIF _module='categories' THEN
  IF trim(coalesce(_row->>'name',''))='' OR trim(coalesce(_row->>'slug',''))='' THEN RAISE EXCEPTION 'Category name and slug are required'; END IF;
  IF _id IS NULL THEN
   INSERT INTO categories(pharmacy_id,name,slug,description,is_active) VALUES(_pharmacy,_row->>'name',_row->>'slug',_row->>'description',coalesce(nullif(_row->>'is_active','')::boolean,true)) RETURNING id INTO v_id;
  ELSE
   UPDATE categories SET name=_row->>'name',slug=_row->>'slug',description=_row->>'description',is_active=coalesce(nullif(_row->>'is_active','')::boolean,true) WHERE id=_id AND pharmacy_id=_pharmacy RETURNING id INTO v_id;
  END IF;
 ELSIF _module='staff' THEN
  IF _id IS NOT NULL THEN RAISE EXCEPTION 'Use staff management to update joined staff'; END IF;
  IF nullif(_row->>'branch_codes','') IS NOT NULL THEN
   FOR v IN SELECT trim(x) FROM unnest(string_to_array(_row->>'branch_codes',';')) x LOOP
    SELECT id INTO v_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(v);
    IF v_branch IS NULL THEN RAISE EXCEPTION 'Unknown branch code: %',v; END IF;
    v_branches:=array_append(v_branches,v_branch);
   END LOOP;
  END IF;
  INSERT INTO pharmacy_invites(pharmacy_id,email,full_name,phone,staff_id,job_title,role,employment_status,branch_id,branch_ids,invited_by) VALUES(_pharmacy,lower(trim(_row->>'email')),_row->>'full_name',_row->>'phone',_row->>'staff_id',_row->>'job_title',(_row->>'role')::user_role,coalesce(nullif(_row->>'employment_status',''),'active'),CASE WHEN cardinality(v_branches)=1 THEN v_branches[1] ELSE NULL END,v_branches,auth.uid()) RETURNING id INTO v_id;
 ELSIF _module='settings' THEN
  UPDATE pharmacies SET name=_row->>'name',registration_number=_row->>'registration_number',tax_number=_row->>'tax_number',email=_row->>'email',phone=_row->>'phone',address=_row->>'address',city=_row->>'city',country=_row->>'country',owner_name=_row->>'owner_name',updated_at=now() WHERE id=_pharmacy RETURNING id INTO v_id;
 ELSE RAISE EXCEPTION 'Unsupported entry module';
 END IF;
 IF v_id IS NULL THEN RAISE EXCEPTION 'Record not found in this business'; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(_pharmacy,auth.uid(),CASE WHEN _id IS NULL THEN 'created' ELSE 'updated' END,_module,v_id::text);
 RETURN v_id;
END $function$
;

CREATE OR REPLACE FUNCTION public.import_business_rows(_pharmacy uuid, _module text, _rows jsonb, _fingerprint text, _file_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r jsonb; n int:=0; message text;
BEGIN
 IF NOT public.has_any_business_permission(_pharmacy,CASE _module WHEN 'products' THEN 'products.import' WHEN 'batches' THEN 'inventory.receive' WHEN 'branches' THEN 'branches.create' WHEN 'staff' THEN 'staff.invite' WHEN 'suppliers' THEN 'suppliers.create' ELSE 'products.edit' END,true) THEN RAISE EXCEPTION 'Import permission denied'; END IF;
 IF NOT public.can_write_pharmacy(_pharmacy,CASE WHEN _module='staff' THEN ARRAY[]::user_role[] WHEN _module='branches' THEN ARRAY['manager']::user_role[] ELSE ARRAY['manager','inventory_manager','pharmacist']::user_role[] END) THEN RAISE EXCEPTION 'Import is not permitted'; END IF;
 IF _module NOT IN ('products','batches','branches','suppliers','categories','staff') THEN RAISE EXCEPTION 'Unsupported import module'; END IF;
 IF _rows IS NULL OR jsonb_typeof(_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Import between 1 and 5000 rows at a time'; END IF;
 IF jsonb_array_length(_rows)<1 OR jsonb_array_length(_rows)>5000 THEN RAISE EXCEPTION 'Import between 1 and 5000 rows at a time'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||_module||_fingerprint,0));
 IF EXISTS(SELECT 1 FROM import_history WHERE pharmacy_id=_pharmacy AND module=_module AND fingerprint=_fingerprint) THEN RAISE EXCEPTION 'This file was already processed; review import history before retrying'; END IF;
 BEGIN
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
   n:=n+1;
   IF jsonb_typeof(r) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Each import row must be an object'; END IF;
   PERFORM public.save_business_entry(_pharmacy,_module,r,NULL);
  END LOOP;
 EXCEPTION WHEN OTHERS THEN
  GET STACKED DIAGNOSTICS message=MESSAGE_TEXT;
  INSERT INTO import_history(pharmacy_id,created_by,module,fingerprint,file_name,failed_count,status,error_message) VALUES(_pharmacy,auth.uid(),_module,_fingerprint,left(_file_name,200),jsonb_array_length(_rows),'failed','Row '||n||': '||message);
  RETURN jsonb_build_object('status','failed','successful_count',0,'failed_count',jsonb_array_length(_rows),'error','Row '||n||': '||message);
 END;
 INSERT INTO import_history(pharmacy_id,created_by,module,fingerprint,file_name,successful_count,status) VALUES(_pharmacy,auth.uid(),_module,_fingerprint,left(_file_name,200),n,'completed');
 RETURN jsonb_build_object('status','completed','successful_count',n,'failed_count',0);
END $function$
;

CREATE OR REPLACE FUNCTION public.update_staff_details(_pharmacy uuid, _membership uuid, _row jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE ids uuid[]:='{}'; b uuid; code text; BEGIN PERFORM public.require_business_permission(_pharmacy,NULL,'staff.roles',true); IF NOT has_business_permission(_pharmacy,NULL,'staff.roles',true) THEN RAISE EXCEPTION 'Owner or admin required'; END IF; FOR code IN SELECT trim(x) FROM unnest(string_to_array(nullif(_row->>'branch_codes',''),';')) x LOOP SELECT id INTO b FROM branches WHERE pharmacy_id=_pharmacy AND lower(branches.code)=lower(code); IF b IS NULL THEN RAISE EXCEPTION 'Unknown branch code'; END IF; ids:=array_append(ids,b); END LOOP; UPDATE pharmacy_memberships SET phone=_row->>'phone',staff_id=_row->>'staff_id',job_title=_row->>'job_title',role=(_row->>'role')::user_role,employment_status=_row->>'employment_status',branch_ids=ids,branch_id=CASE WHEN cardinality(ids)=1 THEN ids[1] ELSE NULL END WHERE id=_membership AND pharmacy_id=_pharmacy; IF NOT FOUND THEN RAISE EXCEPTION 'Staff not found'; END IF; END $function$
;
CREATE OR REPLACE FUNCTION public.inventory_reservations(_pharmacy uuid, _branches uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(product_id uuid, branch_id uuid, quantity bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF _branches IS NULL THEN PERFORM public.require_business_permission(_pharmacy,NULL,'inventory.organization',false);
 ELSIF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT public.has_business_permission(_pharmacy,b,'inventory.view')) THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
  IF auth.uid() IS NULL OR NOT public.user_belongs_to_pharmacy(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Inventory access denied'; END IF;
 IF _branches IS NOT NULL AND EXISTS(SELECT 1 FROM unnest(_branches) b WHERE NOT coalesce(public.can_access_branch(_pharmacy,b),false)) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 RETURN QUERY SELECT i.product_id,t.from_branch_id,sum(coalesce(i.approved_qty,0))::bigint
 FROM stock_transfers t JOIN stock_transfer_items i ON i.transfer_id=t.id
 WHERE t.pharmacy_id=_pharmacy AND t.status='approved' AND public.can_access_branch(_pharmacy,t.from_branch_id)
 AND (_branches IS NULL OR t.from_branch_id=ANY(_branches)) GROUP BY i.product_id,t.from_branch_id;
END $function$
;
REVOKE ALL ON FUNCTION public.inventory_reservations(uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.inventory_reservations(uuid,uuid[]) TO authenticated;
CREATE OR REPLACE FUNCTION public.accept_invitation(_invite_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_inv public.pharmacy_invites%ROWTYPE; v_email text;
BEGIN
 SELECT email INTO v_email FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL;
 IF v_email IS NULL THEN RAISE EXCEPTION 'Please confirm your email address first'; END IF;
 SELECT * INTO v_inv FROM pharmacy_invites WHERE id=_invite_id AND status='pending' AND lower(email)=lower(v_email) FOR UPDATE;
 IF v_inv.id IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
 IF NOT pharmacy_is_current(v_inv.pharmacy_id) THEN RAISE EXCEPTION 'This pharmacy account is not active'; END IF;
 UPDATE pharmacy_invites SET status='accepted',accepted_at=now() WHERE id=v_inv.id;
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,branch_id,branch_ids,role,is_active,phone,staff_id,job_title,employment_status,access_role_id,branch_permissions,organization_access)
 VALUES(v_inv.pharmacy_id,auth.uid(),v_inv.branch_id,v_inv.branch_ids,v_inv.role,true,v_inv.phone,v_inv.staff_id,v_inv.job_title,v_inv.employment_status,v_inv.access_role_id,v_inv.branch_permissions,v_inv.organization_access)
 ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET role=excluded.role,branch_id=excluded.branch_id,branch_ids=excluded.branch_ids,is_active=true,phone=excluded.phone,staff_id=excluded.staff_id,job_title=excluded.job_title,employment_status=excluded.employment_status,access_role_id=excluded.access_role_id,branch_permissions=excluded.branch_permissions,organization_access=excluded.organization_access;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id) VALUES(v_inv.pharmacy_id,auth.uid(),'invite_accepted','pharmacy_membership',v_inv.id::text);
 RETURN v_inv.pharmacy_id;
END $function$
;

-- Only actual access managers may read other staff. Mutation APIs validate grants.
DROP POLICY IF EXISTS "Membership read" ON public.pharmacy_memberships;
CREATE POLICY membership_access_read ON public.pharmacy_memberships FOR SELECT TO authenticated USING(user_id=auth.uid() OR is_platform_admin() OR is_pharmacy_owner(pharmacy_id) OR has_any_business_permission(pharmacy_id,'staff.view'));
DROP POLICY IF EXISTS "Invites read by owner, manager or admin" ON public.pharmacy_invites;
CREATE POLICY invitation_access_read ON public.pharmacy_invites FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,NULL,'staff.view'));
CREATE OR REPLACE FUNCTION public.pharmacy_staff(_pharmacy_id uuid)
RETURNS TABLE(membership_id uuid,user_id uuid,full_name text,email text,role user_role,branch_id uuid,is_active boolean,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT m.id,m.user_id,p.full_name,p.email,m.role,m.branch_id,m.is_active AND coalesce(m.employment_status,'active')<>'inactive',m.created_at
 FROM pharmacy_memberships m JOIN profiles p ON p.id=m.user_id
 WHERE m.pharmacy_id=_pharmacy_id AND (has_business_permission(_pharmacy_id,NULL,'staff.view') OR EXISTS(
 SELECT 1 FROM branches b WHERE b.pharmacy_id=_pharmacy_id AND has_business_permission(_pharmacy_id,b.id,'staff.view')
 AND (coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL OR b.id=ANY(m.branch_ids) OR b.id=m.branch_id)))
 ORDER BY m.created_at;
$$;
CREATE POLICY transfers_permission ON public.stock_transfers AS RESTRICTIVE FOR SELECT TO authenticated USING(
 has_business_permission(pharmacy_id,to_branch_id,'inventory.transfer') OR (from_branch_id IS NOT NULL AND has_business_permission(pharmacy_id,from_branch_id,'inventory.transfer')));
CREATE POLICY wholesale_messages_permission ON public.wholesale_messages AS RESTRICTIVE FOR ALL TO authenticated USING(has_business_permission(buyer_pharmacy_id,NULL,'procurement.view') OR has_business_permission(supplier_id,NULL,'procurement.view'))
 WITH CHECK((sender_id=auth.uid()) AND (CASE sender_side WHEN 'buyer' THEN has_business_permission(buyer_pharmacy_id,NULL,'procurement.manage',true) ELSE has_business_permission(supplier_id,NULL,'procurement.manage',true) END));

-- Protection also applies to image signing and private receipt reads.
CREATE POLICY product_image_permission ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
 USING(bucket_id<>'product-images' OR has_any_business_permission(try_uuid(split_part(name,'/',1)),'products.view') OR (name LIKE '%/logo-%' AND user_belongs_to_pharmacy(try_uuid(split_part(name,'/',1)))) OR EXISTS(SELECT 1 FROM pharmacies p WHERE p.id=try_uuid(split_part(name,'/',1)) AND p.business_type='supplier' AND public.pharmacy_is_current(p.id)))
 WITH CHECK(bucket_id<>'product-images' OR has_business_permission(try_uuid(split_part(name,'/',1)),NULL,'products.edit',true) OR has_business_permission(try_uuid(split_part(name,'/',1)),NULL,'settings.manage',true));
CREATE POLICY receipt_permission ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated USING(bucket_id<>'payment-receipts' OR split_part(name,'/',1)=auth.uid()::text OR is_platform_admin() OR EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.receipt_path=objects.name AND has_business_permission(o.supplier_id,NULL,'procurement.view')));
