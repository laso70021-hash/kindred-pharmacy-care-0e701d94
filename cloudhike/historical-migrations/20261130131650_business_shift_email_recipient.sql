CREATE OR REPLACE FUNCTION public.claim_shift_reports(_shift uuid DEFAULT NULL::uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d shift_report_deliveries; recipient text;
BEGIN
 FOR d IN SELECT * FROM shift_report_deliveries WHERE (_shift IS NULL OR shift_id=_shift) AND attempts<8 AND next_attempt_at<=now()
 AND (status IN ('pending','failed') OR (status='sending' AND lease_until<now())) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 10 LOOP
  -- Resend idempotency retention is 24h; uncertain old sends require review instead of duplicate mail.
  IF d.status='sending' AND d.created_at<now()-interval '23 hours' THEN
   UPDATE shift_report_deliveries SET status='uncertain',last_error='Delivery outcome requires review after idempotency window' WHERE id=d.id; CONTINUE;
  END IF;
  SELECT coalesce(d.payload->>'recipient_email',nullif(trim(p.email),'')) INTO recipient FROM pharmacies p WHERE p.id=d.pharmacy_id;
  IF recipient IS NULL OR recipient !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' THEN UPDATE shift_report_deliveries SET status='failed',attempts=attempts+1,last_error='Business contact email is missing or invalid',next_attempt_at=now()+interval '1 hour' WHERE id=d.id; CONTINUE; END IF;
  UPDATE shift_report_deliveries SET payload=jsonb_set(payload,'{recipient_email}',to_jsonb(recipient)),status='sending',attempts=attempts+1,lease_until=now()+interval '5 minutes' WHERE id=d.id;
  RETURN NEXT to_jsonb(d)||jsonb_build_object('recipient',recipient,'business',(SELECT name FROM pharmacies WHERE id=d.pharmacy_id),
   'employee',(SELECT full_name FROM profiles WHERE id=(d.payload->'shift'->>'user_id')::uuid),
   'branch',(SELECT name FROM branches WHERE id=(d.payload->'shift'->>'branch_id')::uuid));
 END LOOP;
END $function$
;
