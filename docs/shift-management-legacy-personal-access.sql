CREATE OR REPLACE FUNCTION public.close_shift(_counted numeric, _note text, _to_user uuid, _handover_cash numeric, _handover jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); summ jsonb; expct numeric; diff numeric;
BEGIN
 IF NOT (EXISTS(SELECT 1 FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL AND branch_id IS NULL AND user_belongs_to_pharmacy(pharmacy_id) AND pharmacy_is_current(pharmacy_id))) THEN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),'shifts.view',true);
 END IF;

  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;
  IF _counted IS NULL OR _counted < 0 THEN RAISE EXCEPTION 'Enter the cash you physically counted'; END IF;
  summ := public.shift_summary(s.id);
  expct := (summ->>'expected_cash')::numeric;
  diff := _counted - expct;
  IF diff <> 0 AND COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Explain the cash difference'; END IF;
  IF _to_user IS NOT NULL THEN
    IF _to_user = uid THEN RAISE EXCEPTION 'Choose another employee'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = s.pharmacy_id AND m.user_id = _to_user AND COALESCE(m.is_active, true))
       AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = s.pharmacy_id AND p.owner_id = _to_user) THEN
      RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    IF _handover_cash IS NULL OR _handover_cash < 0 THEN RAISE EXCEPTION 'Enter the cash handed over'; END IF;
  END IF;
  UPDATE public.employee_shifts SET
    status = CASE WHEN _to_user IS NOT NULL THEN 'transferred' ELSE 'ended' END,
    ended_at = t,
    break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
    break_started_at = NULL,
    expected_cash = expct, counted_cash = _counted, cash_difference = diff, close_note = NULLIF(trim(_note), ''),
    sales_summary = summ, handover_to = _to_user, handover_cash = _handover_cash, handover_notes = _handover,
    review_status = CASE WHEN diff <> 0 THEN 'pending' ELSE 'none' END, updated_at = t
  WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, target_user, note)
  VALUES (s.id, s.pharmacy_id, uid, CASE WHEN _to_user IS NOT NULL THEN 'transfer' ELSE 'end' END, _to_user, 'Counted ' || _counted || ', expected ' || expct || ', difference ' || diff);
  IF _to_user IS NOT NULL THEN
    PERFORM public.notify_user(_to_user, s.pharmacy_id, 'info', 'Pending shift handover', 'Confirm the cash you received to start your shift.', NULL);
  END IF;
  IF diff <> 0 THEN
    PERFORM public.notify_user(p.owner_id, s.pharmacy_id, 'warning', 'Cash difference on shift ' || COALESCE(s.shift_number,''), 'Difference of ' || diff || ' needs review.', NULL)
    FROM public.pharmacies p WHERE p.id = s.pharmacy_id AND p.owner_id IS NOT NULL;
  END IF;
  RETURN s.id;
END $function$;

CREATE OR REPLACE FUNCTION public.shift_summary(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s public.employee_shifts; r jsonb; uid uuid := auth.uid();
BEGIN
 IF NOT (EXISTS(SELECT 1 FROM employee_shifts WHERE id=_shift AND user_id=auth.uid() AND branch_id IS NULL AND user_belongs_to_pharmacy(pharmacy_id))) THEN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.view',false);
 END IF;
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
END $function$;
