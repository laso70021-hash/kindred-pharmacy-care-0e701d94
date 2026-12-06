-- Basic conversation is scoped membership access; specialized AI retains its permission and plan gates.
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
      WHEN 'covlo' THEN true
      WHEN 'prescription' THEN COALESCE(v_plan.has_prescription_stt_ttt, false)
      WHEN 'forecasting' THEN COALESCE(v_plan.has_advanced_ai_forecasting, false)
      WHEN 'import_ai' THEN COALESCE(v_plan.has_bulk_import_ocr, false)
      ELSE COALESCE(v_plan.has_ai_insights, false)
    END;

    IF NOT v_has_plan_feature THEN
      RAISE EXCEPTION 'Current plan does not include this AI feature';
    END IF;

    v_has_permission := COALESCE(v_ph.owner_id = _actor_user_id,false) OR EXISTS (
      SELECT 1
      FROM public.pharmacy_memberships m
      LEFT JOIN public.pharmacy_access_roles r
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
        AND (v_feature='covlo' OR CASE
          WHEN _branch_id IS NOT NULL AND m.branch_permissions ? _branch_id::text THEN
            (m.branch_permissions -> (_branch_id::text)) ? 'ai.use'
          ELSE
            'ai.use' = ANY(r.permissions)
        END)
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
REVOKE ALL ON FUNCTION public.admit_covlo_request(uuid,uuid,uuid,uuid,text,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admit_covlo_request(uuid,uuid,uuid,uuid,text,integer,text) TO service_role;
