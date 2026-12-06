ALTER TABLE public.employee_shifts
  ADD COLUMN IF NOT EXISTS counted_cash numeric,
  ADD COLUMN IF NOT EXISTS expected_cash numeric,
  ADD COLUMN IF NOT EXISTS cash_difference numeric,
  ADD COLUMN IF NOT EXISTS close_summary jsonb,
  ADD COLUMN IF NOT EXISTS auto_started boolean NOT NULL DEFAULT false;

-- Server-side totals for one user's shift window (never trusted from the browser).
CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.employee_shifts; e timestamptz; r jsonb;
BEGIN
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF s.user_id <> auth.uid() AND NOT public.can_write_pharmacy(s.pharmacy_id, ARRAY['manager']) AND NOT public.is_platform_admin() THEN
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
END $$;
REVOKE ALL ON FUNCTION public.shift_close_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shift_close_summary(uuid) TO authenticated;

-- End or hand over with a counted cash drawer; expected cash is computed here.
CREATE OR REPLACE FUNCTION public.close_shift(_pharmacy uuid, _action text, _counted numeric, _to_user uuid DEFAULT NULL, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.employee_shifts; summ jsonb; expected numeric;
BEGIN
  IF _action NOT IN ('end','transfer') THEN RAISE EXCEPTION 'Unknown close action'; END IF;
  IF _counted IS NULL OR _counted < 0 THEN RAISE EXCEPTION 'Enter the counted cash in the drawer'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = auth.uid() AND pharmacy_id = _pharmacy AND ended_at IS NULL;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;
  PERFORM public.shift_action(_pharmacy, _action, NULL, NULL, _to_user, _note);
  summ := public.shift_close_summary(s.id);
  expected := COALESCE((summ->'by_method'->>'cash')::numeric, 0);
  UPDATE public.employee_shifts SET counted_cash = _counted, expected_cash = expected,
    cash_difference = _counted - expected, close_summary = summ WHERE id = s.id;
  RETURN summ || jsonb_build_object('expected_cash', expected, 'counted_cash', _counted, 'difference', _counted - expected);
END $$;
REVOKE ALL ON FUNCTION public.close_shift(uuid, text, numeric, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_shift(uuid, text, numeric, uuid, text) TO authenticated;

-- Mark a shift that the app started automatically after the 2-minute grace period.
CREATE OR REPLACE FUNCTION public.mark_shift_auto_started(_pharmacy uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.employee_shifts SET auto_started = true WHERE user_id = auth.uid() AND pharmacy_id = _pharmacy AND ended_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.mark_shift_auto_started(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_shift_auto_started(uuid) TO authenticated;