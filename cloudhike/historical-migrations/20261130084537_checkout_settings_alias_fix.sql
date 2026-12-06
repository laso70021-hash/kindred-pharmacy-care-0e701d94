CREATE OR REPLACE FUNCTION public.admin_save_checkout_settings(_accounts jsonb,_qr_path text,_instructions text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF _accounts IS NULL OR jsonb_typeof(_accounts)<>'array' OR jsonb_array_length(_accounts)>10 OR length(coalesce(_instructions,''))>2000 THEN RAISE EXCEPTION 'Invalid payment settings'; END IF;
 FOR a IN SELECT * FROM jsonb_array_elements(_accounts) LOOP
  IF coalesce(a->>'method','') NOT IN ('mpesa','tigopesa','airtel_money','halopesa','bank_transfer') OR length(coalesce(a->>'number','')) NOT BETWEEN 1 AND 150 OR length(coalesce(a->>'name','')) NOT BETWEEN 1 AND 150 OR a - ARRAY['method','number','name'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Invalid payment account'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(_accounts))<>(SELECT count(distinct entry.value->>'method') FROM jsonb_array_elements(_accounts) AS entry(value)) THEN RAISE EXCEPTION 'Duplicate payment method'; END IF;
 IF coalesce(_qr_path,'')<>'' AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='billing-assets' AND name=_qr_path) THEN RAISE EXCEPTION 'Upload a QR image first'; END IF;
 INSERT INTO platform_settings(key,value,description) VALUES('subscription_checkout',jsonb_build_object('accounts',_accounts,'qr_path',coalesce(_qr_path,''),'instructions',coalesce(_instructions,'')),'Owner subscription payment instructions') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now();
 INSERT INTO audit_logs(user_id,action,entity,details) VALUES(auth.uid(),'checkout_settings_updated','platform_settings',jsonb_build_object('methods',(SELECT jsonb_agg(entry.value->>'method') FROM jsonb_array_elements(_accounts) AS entry(value))));
END $$;
