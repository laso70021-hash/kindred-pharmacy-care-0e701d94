-- AfyaDawa public pricing refresh. Existing agreements are snapshotted before
-- the catalogue changes so their current renewal amounts remain unchanged.
CREATE TABLE afyadawa_private.subscription_rate_snapshots (
  pharmacy_id uuid PRIMARY KEY REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  monthly_price_tzs numeric(15,2) NOT NULL CHECK (monthly_price_tzs >= 0),
  annual_intro_price_tzs numeric(15,2) NOT NULL CHECK (annual_intro_price_tzs >= 0),
  annual_renewal_price_tzs numeric(15,2) NOT NULL CHECK (annual_renewal_price_tzs >= 0),
  captured_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE afyadawa_private.subscription_rate_snapshots FROM PUBLIC;

INSERT INTO afyadawa_private.subscription_rate_snapshots (
  pharmacy_id, plan_id, monthly_price_tzs, annual_intro_price_tzs, annual_renewal_price_tzs
)
SELECT b.id, b.plan_id, p.price_tzs_monthly, p.price_tzs_annual, p.price_tzs_monthly * 12
FROM public.pharmacies b
JOIN public.subscription_plans p ON p.id = b.plan_id
WHERE b.status::text <> 'rejected' AND p.slug <> 'enterprise'
ON CONFLICT (pharmacy_id) DO NOTHING;

UPDATE public.subscription_plans
SET price_tzs_monthly = CASE slug
      WHEN 'starter' THEN 30000
      WHEN 'growth' THEN 40000
      WHEN 'professional' THEN 70000
      WHEN 'network' THEN 110000
      ELSE price_tzs_monthly
    END,
    price_tzs_annual = CASE slug
      WHEN 'starter' THEN 180000
      WHEN 'growth' THEN 360000
      WHEN 'professional' THEN 690000
      WHEN 'network' THEN 1200000
      ELSE price_tzs_annual
    END,
    updated_at = now()
WHERE slug IN ('starter', 'growth', 'professional', 'network');

-- Monthly is a valid registration choice alongside the existing free trial
-- and annual options. The app keeps payment confirmation administrator-owned.
DO $$
DECLARE definition text;
  needle text := 'IF v_billing NOT IN (''trial'',''annual'') THEN v_billing := ''trial''; END IF;';
BEGIN
  SELECT pg_get_functiondef(
    'afyadawa_auth_impl.source_55fd9eba02611574290d(uuid,jsonb)'::regprocedure
  ) INTO definition;
  IF position(needle IN definition) = 0 THEN
    RAISE EXCEPTION 'Registration billing choice boundary changed';
  END IF;
  definition := replace(
    definition,
    needle,
    'IF v_billing NOT IN (''trial'',''monthly'',''annual'') THEN v_billing := ''trial''; END IF;'
  );
  EXECUTE definition;
END $$;

CREATE OR REPLACE FUNCTION afyadawa_auth_impl.source_9424e33925c245255bac(
  _pharmacy uuid, _plan_slug text, _months integer
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public, pg_temp
AS $$
DECLARE
  p public.subscription_plans%ROWTYPE;
  first_year boolean;
  has_legacy_rate boolean := false;
  legacy_monthly numeric;
  legacy_annual_intro numeric;
  legacy_annual_renewal numeric;
  monthly_rate numeric;
  annual_rate numeric;
  annual_renewal numeric;
  total numeric;
  subtotal numeric;
  bonus_days integer;
BEGIN
  IF NOT public.can_manage_business_subscription(_pharmacy) THEN
    RAISE EXCEPTION 'Business owner required';
  END IF;
  IF _months IS NULL OR _months NOT IN (1, 12, 24, 36, 60) THEN
    RAISE EXCEPTION 'Choose an available billing term';
  END IF;
  SELECT * INTO p FROM public.subscription_plans WHERE slug = _plan_slug AND is_active;
  IF p.id IS NULL OR p.price_tzs_monthly <= 0 THEN
    RAISE EXCEPTION 'Choose an available priced plan';
  END IF;

  SELECT s.monthly_price_tzs, s.annual_intro_price_tzs, s.annual_renewal_price_tzs
    INTO legacy_monthly, legacy_annual_intro, legacy_annual_renewal
  FROM afyadawa_private.subscription_rate_snapshots s
  WHERE s.pharmacy_id = _pharmacy AND s.plan_id = p.id;
  has_legacy_rate := FOUND;
  first_year := NOT EXISTS (
    SELECT 1 FROM public.subscription_payments
    WHERE pharmacy_id = _pharmacy AND status = 'confirmed'
  );

  monthly_rate := COALESCE(legacy_monthly, p.price_tzs_monthly);
  annual_rate := CASE
    WHEN has_legacy_rate AND first_year THEN legacy_annual_intro
    WHEN has_legacy_rate THEN legacy_annual_renewal
    ELSE public.plan_yearly_price(p.id)
  END;
  annual_renewal := CASE
    WHEN has_legacy_rate THEN legacy_annual_renewal
    ELSE public.plan_yearly_price(p.id)
  END;
  subtotal := monthly_rate * _months;
  total := CASE WHEN _months = 1 THEN monthly_rate ELSE annual_rate * (_months::numeric / 12) END;
  bonus_days := CASE WHEN _months >= 12 THEN 30 ELSE 0 END;

  RETURN jsonb_build_object(
    'plan_id', p.id,
    'plan_name', p.name,
    'months', _months,
    'amount', total,
    'subtotal', subtotal,
    'discount', greatest(0, subtotal - total),
    'first_year_offer', has_legacy_rate AND first_year AND _months >= 12,
    'renewal_annual', annual_renewal,
    'billing_period', CASE WHEN _months = 1 THEN 'monthly' ELSE 'annual' END,
    'annual_bonus_days', bonus_days,
    'annual_access_days', CASE WHEN _months = 12 THEN 395 ELSE NULL END,
    'price_snapshot', jsonb_build_object(
      'revision', '2026-12-pricing',
      'monthly_price_tzs', monthly_rate,
      'annual_price_tzs', annual_rate,
      'annual_renewal_price_tzs', annual_renewal,
      'currency', 'TZS'
    ),
    'plan_snapshot', jsonb_build_object(
      'id', p.id,
      'slug', p.slug,
      'name', p.name,
      'max_branches', p.max_branches,
      'max_employees', p.max_employees,
      'features', p.features,
      'has_ai_insights', p.has_ai_insights,
      'has_prescription_stt_ttt', p.has_prescription_stt_ttt,
      'has_advanced_ai_forecasting', p.has_advanced_ai_forecasting,
      'has_bulk_import_ocr', p.has_bulk_import_ocr,
      'has_delivery_management', p.has_delivery_management
    )
  );
END $$;

-- Every submitted payment stores the exact server quote for later review and
-- customer history. The browser still cannot set or confirm the amount.
CREATE OR REPLACE FUNCTION public.submit_subscription_checkout(
  _pharmacy uuid, _plan_slug text, _months integer, _method text, _reference text,
  _receipt_path text, _expected_amount numeric
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  prior text := coalesce(current_setting('afyadawa.rpc_definer', true), 'off');
  q jsonb;
  answer uuid;
BEGIN
  PERFORM set_config('afyadawa.rpc_definer', 'on', true);
  IF NOT can_manage_business_subscription(_pharmacy) THEN
    RAISE EXCEPTION 'Business owner required' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM pharmacies WHERE id = _pharmacy FOR UPDATE;
  q := subscription_checkout_quote(_pharmacy, _plan_slug, _months);
  IF coalesce((q->>'requires_quote')::boolean, false) THEN
    RAISE EXCEPTION '%', q->>'message';
  END IF;
  answer := afyadawa_auth_impl.source_176d61c3b58b12d88e68(
    _pharmacy, _plan_slug, (q->>'months')::integer, _method, _reference,
    _receipt_path, _expected_amount
  );
  UPDATE subscription_payments SET checkout_details = q WHERE id = answer;
  PERFORM set_config('afyadawa.rpc_definer', prior, true);
  RETURN answer;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('afyadawa.rpc_definer', prior, true);
  RAISE;
END $$;

-- Keep custom Enterprise agreement validation and service dates from 0142;
-- add calendar-aware bonus days only to standard annual paid periods.
DO $$
DECLARE definition text;
  billing_needle text := 'billing_choice = ''annual'',';
  term_needle text := 'ELSE GREATEST(COALESCE(subscription_ends_at, now()), now()) + make_interval(months => v_pay.period_months) END';
  term_replacement text := $replacement$ELSE timezone(
        'Africa/Dar_es_Salaam',
        timezone('Africa/Dar_es_Salaam', GREATEST(COALESCE(subscription_ends_at, now()), now()))
          + make_interval(months => v_pay.period_months)
          + CASE
              WHEN v_pay.period_months >= 12
                AND coalesce((v_pay.checkout_details->>'custom_pricing')::boolean, false) = false
              THEN interval '30 days'
              ELSE interval '0 days'
            END
      ) END$replacement$;
BEGIN
  SELECT pg_get_functiondef(
    'afyadawa_auth_impl.source_6723092a11a24eae7c66(uuid,text,text)'::regprocedure
  ) INTO definition;
  IF position(billing_needle IN definition) = 0 OR position(term_needle IN definition) = 0 THEN
    RAISE EXCEPTION 'Subscription payment review boundaries changed';
  END IF;
  definition := replace(
    definition,
    billing_needle,
    'billing_choice = CASE WHEN v_pay.period_months = 1 THEN ''monthly'' ELSE ''annual'' END,'
  );
  definition := replace(definition, term_needle, term_replacement);
  EXECUTE definition;
END $$;

REVOKE ALL ON FUNCTION public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document = jsonb_set(document, '{functions}',
  (SELECT jsonb_agg(CASE
    WHEN f->>'name' = ANY(ARRAY['subscription_checkout_quote','submit_subscription_checkout','review_subscription_payment'])
    THEN jsonb_set(f, '{definition}', to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature'))))
    ELSE f
  END)
  FROM jsonb_array_elements(document->'functions') AS f)
) WHERE singleton;
