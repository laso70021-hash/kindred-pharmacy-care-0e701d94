CREATE TABLE public.stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  transfer_number text NOT NULL UNIQUE,
  from_branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  to_branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','in_transit','received','partially_received','rejected','cancelled')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  reason text, notes text, decision_note text, receive_note text,
  requested_by uuid, approved_by uuid, dispatched_by uuid, received_by uuid,
  approved_at timestamptz, dispatched_at timestamptz, received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.stock_transfers(pharmacy_id, created_at DESC);
CREATE TABLE public.stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  requested_qty integer NOT NULL CHECK (requested_qty > 0),
  approved_qty integer, dispatched_qty integer, received_qty integer, damaged_qty integer,
  note text, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (transfer_id, product_id)
);
CREATE TABLE public.stock_transfer_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.stock_transfer_items(id) ON DELETE CASCADE,
  source_batch_id uuid REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  batch_number text NOT NULL, expiry_date date NOT NULL, cost_per_unit numeric,
  quantity integer NOT NULL CHECK (quantity > 0), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.stock_transfer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  action text NOT NULL, actor_id uuid, note text, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.stock_transfers, public.stock_transfer_items, public.stock_transfer_batches, public.stock_transfer_events TO authenticated;
GRANT ALL ON public.stock_transfers, public.stock_transfer_items, public.stock_transfer_batches, public.stock_transfer_events TO service_role;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read transfers" ON public.stock_transfers FOR SELECT TO authenticated
  USING (public.is_platform_admin() OR (public.user_belongs_to_pharmacy(pharmacy_id) AND (public.can_access_branch(pharmacy_id, to_branch_id) OR (from_branch_id IS NOT NULL AND public.can_access_branch(pharmacy_id, from_branch_id)))));
CREATE POLICY "members read transfer items" ON public.stock_transfer_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stock_transfers t WHERE t.id = transfer_id));
CREATE POLICY "members read transfer batches" ON public.stock_transfer_batches FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stock_transfer_items i WHERE i.id = item_id));
CREATE POLICY "members read transfer events" ON public.stock_transfer_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stock_transfers t WHERE t.id = transfer_id));

-- usable stock in a branch minus quantities approved but not yet dispatched
CREATE OR REPLACE FUNCTION public.transfer_available_qty(_product uuid, _branch uuid, _exclude uuid DEFAULT NULL)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT (coalesce((SELECT sum(quantity) FROM inventory_batches WHERE product_id=_product AND branch_id=_branch AND quantity>0 AND expiry_date>=current_date),0)
   - coalesce((SELECT sum(i.approved_qty) FROM stock_transfer_items i JOIN stock_transfers t ON t.id=i.transfer_id
       WHERE t.status='approved' AND t.from_branch_id=_branch AND i.product_id=_product AND t.id IS DISTINCT FROM _exclude),0))::int
$$;
REVOKE EXECUTE ON FUNCTION public.transfer_available_qty(uuid,uuid,uuid) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.request_stock_transfer(_pharmacy uuid, _to_branch uuid, _from_branch uuid, _items jsonb, _priority text DEFAULT 'normal', _reason text DEFAULT NULL, _notes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid; _it jsonb; _n int := 0;
BEGIN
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
END $$;

-- _items: [{item_id, quantity}] ; quantity 0 = reject that line
CREATE OR REPLACE FUNCTION public.review_stock_transfer(_transfer uuid, _decision text, _from_branch uuid, _items jsonb, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t stock_transfers; _i record; _q int; _avail int; _any boolean := false;
BEGIN
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Only the owner or a manager can approve transfers'; END IF;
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
    PERFORM 1 FROM inventory_batches WHERE product_id=_i.product_id AND branch_id=_from_branch FOR UPDATE;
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
END $$;

CREATE OR REPLACE FUNCTION public.dispatch_stock_transfer(_transfer uuid, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t stock_transfers; _i record; _b record; _left int; _take int;
BEGIN
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.from_branch_id) THEN RAISE EXCEPTION 'Not allowed to dispatch from this branch'; END IF;
  IF _t.status <> 'approved' THEN RAISE EXCEPTION 'Only approved transfers can be dispatched'; END IF;
  FOR _i IN SELECT i.*, p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=_transfer AND coalesce(approved_qty,0)>0 LOOP
    _left := _i.approved_qty;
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
END $$;

-- _items: [{item_id, received, damaged, note}]
CREATE OR REPLACE FUNCTION public.receive_stock_transfer(_transfer uuid, _items jsonb, _note text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t stock_transfers; _i record; _b record; _r int; _d int; _left int; _take int; _nb uuid; _short boolean := false; _e jsonb;
BEGIN
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager','inventory_manager','pharmacist']::user_role[]) OR NOT public.can_access_branch(_t.pharmacy_id, _t.to_branch_id) THEN RAISE EXCEPTION 'Not allowed to receive at this branch'; END IF;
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
END $$;

CREATE OR REPLACE FUNCTION public.cancel_stock_transfer(_transfer uuid, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t stock_transfers;
BEGIN
  SELECT * INTO _t FROM stock_transfers WHERE id=_transfer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transfer not found'; END IF;
  IF _t.status NOT IN ('pending','approved') THEN RAISE EXCEPTION 'Only transfers not yet dispatched can be cancelled'; END IF;
  IF NOT (_t.requested_by = auth.uid() AND _t.status='pending') AND NOT public.can_write_pharmacy(_t.pharmacy_id, ARRAY['manager']::user_role[]) THEN RAISE EXCEPTION 'Not allowed to cancel'; END IF;
  UPDATE stock_transfers SET status='cancelled', decision_note=coalesce(_note, decision_note), updated_at=now() WHERE id=_transfer;
  INSERT INTO stock_transfer_events(transfer_id, action, actor_id, note) VALUES (_transfer,'cancelled',auth.uid(),_note);
END $$;

REVOKE EXECUTE ON FUNCTION public.request_stock_transfer(uuid,uuid,uuid,jsonb,text,text,text), public.review_stock_transfer(uuid,text,uuid,jsonb,text), public.dispatch_stock_transfer(uuid,text), public.receive_stock_transfer(uuid,jsonb,text), public.cancel_stock_transfer(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_stock_transfer(uuid,uuid,uuid,jsonb,text,text,text), public.review_stock_transfer(uuid,text,uuid,jsonb,text), public.dispatch_stock_transfer(uuid,text), public.receive_stock_transfer(uuid,jsonb,text), public.cancel_stock_transfer(uuid,text) TO authenticated;