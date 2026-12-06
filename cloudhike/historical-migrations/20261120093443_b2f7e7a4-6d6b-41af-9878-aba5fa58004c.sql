CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.employee_shifts; e timestamptz; r jsonb;
BEGIN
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
END $$;