-- Explicit user authorization overrides AGENTS.md's Lovable-only schema route.
-- Correct confirmed authorization gaps; preserve transactional business logic.
CREATE OR REPLACE FUNCTION public.has_pharmacy_role(_pharmacy_id uuid, _roles user_role[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _pharmacy_id IS NOT NULL AND (
    public.is_pharmacy_owner(_pharmacy_id)
    OR EXISTS (SELECT 1 FROM public.pharmacy_memberships
               WHERE pharmacy_id = _pharmacy_id AND user_id = auth.uid()
                 AND is_active = true AND coalesce(employment_status,'active') <> 'inactive' AND role = ANY(_roles))
  )
$function$
;

CREATE OR REPLACE FUNCTION public.user_belongs_to_pharmacy(pharmacy_uuid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT pharmacy_uuid IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.pharmacy_memberships
            WHERE user_id = auth.uid() AND pharmacy_id = pharmacy_uuid AND is_active = true AND coalesce(employment_status,'active') <> 'inactive')
    OR EXISTS (SELECT 1 FROM public.pharmacies WHERE id = pharmacy_uuid AND owner_id = auth.uid())
  )
$function$
;

CREATE OR REPLACE FUNCTION public.review_prescription(_id uuid, _decision text, _method text, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _rx record; _sale uuid;
BEGIN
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

CREATE OR REPLACE FUNCTION public.add_employee_membership(_pharmacy uuid, _user uuid, _role user_role, _branch_ids uuid[], _phone text, _job_title text, _employment_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); owner boolean; new_id uuid; b uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  owner := public.is_pharmacy_owner(_pharmacy) OR public.is_platform_admin();
  IF NOT owner THEN RAISE EXCEPTION 'Only the owner or a manager can add employees'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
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

CREATE OR REPLACE FUNCTION public.place_wholesale_order(_buyer uuid, _supplier uuid, _branch uuid, _items jsonb, _method text, _reference text, _receipt_path text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid := gen_random_uuid(); _it jsonb; _p record; _qty int; _stock bigint; _total numeric := 0;
BEGIN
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

CREATE OR REPLACE FUNCTION public.receive_wholesale_order(_order uuid, _note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _o record; _it record; _sp record; _a record; _bp uuid;
BEGIN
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

CREATE OR REPLACE FUNCTION public.review_stock_transfer(_transfer uuid, _decision text, _from_branch uuid, _items jsonb, _note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _t stock_transfers; _i record; _q int; _avail int; _any boolean := false;
BEGIN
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
REVOKE EXECUTE ON FUNCTION public.transfer_available_qty(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS inventory_batches_scope_idx ON public.inventory_batches(pharmacy_id,branch_id,product_id);
CREATE INDEX IF NOT EXISTS sales_branch_date_idx ON public.sales(pharmacy_id,branch_id,created_at);
CREATE INDEX IF NOT EXISTS memberships_user_active_idx ON public.pharmacy_memberships(user_id,pharmacy_id) WHERE is_active=true;
