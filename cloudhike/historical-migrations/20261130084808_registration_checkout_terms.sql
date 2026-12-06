-- Registration approval must respect the actual paid term and be safe to retry.
CREATE OR REPLACE FUNCTION public.review_registration(_pharmacy_id uuid,_decision text,_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; days integer; pay_id uuid; pending_count integer;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _decision NOT IN ('approve','reject') OR _decision IS NULL THEN RAISE EXCEPTION 'Unknown decision'; END IF;
 -- Match payment-review lock order (payment, then business).
 PERFORM id FROM subscription_payments WHERE pharmacy_id=_pharmacy_id AND status='pending' ORDER BY id FOR UPDATE;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy_id FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Registration not found'; END IF;
 IF p.status::text<>'pending' THEN
  IF _decision='approve' AND p.approved_at IS NOT NULL THEN RETURN; END IF;
  RAISE EXCEPTION 'Registration already reviewed; use subscription controls';
 END IF;
 IF _decision='reject' THEN
  UPDATE pharmacies SET status='rejected',review_note=_note,updated_at=now() WHERE id=p.id;
 ELSIF p.billing_choice='trial' THEN
  SELECT coalesce((value->>'pharmacy_trial_days')::int,30) INTO days FROM platform_settings WHERE key='monetization';
  UPDATE pharmacies SET status='trial',trial_ends_at=now()+make_interval(days=>coalesce(days,30)),approved_at=now(),approved_by=auth.uid(),review_note=_note,updated_at=now() WHERE id=p.id;
 ELSE
  SELECT count(*) INTO pending_count FROM subscription_payments WHERE pharmacy_id=p.id AND status='pending';
  IF pending_count<>1 THEN RAISE EXCEPTION 'Review an individual payment first, or use subscription controls for an access grant'; END IF;
  SELECT id INTO pay_id FROM subscription_payments WHERE pharmacy_id=p.id AND status='pending';
  PERFORM review_subscription_payment(pay_id,'confirm',_note);
  UPDATE pharmacies SET review_note=_note WHERE id=p.id;
 END IF;
 IF _decision='approve' AND p.owner_id IS NOT NULL THEN
  INSERT INTO user_roles(user_id,role) VALUES(p.owner_id,CASE WHEN p.business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END) ON CONFLICT DO NOTHING;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'registration_'||_decision,'pharmacy',p.id::text,jsonb_build_object('note',_note));
END $$;
