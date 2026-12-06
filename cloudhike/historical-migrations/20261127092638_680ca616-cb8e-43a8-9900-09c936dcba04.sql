-- 1. Fix review_subscription_payment: serialize, idempotent on identical repeat, reject conflicts, audit once
CREATE OR REPLACE FUNCTION public.review_subscription_payment(
  _payment_id uuid,
  _decision text,
  _note text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_pay public.subscription_payments%ROWTYPE;
  v_ph public.pharmacies%ROWTYPE;
  v_target_status text;
BEGIN
  IF NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF _decision = 'confirm' THEN
    v_target_status := 'confirmed';
  ELSIF _decision = 'reject' THEN
    v_target_status := 'rejected';
  ELSE
    RAISE EXCEPTION 'Unknown decision';
  END IF;

  SELECT * INTO v_pay
  FROM public.subscription_payments
  WHERE id = _payment_id
  FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RAISE EXCEPTION 'Payment not found';
  END IF;

  SELECT * INTO v_ph
  FROM public.pharmacies
  WHERE id = v_pay.pharmacy_id
  FOR UPDATE;

  IF v_ph.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  -- Identical repeated review is a safe no-op
  IF v_pay.status = v_target_status THEN
    RETURN;
  END IF;

  -- Conflicting review on an already-decided payment is rejected
  IF v_pay.status <> 'pending' THEN
    RAISE EXCEPTION 'Payment already % and cannot be %', v_pay.status, v_target_status;
  END IF;

  IF _decision = 'confirm' THEN
    UPDATE public.subscription_payments
    SET status = 'confirmed',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = _note
    WHERE id = _payment_id;

    UPDATE public.pharmacies
    SET status = 'active',
        billing_choice = 'annual',
        plan_id = COALESCE(v_pay.plan_id, plan_id),
        subscription_ends_at = GREATEST(COALESCE(subscription_ends_at, now()), now()) + make_interval(months => v_pay.period_months),
        approved_at = COALESCE(approved_at, now()),
        approved_by = COALESCE(approved_by, auth.uid()),
        updated_at = now()
    WHERE id = v_pay.pharmacy_id;

    IF v_ph.owner_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (
        v_ph.owner_id,
        CASE
          WHEN v_ph.business_type = 'supplier' THEN 'supplier'::public.user_role
          ELSE 'pharmacy_owner'::public.user_role
        END
      )
      ON CONFLICT DO NOTHING;
    END IF;
  ELSE
    UPDATE public.subscription_payments
    SET status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        review_note = _note
    WHERE id = _payment_id;
  END IF;

  INSERT INTO public.audit_logs (pharmacy_id, user_id, action, entity, entity_id, details)
  VALUES (
    v_pay.pharmacy_id,
    auth.uid(),
    'payment_' || _decision,
    'subscription_payment',
    _payment_id::text,
    jsonb_build_object('note', _note)
  );
END;
$function$;

-- 2. Covlo immutable business/branch scope & safe migration of legacy chats
ALTER TABLE public.covlo_threads
  ADD COLUMN IF NOT EXISTS branch_id uuid NULL REFERENCES public.branches(id) ON DELETE RESTRICT;

-- Safely backfill branch_id on legacy threads where the user is restricted to a single branch
UPDATE public.covlo_threads t
SET branch_id = m.resolved_branch_id
FROM (
  SELECT
    pm.pharmacy_id,
    pm.user_id,
    CASE
      WHEN COALESCE(cardinality(pm.branch_ids), 0) = 1 THEN pm.branch_ids[1]
      WHEN COALESCE(cardinality(pm.branch_ids), 0) = 0 AND pm.branch_id IS NOT NULL THEN pm.branch_id
      ELSE NULL
    END AS resolved_branch_id
  FROM public.pharmacy_memberships pm
  WHERE pm.is_active = true
    AND COALESCE(pm.employment_status, 'active') <> 'inactive'
) m
WHERE t.branch_id IS NULL
  AND t.pharmacy_id = m.pharmacy_id
  AND t.user_id = m.user_id
  AND m.resolved_branch_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.branches b
    WHERE b.id = m.resolved_branch_id AND b.pharmacy_id = t.pharmacy_id
  );

ALTER TABLE public.covlo_messages
  ADD COLUMN IF NOT EXISTS pharmacy_id uuid NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS branch_id uuid NULL REFERENCES public.branches(id) ON DELETE RESTRICT;

UPDATE public.covlo_messages m
SET pharmacy_id = t.pharmacy_id,
    branch_id = t.branch_id
FROM public.covlo_threads t
WHERE m.thread_id = t.id
  AND (m.pharmacy_id IS DISTINCT FROM t.pharmacy_id OR m.branch_id IS DISTINCT FROM t.branch_id);

ALTER TABLE public.covlo_messages
  ALTER COLUMN pharmacy_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_covlo_threads_scope
  ON public.covlo_threads (pharmacy_id, branch_id, user_id);

CREATE INDEX IF NOT EXISTS idx_covlo_messages_scope
  ON public.covlo_messages (thread_id, pharmacy_id, branch_id);

-- Helper for Covlo scope authorization (current active membership + branch permission)
CREATE OR REPLACE FUNCTION public.can_access_covlo_scope(_pharmacy uuid, _branch uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND _pharmacy IS NOT NULL
    AND (
      public.is_platform_admin()
      OR (
        public.user_belongs_to_pharmacy(_pharmacy)
        AND public.can_access_branch(_pharmacy, _branch)
      )
    );
$function$;

-- Trigger to enforce valid branch ownership and immutable thread scope
CREATE OR REPLACE FUNCTION public.guard_covlo_thread_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.branch_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.branches b
      WHERE b.id = NEW.branch_id AND b.pharmacy_id = NEW.pharmacy_id
    ) THEN
      RAISE EXCEPTION 'Branch does not belong to the selected business';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.pharmacy_id IS DISTINCT FROM OLD.pharmacy_id
       OR NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
      RAISE EXCEPTION 'Conversation scope is immutable';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_covlo_thread_scope ON public.covlo_threads;
CREATE TRIGGER trg_guard_covlo_thread_scope
BEFORE INSERT OR UPDATE ON public.covlo_threads
FOR EACH ROW EXECUTE FUNCTION public.guard_covlo_thread_scope();

-- Trigger to match covlo_messages to parent thread scope and keep scope immutable
CREATE OR REPLACE FUNCTION public.guard_covlo_message_scope()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_thread public.covlo_threads%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO v_thread FROM public.covlo_threads WHERE id = NEW.thread_id;
    IF v_thread.id IS NULL THEN
      RAISE EXCEPTION 'Conversation thread not found';
    END IF;

    IF NEW.user_id IS DISTINCT FROM v_thread.user_id THEN
      RAISE EXCEPTION 'Message user must match conversation owner';
    END IF;

    IF NEW.pharmacy_id IS NULL THEN
      NEW.pharmacy_id := v_thread.pharmacy_id;
    ELSIF NEW.pharmacy_id IS DISTINCT FROM v_thread.pharmacy_id THEN
      RAISE EXCEPTION 'Message business scope must match conversation scope';
    END IF;

    IF NEW.branch_id IS NULL THEN
      NEW.branch_id := v_thread.branch_id;
    ELSIF NEW.branch_id IS DISTINCT FROM v_thread.branch_id THEN
      RAISE EXCEPTION 'Message branch scope must match conversation scope';
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.thread_id IS DISTINCT FROM OLD.thread_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.pharmacy_id IS DISTINCT FROM OLD.pharmacy_id
       OR NEW.branch_id IS DISTINCT FROM OLD.branch_id THEN
      RAISE EXCEPTION 'Message scope is immutable';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_covlo_message_scope ON public.covlo_messages;
CREATE TRIGGER trg_guard_covlo_message_scope
BEFORE INSERT OR UPDATE ON public.covlo_messages
FOR EACH ROW EXECUTE FUNCTION public.guard_covlo_message_scope();

-- Replace Covlo RLS policies to enforce own-user + active membership + branch scope
DROP POLICY IF EXISTS "Own Covlo threads" ON public.covlo_threads;
CREATE POLICY "Own Covlo threads"
ON public.covlo_threads
FOR ALL
TO authenticated
USING (
  user_id = auth.uid()
  AND public.can_access_covlo_scope(pharmacy_id, branch_id)
)
WITH CHECK (
  user_id = auth.uid()
  AND public.can_access_covlo_scope(pharmacy_id, branch_id)
);

DROP POLICY IF EXISTS "Own Covlo messages" ON public.covlo_messages;
CREATE POLICY "Own Covlo messages"
ON public.covlo_messages
FOR ALL
TO authenticated
USING (
  user_id = auth.uid()
  AND public.can_access_covlo_scope(pharmacy_id, branch_id)
  AND EXISTS (
    SELECT 1 FROM public.covlo_threads t
    WHERE t.id = covlo_messages.thread_id
      AND t.user_id = auth.uid()
      AND t.pharmacy_id = covlo_messages.pharmacy_id
      AND t.branch_id IS NOT DISTINCT FROM covlo_messages.branch_id
  )
)
WITH CHECK (
  user_id = auth.uid()
  AND public.can_access_covlo_scope(pharmacy_id, branch_id)
  AND EXISTS (
    SELECT 1 FROM public.covlo_threads t
    WHERE t.id = covlo_messages.thread_id
      AND t.user_id = auth.uid()
      AND t.pharmacy_id = covlo_messages.pharmacy_id
      AND t.branch_id IS NOT DISTINCT FROM covlo_messages.branch_id
  )
);

-- 3. Administrator-configurable nullable Covlo monthly token limit on subscription_plans
ALTER TABLE public.subscription_plans
  ADD COLUMN IF NOT EXISTS covlo_monthly_token_limit integer NULL
  CHECK (covlo_monthly_token_limit IS NULL OR covlo_monthly_token_limit >= 0);

-- 4. Durable server-owned Covlo usage audit records (no message text, attachments, or patient data)
CREATE TABLE IF NOT EXISTS public.covlo_usage_audits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  branch_id uuid NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  thread_id uuid NULL REFERENCES public.covlo_threads(id) ON DELETE SET NULL,
  feature_slug text NOT NULL DEFAULT 'covlo',
  model text NULL,
  prompt_tokens integer NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
  completion_tokens integer NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
  total_tokens integer NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  reserved_tokens integer NOT NULL DEFAULT 0 CHECK (reserved_tokens >= 0),
  tool_names text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'admitted' CHECK (status IN ('admitted', 'completed', 'failed', 'cancelled')),
  period_start timestamptz NOT NULL DEFAULT date_trunc('month', now()),
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz NULL
);

GRANT SELECT ON public.covlo_usage_audits TO authenticated;
GRANT ALL ON public.covlo_usage_audits TO service_role;

ALTER TABLE public.covlo_usage_audits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Covlo usage audits readable by admin or owner" ON public.covlo_usage_audits;
CREATE POLICY "Covlo usage audits readable by admin or owner"
ON public.covlo_usage_audits
FOR SELECT
TO authenticated
USING (
  public.is_platform_admin()
  OR public.is_pharmacy_owner(pharmacy_id)
);

CREATE INDEX IF NOT EXISTS idx_covlo_usage_audits_quota
  ON public.covlo_usage_audits (pharmacy_id, period_start, status);

CREATE INDEX IF NOT EXISTS idx_covlo_usage_audits_actor
  ON public.covlo_usage_audits (actor_user_id, created_at DESC);

-- 5. Server-only atomic per-plan quota admission RPC
CREATE OR REPLACE FUNCTION public.admit_covlo_request(
  _actor_user_id uuid,
  _pharmacy_id uuid,
  _branch_id uuid DEFAULT NULL::uuid,
  _thread_id uuid DEFAULT NULL::uuid,
  _model text DEFAULT NULL::text,
  _estimated_tokens integer DEFAULT 0,
  _feature_slug text DEFAULT 'covlo'::text
)
RETURNS TABLE (
  audit_id uuid,
  admitted boolean,
  reason text,
  plan_limit integer,
  tokens_used bigint,
  tokens_remaining bigint,
  period_start timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ph public.pharmacies%ROWTYPE;
  v_plan public.subscription_plans%ROWTYPE;
  v_is_admin boolean;
  v_has_plan_feature boolean;
  v_has_permission boolean;
  v_period_start timestamptz := date_trunc('month', now());
  v_used bigint := 0;
  v_limit integer := NULL;
  v_audit_id uuid := NULL;
  v_feature text := COALESCE(NULLIF(trim(_feature_slug), ''), 'covlo');
BEGIN
  IF _actor_user_id IS NULL OR _pharmacy_id IS NULL THEN
    RAISE EXCEPTION 'actor_user_id and pharmacy_id are required';
  END IF;

  IF _estimated_tokens IS NULL OR _estimated_tokens < 0 THEN
    RAISE EXCEPTION 'estimated_tokens must be >= 0';
  END IF;

  -- Serialize concurrent admissions per business
  SELECT * INTO v_ph
  FROM public.pharmacies
  WHERE id = _pharmacy_id
  FOR UPDATE;

  IF v_ph.id IS NULL THEN
    RAISE EXCEPTION 'Business not found';
  END IF;

  IF _branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.branches b
    WHERE b.id = _branch_id AND b.pharmacy_id = _pharmacy_id
  ) THEN
    RAISE EXCEPTION 'Branch does not belong to business';
  END IF;

  IF _thread_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.covlo_threads t
    WHERE t.id = _thread_id
      AND t.user_id = _actor_user_id
      AND t.pharmacy_id = _pharmacy_id
      AND t.branch_id IS NOT DISTINCT FROM _branch_id
  ) THEN
    RAISE EXCEPTION 'Conversation thread does not match actor or scope';
  END IF;

  v_is_admin := public.has_role(_actor_user_id, 'super_admin');

  SELECT * INTO v_plan
  FROM public.subscription_plans
  WHERE id = v_ph.plan_id;

  IF NOT v_is_admin THEN
    IF NOT public.pharmacy_is_current(_pharmacy_id) THEN
      RAISE EXCEPTION 'Subscription is not active or trial has expired';
    END IF;

    v_has_plan_feature := CASE v_feature
      WHEN 'prescription' THEN COALESCE(v_plan.has_prescription_stt_ttt, false)
      WHEN 'forecasting' THEN COALESCE(v_plan.has_advanced_ai_forecasting, false)
      WHEN 'import_ai' THEN COALESCE(v_plan.has_bulk_import_ocr, false)
      ELSE COALESCE(v_plan.has_ai_insights, false)
    END;

    IF NOT v_has_plan_feature THEN
      RAISE EXCEPTION 'Current plan does not include this AI feature';
    END IF;

    v_has_permission := (v_ph.owner_id = _actor_user_id) OR EXISTS (
      SELECT 1
      FROM public.pharmacy_memberships m
      JOIN public.pharmacy_access_roles r
        ON r.id = m.access_role_id AND r.pharmacy_id = m.pharmacy_id
      WHERE m.pharmacy_id = _pharmacy_id
        AND m.user_id = _actor_user_id
        AND m.is_active = true
        AND COALESCE(m.employment_status, 'active') <> 'inactive'
        AND CASE
          WHEN _branch_id IS NULL THEN
            m.organization_access AND COALESCE(cardinality(m.branch_ids), 0) = 0 AND m.branch_id IS NULL
          WHEN COALESCE(cardinality(m.branch_ids), 0) > 0 THEN
            _branch_id = ANY(m.branch_ids)
          WHEN m.branch_id IS NOT NULL THEN
            _branch_id = m.branch_id
          ELSE true
        END
        AND CASE
          WHEN _branch_id IS NOT NULL AND m.branch_permissions ? _branch_id::text THEN
            (m.branch_permissions -> (_branch_id::text)) ? 'ai.use'
          ELSE
            'ai.use' = ANY(r.permissions)
        END
    );

    IF NOT v_has_permission THEN
      RAISE EXCEPTION 'Not authorized for AI access in this business or branch';
    END IF;
  END IF;

  v_limit := v_plan.covlo_monthly_token_limit;

  SELECT COALESCE(SUM(
    CASE WHEN a.status = 'admitted' THEN a.reserved_tokens ELSE a.total_tokens END
  ), 0)
  INTO v_used
  FROM public.covlo_usage_audits a
  WHERE a.pharmacy_id = _pharmacy_id
    AND a.period_start = v_period_start
    AND a.status IN ('admitted', 'completed');

  IF v_limit IS NOT NULL AND (v_used + _estimated_tokens) > v_limit THEN
    RETURN QUERY SELECT
      NULL::uuid,
      false,
      'monthly_quota_exceeded'::text,
      v_limit,
      v_used,
      GREATEST(v_limit - v_used, 0)::bigint,
      v_period_start;
    RETURN;
  END IF;

  INSERT INTO public.covlo_usage_audits (
    actor_user_id,
    pharmacy_id,
    branch_id,
    thread_id,
    feature_slug,
    model,
    reserved_tokens,
    status,
    period_start
  )
  VALUES (
    _actor_user_id,
    _pharmacy_id,
    _branch_id,
    _thread_id,
    v_feature,
    _model,
    _estimated_tokens,
    'admitted',
    v_period_start
  )
  RETURNING id INTO v_audit_id;

  RETURN QUERY SELECT
    v_audit_id,
    true,
    'ok'::text,
    v_limit,
    (v_used + _estimated_tokens)::bigint,
    CASE WHEN v_limit IS NULL THEN NULL::bigint ELSE GREATEST(v_limit - (v_used + _estimated_tokens), 0)::bigint END,
    v_period_start;
END;
$function$;

REVOKE ALL ON FUNCTION public.admit_covlo_request(uuid, uuid, uuid, uuid, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admit_covlo_request(uuid, uuid, uuid, uuid, text, integer, text) TO service_role;

-- 6. Server-only finalization RPC
CREATE OR REPLACE FUNCTION public.finalize_covlo_request(
  _audit_id uuid,
  _status text,
  _model text DEFAULT NULL::text,
  _prompt_tokens integer DEFAULT 0,
  _completion_tokens integer DEFAULT 0,
  _total_tokens integer DEFAULT NULL::integer,
  _tool_names text[] DEFAULT '{}'::text[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row public.covlo_usage_audits%ROWTYPE;
  v_total integer;
BEGIN
  IF _status NOT IN ('completed', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid finalization status: %', _status;
  END IF;

  IF COALESCE(_prompt_tokens, 0) < 0 OR COALESCE(_completion_tokens, 0) < 0 OR (_total_tokens IS NOT NULL AND _total_tokens < 0) THEN
    RAISE EXCEPTION 'Token counts must be >= 0';
  END IF;

  SELECT * INTO v_row
  FROM public.covlo_usage_audits
  WHERE id = _audit_id
  FOR UPDATE;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Audit record not found';
  END IF;

  IF v_row.status <> 'admitted' THEN
    RAISE EXCEPTION 'Audit record already finalized with status %', v_row.status;
  END IF;

  v_total := COALESCE(_total_tokens, COALESCE(_prompt_tokens, 0) + COALESCE(_completion_tokens, 0));

  UPDATE public.covlo_usage_audits
  SET status = _status,
      model = COALESCE(NULLIF(trim(_model), ''), model),
      prompt_tokens = COALESCE(_prompt_tokens, 0),
      completion_tokens = COALESCE(_completion_tokens, 0),
      total_tokens = v_total,
      reserved_tokens = 0,
      tool_names = COALESCE(_tool_names, '{}'::text[]),
      finalized_at = now()
  WHERE id = _audit_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_covlo_request(uuid, text, text, integer, integer, integer, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_covlo_request(uuid, text, text, integer, integer, integer, text[]) TO service_role;
