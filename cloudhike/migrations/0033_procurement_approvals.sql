-- Native CloudHike port of the reviewed procurement workflow and authorization repair.
-- Original ordered files remain unchanged; native ACLs are registered by the migration runner.

-- Source: 20261205103257_1ed5e2fe-6f9c-4852-8848-2ff66a0ad5f4.sql
-- Additive Procurement Approval Workflow (Pharmacy + Supplier)

CREATE TABLE IF NOT EXISTS public.procurement_policies (
  pharmacy_id uuid PRIMARY KEY REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  manager_approval_limit numeric NOT NULL DEFAULT 1000000 CHECK (manager_approval_limit >= 0),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);



ALTER TABLE public.procurement_policies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "procurement_policies_read" ON public.procurement_policies;
CREATE POLICY "procurement_policies_read"
  ON public.procurement_policies
  FOR SELECT
  TO PUBLIC
  USING (public.is_platform_admin() OR public.user_belongs_to_pharmacy(pharmacy_id));

CREATE TABLE IF NOT EXISTS public.procurement_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number text NOT NULL,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  approver_id uuid,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected', 'cancelled')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  expected_delivery date,
  payment_terms text,
  note text,
  total numeric NOT NULL DEFAULT 0 CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, number)
);

CREATE INDEX IF NOT EXISTS idx_procurement_requests_scope
  ON public.procurement_requests (pharmacy_id, branch_id, updated_at DESC);



ALTER TABLE public.procurement_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "procurement_requests_read" ON public.procurement_requests;
CREATE POLICY "procurement_requests_read"
  ON public.procurement_requests
  FOR SELECT
  TO PUBLIC
  USING (
    public.is_platform_admin()
    OR (
      public.can_access_branch(pharmacy_id, branch_id)
      AND public.has_business_permission(pharmacy_id, branch_id, 'procurement.manage', false)
    )
  );

CREATE TABLE IF NOT EXISTS public.procurement_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  supplier_product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  name text NOT NULL,
  strength text,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 999999),
  unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
  stock numeric NOT NULL DEFAULT 0,
  daily_rate numeric NOT NULL DEFAULT 0,
  position integer NOT NULL DEFAULT 0,
  UNIQUE (request_id, supplier_id, supplier_product_id)
);

CREATE INDEX IF NOT EXISTS idx_procurement_request_items_request
  ON public.procurement_request_items (request_id, position);



ALTER TABLE public.procurement_request_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "procurement_request_items_read" ON public.procurement_request_items;
CREATE POLICY "procurement_request_items_read"
  ON public.procurement_request_items
  FOR SELECT
  TO PUBLIC
  USING (
    public.is_platform_admin()
    OR (
      public.can_access_branch(pharmacy_id, branch_id)
      AND public.has_business_permission(pharmacy_id, branch_id, 'procurement.manage', false)
    )
  );

CREATE TABLE IF NOT EXISTS public.procurement_request_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  action text NOT NULL,
  note text,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_procurement_request_events_request
  ON public.procurement_request_events (request_id, at ASC);



ALTER TABLE public.procurement_request_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "procurement_request_events_read" ON public.procurement_request_events;
CREATE POLICY "procurement_request_events_read"
  ON public.procurement_request_events
  FOR SELECT
  TO PUBLIC
  USING (
    public.is_platform_admin()
    OR (
      public.can_access_branch(pharmacy_id, branch_id)
      AND public.has_business_permission(pharmacy_id, branch_id, 'procurement.manage', false)
    )
  );

CREATE OR REPLACE FUNCTION public.prevent_procurement_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'Procurement event history is immutable';
END;
$$;

DROP TRIGGER IF EXISTS trg_procurement_events_immutable ON public.procurement_request_events;
CREATE TRIGGER trg_procurement_events_immutable
  BEFORE UPDATE OR DELETE ON public.procurement_request_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_procurement_event_mutation();

CREATE TABLE IF NOT EXISTS public.procurement_request_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.wholesale_orders(id) ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, supplier_id),
  UNIQUE (pharmacy_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_procurement_request_orders_request
  ON public.procurement_request_orders (request_id);



ALTER TABLE public.procurement_request_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "procurement_request_orders_read" ON public.procurement_request_orders;
CREATE POLICY "procurement_request_orders_read"
  ON public.procurement_request_orders
  FOR SELECT
  TO PUBLIC
  USING (
    public.is_platform_admin()
    OR (
      public.can_access_branch(pharmacy_id, branch_id)
      AND public.has_business_permission(pharmacy_id, branch_id, 'procurement.manage', false)
    )
  );

CREATE TABLE IF NOT EXISTS public.procurement_idempotency (
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  request_key uuid NOT NULL,
  operation text NOT NULL,
  target_id uuid NOT NULL,
  result jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pharmacy_id, request_key, operation)
);

ALTER TABLE public.procurement_idempotency ENABLE ROW LEVEL SECURITY;

-- Internal helper: check whether current user can approve a request of given total
CREATE OR REPLACE FUNCTION public._can_approve_procurement(_pharmacy uuid, _branch uuid, _total numeric DEFAULT 0)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _limit numeric;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;
  IF public.is_platform_admin() THEN
    RETURN true;
  END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN
    RETURN false;
  END IF;
  IF NOT public.can_access_branch(_pharmacy, _branch) THEN
    RETURN false;
  END IF;
  IF NOT public.has_business_permission(_pharmacy, _branch, 'procurement.manage', true) THEN
    RETURN false;
  END IF;
  IF public.is_pharmacy_owner(_pharmacy) THEN
    RETURN true;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.pharmacy_memberships m
    WHERE m.pharmacy_id = _pharmacy
      AND m.user_id = auth.uid()
      AND m.is_active = true
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND m.role = 'manager'
  ) THEN
    SELECT p.manager_approval_limit INTO _limit
    FROM public.procurement_policies p
    WHERE p.pharmacy_id = _pharmacy;
    IF FOUND AND coalesce(_total, 0) <= _limit THEN
      RETURN true;
    END IF;
  END IF;
  RETURN false;
END;
$$;



-- Internal helper: serialize a single procurement request
CREATE OR REPLACE FUNCTION public._procurement_request_json(_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'id', r.id,
    'number', r.number,
    'pharmacy_id', r.pharmacy_id,
    'branch_id', r.branch_id,
    'created_by', r.created_by,
    'approver_id', r.approver_id,
    'status', r.status,
    'revision', r.revision,
    'expected_delivery', r.expected_delivery,
    'payment_terms', r.payment_terms,
    'note', r.note,
    'created_at', r.created_at,
    'updated_at', r.updated_at,
    'total', r.total,
    'items', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'product_id', i.product_id,
          'supplier_product_id', i.supplier_product_id,
          'supplier_id', i.supplier_id,
          'name', i.name,
          'strength', i.strength,
          'quantity', i.quantity,
          'unit_cost', i.unit_cost,
          'stock', i.stock,
          'daily_rate', i.daily_rate
        ) ORDER BY i.position ASC
      )
      FROM public.procurement_request_items i
      WHERE i.request_id = r.id
    ), '[]'::jsonb),
    'events', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'at', e.at,
          'actor', coalesce(nullif(trim(p.full_name), ''), p.email, e.actor_id::text),
          'action', e.action,
          'note', e.note
        ) ORDER BY e.at ASC
      )
      FROM public.procurement_request_events e
      LEFT JOIN public.profiles p ON p.id = e.actor_id
      WHERE e.request_id = r.id
    ), '[]'::jsonb),
    'orders', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'supplier_id', o.supplier_id,
          'order_id', o.order_id
        ) ORDER BY o.created_at ASC
      )
      FROM public.procurement_request_orders o
      WHERE o.request_id = r.id
    ), '[]'::jsonb)
  )
  FROM public.procurement_requests r
  WHERE r.id = _id;
$$;



-- 1. procurement_snapshot
CREATE OR REPLACE FUNCTION public.procurement_snapshot(_pharmacy uuid, _branch uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _requests jsonb;
  _approvers jsonb;
  _can_approve boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _pharmacy IS NULL OR NOT EXISTS (SELECT 1 FROM public.pharmacies WHERE id = _pharmacy) THEN
    RAISE EXCEPTION 'Business not found';
  END IF;
  IF _branch IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.branches WHERE id = _branch AND pharmacy_id = _pharmacy) THEN
    RAISE EXCEPTION 'Branch not found';
  END IF;
  IF NOT public.is_platform_admin() THEN
    PERFORM public.require_business_permission(_pharmacy, _branch, 'procurement.manage', false);
    IF NOT public.can_access_branch(_pharmacy, _branch) THEN
      RAISE EXCEPTION 'Branch access required' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(public._procurement_request_json(r.id) ORDER BY r.updated_at DESC), '[]'::jsonb)
  INTO _requests
  FROM public.procurement_requests r
  WHERE r.pharmacy_id = _pharmacy
    AND (_branch IS NULL OR r.branch_id = _branch)
    AND (public.is_platform_admin() OR public.can_access_branch(r.pharmacy_id, r.branch_id));

  SELECT coalesce(jsonb_agg(jsonb_build_object('id', a.uid, 'name', a.name) ORDER BY a.name ASC), '[]'::jsonb)
  INTO _approvers
  FROM (
    SELECT DISTINCT ph.owner_id AS uid, coalesce(nullif(trim(pr.full_name), ''), pr.email, ph.owner_name, ph.owner_id::text) AS name
    FROM public.pharmacies ph
    LEFT JOIN public.profiles pr ON pr.id = ph.owner_id
    WHERE ph.id = _pharmacy AND ph.owner_id IS NOT NULL
    UNION
    SELECT DISTINCT m.user_id AS uid, coalesce(nullif(trim(pr.full_name), ''), pr.email, m.user_id::text) AS name
    FROM public.pharmacy_memberships m
    LEFT JOIN public.profiles pr ON pr.id = m.user_id
    WHERE m.pharmacy_id = _pharmacy
      AND m.is_active = true
      AND coalesce(m.employment_status, 'active') <> 'inactive'
      AND m.role = 'manager'
      AND EXISTS (SELECT 1 FROM public.procurement_policies pp WHERE pp.pharmacy_id = _pharmacy)
      AND (
        _branch IS NULL
        OR (coalesce(cardinality(m.branch_ids), 0) = 0 AND m.branch_id IS NULL)
        OR _branch = ANY(m.branch_ids)
        OR m.branch_id = _branch
      )
  ) a;

  _can_approve := public._can_approve_procurement(_pharmacy, _branch, 0);

  RETURN jsonb_build_object(
    'available', true,
    'requests', _requests,
    'approvers', _approvers,
    'can_approve', _can_approve
  );
END;
$$;



-- 2. save_procurement_draft
CREATE OR REPLACE FUNCTION public.save_procurement_draft(
  _pharmacy uuid,
  _branch uuid,
  _id uuid DEFAULT NULL,
  _expected_revision integer DEFAULT NULL,
  _request uuid DEFAULT NULL,
  _payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _existing jsonb;
  _req public.procurement_requests;
  _req_id uuid;
  _items jsonb;
  _item jsonb;
  _pos integer := 0;
  _supplier_id uuid;
  _supplier_product_id uuid;
  _buyer_product_id uuid;
  _qty integer;
  _sp public.products;
  _unit_cost numeric;
  _stock numeric;
  _daily_rate numeric;
  _total numeric := 0;
  _expected_delivery date;
  _payment_terms text;
  _note text;
  _result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _pharmacy IS NULL OR _branch IS NULL THEN
    RAISE EXCEPTION 'Business and branch are required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = _branch AND pharmacy_id = _pharmacy AND is_active = true) THEN
    RAISE EXCEPTION 'Choose an active branch';
  END IF;

  IF NOT public.is_platform_admin() THEN
    PERFORM public.require_business_permission(_pharmacy, _branch, 'procurement.manage', true);
    IF NOT public.can_access_branch(_pharmacy, _branch) OR NOT public.pharmacy_is_current(_pharmacy) THEN
      RAISE EXCEPTION 'Active subscription and branch procurement permission required' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF _request IS NOT NULL THEN
    SELECT result INTO _existing
    FROM public.procurement_idempotency
    WHERE pharmacy_id = _pharmacy AND request_key = _request AND operation = 'save_draft';
    IF FOUND THEN
      RETURN _existing;
    END IF;
  END IF;

  IF jsonb_typeof(_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid payload';
  END IF;

  _items := _payload->'items';
  IF jsonb_typeof(_items) IS DISTINCT FROM 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Add between 1 and 500 items';
  END IF;

  _expected_delivery := CASE
    WHEN nullif(trim(coalesce(_payload->>'expected_delivery', '')), '') IS NULL THEN NULL
    ELSE (_payload->>'expected_delivery')::date
  END;
  _payment_terms := nullif(left(trim(coalesce(_payload->>'payment_terms', '')), 200), '');
  _note := nullif(left(trim(coalesce(_payload->>'note', '')), 2000), '');

  IF _id IS NOT NULL THEN
    SELECT * INTO _req FROM public.procurement_requests WHERE id = _id FOR UPDATE;
    IF NOT FOUND OR _req.pharmacy_id <> _pharmacy OR _req.branch_id <> _branch THEN
      RAISE EXCEPTION 'Procurement request not found';
    END IF;
    IF _req.status <> 'draft' THEN
      RAISE EXCEPTION 'Only draft requests can be edited';
    END IF;
    IF _expected_revision IS NULL OR _req.revision <> _expected_revision THEN
      RAISE EXCEPTION 'Procurement request was updated by someone else. Reload and try again.';
    END IF;
    _req_id := _req.id;
    DELETE FROM public.procurement_request_items WHERE request_id = _req_id;
  ELSE
    _req_id := gen_random_uuid();
    INSERT INTO public.procurement_requests (
      id, number, pharmacy_id, branch_id, created_by, status, revision, expected_delivery, payment_terms, note, total
    ) VALUES (
      _req_id,
      'PR-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(_req_id::text, 1, 5)),
      _pharmacy, _branch, auth.uid(), 'draft', 1, _expected_delivery, _payment_terms, _note, 0
    );
  END IF;

  FOR _item IN SELECT value FROM jsonb_array_elements(_items) LOOP
    _pos := _pos + 1;
    IF coalesce(_item->>'quantity', '') !~ '^[1-9][0-9]{0,5}$' THEN
      RAISE EXCEPTION 'Enter whole positive quantities';
    END IF;
    _qty := (_item->>'quantity')::integer;
    _supplier_id := public.try_uuid(_item->>'supplier_id');
    _supplier_product_id := public.try_uuid(_item->>'supplier_product_id');
    _buyer_product_id := public.try_uuid(_item->>'product_id');

    IF _supplier_id IS NULL OR _supplier_product_id IS NULL THEN
      RAISE EXCEPTION 'Each item requires a valid supplier and supplier catalog product';
    END IF;
    IF _supplier_id = _pharmacy OR NOT EXISTS (
      SELECT 1 FROM public.pharmacies s
      WHERE s.id = _supplier_id
        AND public.pharmacy_is_current(s.id)
        AND (
          s.business_type = 'supplier'
          OR EXISTS (
            SELECT 1 FROM public.business_stock_connections c
            WHERE c.source_id = s.id AND c.buyer_id = _pharmacy AND c.enabled = true
          )
        )
    ) THEN
      RAISE EXCEPTION 'Supplier source is unavailable for this business';
    END IF;

    SELECT * INTO _sp
    FROM public.products
    WHERE id = _supplier_product_id AND pharmacy_id = _supplier_id AND is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Supplier catalog product is unavailable';
    END IF;

    IF _buyer_product_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.products WHERE id = _buyer_product_id AND pharmacy_id = _pharmacy
    ) THEN
      RAISE EXCEPTION 'Linked business product does not belong to this business';
    END IF;

    _unit_cost := coalesce(_sp.selling_price, _sp.cost_price, 0);
    IF _unit_cost < 0 THEN
      RAISE EXCEPTION 'Invalid catalog unit price';
    END IF;

    IF _buyer_product_id IS NOT NULL THEN
      SELECT coalesce(sum(b.quantity), 0) INTO _stock
      FROM public.inventory_batches b
      WHERE b.pharmacy_id = _pharmacy
        AND b.branch_id = _branch
        AND b.product_id = _buyer_product_id
        AND b.quantity > 0
        AND (b.expiry_date IS NULL OR b.expiry_date >= current_date);

      SELECT round(coalesce(sum(si.quantity), 0) / 30.0, 2) INTO _daily_rate
      FROM public.sale_items si
      JOIN public.sales s ON s.id = si.sale_id
      WHERE s.pharmacy_id = _pharmacy
        AND s.branch_id = _branch
        AND si.product_id = _buyer_product_id
        AND s.created_at >= now() - interval '30 days';
    ELSE
      _stock := 0;
      _daily_rate := 0;
    END IF;

    INSERT INTO public.procurement_request_items (
      request_id, pharmacy_id, branch_id, product_id, supplier_product_id, supplier_id,
      name, strength, quantity, unit_cost, stock, daily_rate, position
    ) VALUES (
      _req_id, _pharmacy, _branch, _buyer_product_id, _sp.id, _supplier_id,
      _sp.name, _sp.strength, _qty, _unit_cost, _stock, _daily_rate, _pos
    );

    _total := _total + (_qty * _unit_cost);
  END LOOP;

  IF _id IS NOT NULL THEN
    UPDATE public.procurement_requests
    SET expected_delivery = _expected_delivery,
        payment_terms = _payment_terms,
        note = _note,
        total = _total,
        revision = revision + 1,
        updated_at = now()
    WHERE id = _req_id;

    INSERT INTO public.procurement_request_events (request_id, pharmacy_id, branch_id, actor_id, action, note)
    VALUES (_req_id, _pharmacy, _branch, auth.uid(), 'draft_updated', _note);
  ELSE
    UPDATE public.procurement_requests
    SET total = _total, updated_at = now()
    WHERE id = _req_id;

    INSERT INTO public.procurement_request_events (request_id, pharmacy_id, branch_id, actor_id, action, note)
    VALUES (_req_id, _pharmacy, _branch, auth.uid(), 'draft_created', _note);
  END IF;

  _result := public._procurement_request_json(_req_id);

  IF _request IS NOT NULL THEN
    INSERT INTO public.procurement_idempotency (pharmacy_id, request_key, operation, target_id, result, created_by)
    VALUES (_pharmacy, _request, 'save_draft', _req_id, _result, auth.uid())
    ON CONFLICT (pharmacy_id, request_key, operation) DO NOTHING;
  END IF;

  RETURN _result;
END;
$$;



-- 3. submit_procurement_request
CREATE OR REPLACE FUNCTION public.submit_procurement_request(
  _id uuid,
  _expected_revision integer,
  _request uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _req public.procurement_requests;
  _existing jsonb;
  _result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _req FROM public.procurement_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Procurement request not found';
  END IF;

  IF NOT public.is_platform_admin() THEN
    PERFORM public.require_business_permission(_req.pharmacy_id, _req.branch_id, 'procurement.manage', true);
    IF NOT public.can_access_branch(_req.pharmacy_id, _req.branch_id) OR NOT public.pharmacy_is_current(_req.pharmacy_id) THEN
      RAISE EXCEPTION 'Active subscription and branch procurement permission required' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF _request IS NOT NULL THEN
    SELECT result INTO _existing
    FROM public.procurement_idempotency
    WHERE pharmacy_id = _req.pharmacy_id AND request_key = _request AND operation = 'submit';
    IF FOUND THEN
      RETURN _existing;
    END IF;
  END IF;

  IF _req.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft requests can be submitted';
  END IF;
  IF _expected_revision IS NULL OR _req.revision <> _expected_revision THEN
    RAISE EXCEPTION 'Procurement request was updated by someone else. Reload and try again.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.procurement_request_items WHERE request_id = _req.id) THEN
    RAISE EXCEPTION 'Add at least one product before submitting';
  END IF;

  UPDATE public.procurement_requests
  SET status = 'pending_approval',
      revision = revision + 1,
      updated_at = now()
  WHERE id = _req.id;

  INSERT INTO public.procurement_request_events (request_id, pharmacy_id, branch_id, actor_id, action, note)
  VALUES (_req.id, _req.pharmacy_id, _req.branch_id, auth.uid(), 'submitted', NULL);

  _result := public._procurement_request_json(_req.id);

  IF _request IS NOT NULL THEN
    INSERT INTO public.procurement_idempotency (pharmacy_id, request_key, operation, target_id, result, created_by)
    VALUES (_req.pharmacy_id, _request, 'submit', _req.id, _result, auth.uid())
    ON CONFLICT (pharmacy_id, request_key, operation) DO NOTHING;
  END IF;

  RETURN _result;
END;
$$;



-- 4. review_procurement_request
CREATE OR REPLACE FUNCTION public.review_procurement_request(
  _id uuid,
  _expected_revision integer,
  _request uuid,
  _decision text,
  _note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _req public.procurement_requests;
  _existing jsonb;
  _clean_note text := nullif(left(trim(coalesce(_note, '')), 2000), '');
  _new_status text;
  _action text;
  _result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _decision NOT IN ('approve', 'reject', 'changes') THEN
    RAISE EXCEPTION 'Decision must be approve, reject, or changes';
  END IF;

  SELECT * INTO _req FROM public.procurement_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Procurement request not found';
  END IF;

  IF _request IS NOT NULL THEN
    SELECT result INTO _existing
    FROM public.procurement_idempotency
    WHERE pharmacy_id = _req.pharmacy_id AND request_key = _request AND operation = 'review';
    IF FOUND THEN
      RETURN _existing;
    END IF;
  END IF;

  IF _req.created_by = auth.uid() THEN
    RAISE EXCEPTION 'Requesters cannot approve or review their own procurement request' USING ERRCODE = '42501';
  END IF;

  IF NOT public._can_approve_procurement(_req.pharmacy_id, _req.branch_id, _req.total) THEN
    RAISE EXCEPTION 'Authorized approver within configured approval limit is required' USING ERRCODE = '42501';
  END IF;

  IF _req.status <> 'pending_approval' THEN
    RAISE EXCEPTION 'Only pending requests can be reviewed';
  END IF;
  IF _expected_revision IS NULL OR _req.revision <> _expected_revision THEN
    RAISE EXCEPTION 'Procurement request was updated by someone else. Reload and try again.';
  END IF;

  IF _decision = 'approve' THEN
    _new_status := 'approved';
    _action := 'approved';
  ELSIF _decision = 'reject' THEN
    _new_status := 'rejected';
    _action := 'rejected';
  ELSE
    _new_status := 'draft';
    _action := 'changes_requested';
  END IF;

  UPDATE public.procurement_requests
  SET status = _new_status,
      approver_id = CASE WHEN _decision IN ('approve', 'reject') THEN auth.uid() ELSE approver_id END,
      revision = revision + 1,
      updated_at = now()
  WHERE id = _req.id;

  INSERT INTO public.procurement_request_events (request_id, pharmacy_id, branch_id, actor_id, action, note)
  VALUES (_req.id, _req.pharmacy_id, _req.branch_id, auth.uid(), _action, _clean_note);

  _result := public._procurement_request_json(_req.id);

  IF _request IS NOT NULL THEN
    INSERT INTO public.procurement_idempotency (pharmacy_id, request_key, operation, target_id, result, created_by)
    VALUES (_req.pharmacy_id, _request, 'review', _req.id, _result, auth.uid())
    ON CONFLICT (pharmacy_id, request_key, operation) DO NOTHING;
  END IF;

  RETURN _result;
END;
$$;



-- 5. send_procurement_supplier
CREATE OR REPLACE FUNCTION public.send_procurement_supplier(
  _id uuid,
  _supplier uuid,
  _request uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  _req public.procurement_requests;
  _existing_order uuid;
  _items jsonb;
  _order_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF _id IS NULL OR _supplier IS NULL OR _request IS NULL THEN
    RAISE EXCEPTION 'Request ID, supplier ID, and idempotency key are required';
  END IF;

  SELECT * INTO _req FROM public.procurement_requests WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Procurement request not found';
  END IF;

  IF NOT public.is_platform_admin() THEN
    PERFORM public.require_business_permission(_req.pharmacy_id, _req.branch_id, 'procurement.manage', true);
    IF NOT public.can_access_branch(_req.pharmacy_id, _req.branch_id)
       OR NOT public.can_write_pharmacy(_req.pharmacy_id, ARRAY['manager', 'inventory_manager']::public.user_role[]) THEN
      RAISE EXCEPTION 'Authorized procurement access is required' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT order_id INTO _existing_order
  FROM public.procurement_request_orders
  WHERE (request_id = _req.id AND supplier_id = _supplier)
     OR (pharmacy_id = _req.pharmacy_id AND idempotency_key = _request)
  LIMIT 1;
  IF FOUND THEN
    RETURN _existing_order;
  END IF;

  IF _req.status <> 'approved' THEN
    RAISE EXCEPTION 'Procurement request must be approved before requesting a supplier quote';
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object('product_id', i.supplier_product_id, 'quantity', i.quantity)
    ORDER BY i.position ASC
  )
  INTO _items
  FROM public.procurement_request_items i
  WHERE i.request_id = _req.id AND i.supplier_id = _supplier;

  IF _items IS NULL OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'No items found for this supplier on the procurement request';
  END IF;

  _order_id := public.request_wholesale_quote(
    _req.pharmacy_id,
    _supplier,
    _req.branch_id,
    _items,
    coalesce(_req.note, 'Procurement request ' || _req.number)
  );

  INSERT INTO public.procurement_request_orders (
    request_id, pharmacy_id, branch_id, supplier_id, order_id, idempotency_key, created_by
  ) VALUES (
    _req.id, _req.pharmacy_id, _req.branch_id, _supplier, _order_id, _request, auth.uid()
  );

  INSERT INTO public.procurement_request_events (request_id, pharmacy_id, branch_id, actor_id, action, note)
  VALUES (_req.id, _req.pharmacy_id, _req.branch_id, auth.uid(), 'supplier_quote_requested', 'Order ' || _order_id::text);

  RETURN _order_id;
END;
$$;




-- Source: 20261205103319_682d5a65-2985-4e48-bfc0-bfb138258412.sql




-- Source: 20261205104610_procurement_authorization_and_retry_integrity.sql
-- Forward-only authorization and retry repair for independent procurement APIs.
alter table public.procurement_idempotency add column if not exists payload_hash text;
alter function public.review_procurement_request(uuid,integer,uuid,text,text) set schema afyadawa_private;
alter function afyadawa_private.review_procurement_request(uuid,integer,uuid,text,text) rename to review_procurement_request_v1;

alter function public.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb) set schema afyadawa_private;
alter function afyadawa_private.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb) rename to save_procurement_draft_v1;

alter function public.send_procurement_supplier(uuid,uuid,uuid) set schema afyadawa_private;
alter function afyadawa_private.send_procurement_supplier(uuid,uuid,uuid) rename to send_procurement_supplier_v1;

alter function public.submit_procurement_request(uuid,integer,uuid) set schema afyadawa_private;
alter function afyadawa_private.submit_procurement_request(uuid,integer,uuid) rename to submit_procurement_request_v1;


create or replace function afyadawa_private.require_procurement_actor(_pharmacy uuid,_branch uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if _pharmacy is null or not exists(select 1 from public.pharmacies where id=_pharmacy) then raise exception 'Business not found'; end if;
 if _branch is null or not exists(select 1 from public.branches where id=_branch and pharmacy_id=_pharmacy and is_active) then raise exception 'Choose an active branch'; end if;
 if not public.is_platform_admin() then
  perform public.require_business_permission(_pharmacy,_branch,'procurement.manage',true);
  if not public.can_access_branch(_pharmacy,_branch) or not public.pharmacy_is_current(_pharmacy) then raise exception 'Active subscription and branch access required' using errcode='42501'; end if;
 end if;
end $$;


create or replace function afyadawa_private.procurement_cached(_pharmacy uuid,_request uuid,_operation text,_target uuid,_fingerprint text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare k public.procurement_idempotency;
begin
 if _request is null then raise exception 'An idempotency request UUID is required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(_pharmacy::text || ':' || _request::text,0));
 select * into k from public.procurement_idempotency where pharmacy_id=_pharmacy and request_key=_request and operation=_operation;
 if found then
  if k.created_by<>auth.uid() or k.payload_hash is distinct from _fingerprint or (_target is not null and k.target_id<>_target) then raise exception 'Request key belongs to another actor, target or payload' using errcode='42501'; end if;
  return k.result;
 end if;
 return null;
end $$;


create or replace function public.save_procurement_draft(_pharmacy uuid,_branch uuid,_id uuid default null,_expected_revision integer default null,_request uuid default null,_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare fingerprint text; cached jsonb; result jsonb; item jsonb;
begin
 perform afyadawa_private.require_procurement_actor(_pharmacy,_branch);
 if jsonb_typeof(_payload) is distinct from 'object' or _payload-array['items','expected_delivery','payment_terms','note']<>'{}'::jsonb then raise exception 'Invalid purchase request fields'; end if;
 if jsonb_typeof(_payload->'items') is distinct from 'array' or jsonb_array_length(_payload->'items') not between 1 and 500 then raise exception 'Add between 1 and 500 items'; end if;
 for item in select value from jsonb_array_elements(_payload->'items') loop
  if jsonb_typeof(item) is distinct from 'object' or item-array['product_id','supplier_product_id','supplier_id','quantity']<>'{}'::jsonb then raise exception 'Invalid purchase line fields; prices are server-owned'; end if;
 end loop;
 if length(coalesce(_payload->>'note',''))>2000 or length(coalesce(_payload->>'payment_terms',''))>200 then raise exception 'Purchase note or payment terms too long'; end if;
 if _id is not null and not exists(select 1 from public.procurement_requests where id=_id and pharmacy_id=_pharmacy and branch_id=_branch) then raise exception 'Procurement request not found'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('pharmacy',_pharmacy,'branch',_branch,'id',_id,'revision',_expected_revision,'payload',_payload)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(_pharmacy,_request,'save_draft',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.save_procurement_draft_v1(_pharmacy,_branch,_id,_expected_revision,_request,_payload);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=_pharmacy and request_key=_request and operation='save_draft';
 return result;
end $$;

create or replace function public.submit_procurement_request(_id uuid,_expected_revision integer,_request uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'revision',_expected_revision)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'submit',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.submit_procurement_request_v1(_id,_expected_revision,_request);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=r.pharmacy_id and request_key=_request and operation='submit';
 return result;
end $$;

create or replace function public.review_procurement_request(_id uuid,_expected_revision integer,_request uuid,_decision text,_note text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 if r.created_by=auth.uid() then raise exception 'Requesters cannot review their own requests' using errcode='42501'; end if;
 if not public._can_approve_procurement(r.pharmacy_id,r.branch_id,r.total) then raise exception 'Authorized independent approver required' using errcode='42501'; end if;
 if _decision is null or _decision not in ('approve','reject','changes') then raise exception 'Invalid review decision'; end if;
 if length(coalesce(_note,''))>2000 or (_decision in ('reject','changes') and nullif(trim(_note),'') is null) then raise exception 'A review reason is required (up to 2000 characters)'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'revision',_expected_revision,'decision',_decision,'note',_note)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'review',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.review_procurement_request_v1(_id,_expected_revision,_request,_decision,_note);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=r.pharmacy_id and request_key=_request and operation='review';
 return result;
end $$;

create or replace function public.send_procurement_supplier(_id uuid,_supplier uuid,_request uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result uuid; linked public.procurement_request_orders;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'supplier',_supplier)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'send_supplier',_id,fingerprint);
 if cached is not null then return (cached#>>'{}')::uuid; end if;
 -- Existing v1 implementation also serializes the parent row and supplier link.
 select * into linked from public.procurement_request_orders where pharmacy_id=r.pharmacy_id and idempotency_key=_request;
 if found and (linked.request_id<>_id or linked.supplier_id<>_supplier or linked.created_by<>auth.uid()) then raise exception 'Supplier send key belongs to another request' using errcode='42501'; end if;
 result:=afyadawa_private.send_procurement_supplier_v1(_id,_supplier,_request);
 insert into public.procurement_idempotency(pharmacy_id,request_key,operation,target_id,result,created_by,payload_hash)
 values(r.pharmacy_id,_request,'send_supplier',_id,to_jsonb(result),auth.uid(),fingerprint);
 return result;
end $$;







DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['procurement_policies','procurement_requests','procurement_request_items','procurement_request_events','procurement_request_orders','procurement_idempotency'] LOOP
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY afyadawa_primary_definer ON public.%I FOR ALL TO PUBLIC USING (current_setting(''afyadawa.rpc_definer'',true)=''on'') WITH CHECK (current_setting(''afyadawa.rpc_definer'',true)=''on'')',t);
 END LOOP;
END $$;
