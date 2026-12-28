-- Annual catalogue prices are first-year offers. Renewal returns to twelve
-- monthly payments; previously snapshotted customer rates remain unchanged.
DO $$
DECLARE
  definition text;
  old_rates text := $old$annual_rate := CASE
    WHEN has_legacy_rate AND first_year THEN legacy_annual_intro
    WHEN has_legacy_rate THEN legacy_annual_renewal
    ELSE public.plan_yearly_price(p.id)
  END;
  annual_renewal := CASE
    WHEN has_legacy_rate THEN legacy_annual_renewal
    ELSE public.plan_yearly_price(p.id)
  END;$old$;
  new_rates text := $new$annual_rate := CASE
    WHEN has_legacy_rate AND first_year THEN legacy_annual_intro
    WHEN has_legacy_rate THEN legacy_annual_renewal
    WHEN first_year THEN public.plan_yearly_price(p.id)
    ELSE p.price_tzs_monthly * 12
  END;
  annual_renewal := COALESCE(legacy_annual_renewal, p.price_tzs_monthly * 12);$new$;
  old_total text := 'total := CASE WHEN _months = 1 THEN monthly_rate ELSE annual_rate * (_months::numeric / 12) END;';
  new_total text := 'total := CASE WHEN _months = 1 THEN monthly_rate ELSE annual_rate + annual_renewal * ((_months::numeric / 12) - 1) END;';
  old_offer text := '''first_year_offer'', has_legacy_rate AND first_year AND _months >= 12,';
  new_offer text := '''first_year_offer'', first_year AND _months >= 12 AND annual_rate < annual_renewal,';
BEGIN
  SELECT pg_get_functiondef(
    'afyadawa_auth_impl.source_9424e33925c245255bac(uuid,text,integer)'::regprocedure
  ) INTO definition;
  IF position(old_rates IN definition) = 0
    OR position(old_total IN definition) = 0
    OR position(old_offer IN definition) = 0 THEN
    RAISE EXCEPTION 'Annual renewal quote boundaries changed';
  END IF;
  definition := replace(definition, old_rates, new_rates);
  definition := replace(definition, old_total, new_total);
  definition := replace(definition, old_offer, new_offer);
  EXECUTE definition;

  UPDATE afyadawa_primary.source_metadata
  SET document = jsonb_set(document, '{functions}',
    (SELECT jsonb_agg(CASE
      WHEN f->>'name' = 'subscription_checkout_quote'
      THEN jsonb_set(f, '{definition}', to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature'))))
      ELSE f
    END)
    FROM jsonb_array_elements(document->'functions') AS f)
  )
  WHERE singleton;
END $$;
