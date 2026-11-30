-- Owner billing and server-priced checkout. Historical receipts remain unchanged.
UPDATE public.subscription_plans SET price_tzs_monthly=CASE slug WHEN 'starter' THEN 15000 WHEN 'growth' THEN 30000 WHEN 'professional' THEN 50000 WHEN 'network' THEN 100000 END,updated_at=now() WHERE slug IN ('starter','growth','professional','network');

CREATE OR REPLACE FUNCTION public.can_manage_business_subscription(_pharmacy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=auth.uid()));
$$;

CREATE FUNCTION public.subscription_checkout_quote(_pharmacy uuid,_plan_slug text,_months integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p subscription_plans; first_year boolean; total numeric; renewal numeric;
BEGIN
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 IF _months IS NULL OR _months NOT IN (1,12,24,36,60) THEN RAISE EXCEPTION 'Choose an available billing term'; END IF;
 SELECT * INTO p FROM subscription_plans WHERE slug=_plan_slug AND is_active;
 IF p.id IS NULL OR p.price_tzs_monthly<=0 THEN RAISE EXCEPTION 'Choose an available priced plan'; END IF;
 first_year:=NOT EXISTS(SELECT 1 FROM subscription_payments WHERE pharmacy_id=_pharmacy AND status='confirmed');
 renewal:=p.price_tzs_monthly*12;
 total:=CASE WHEN _months=1 THEN p.price_tzs_monthly ELSE renewal*(_months/12) - CASE WHEN first_year THEN greatest(0,renewal-plan_yearly_price(p.id)) ELSE 0 END END;
 RETURN jsonb_build_object('plan_id',p.id,'plan_name',p.name,'months',_months,'amount',total,'subtotal',p.price_tzs_monthly*_months,'discount',p.price_tzs_monthly*_months-total,'first_year_offer',first_year AND _months>=12,'renewal_annual',renewal);
END $$;

CREATE FUNCTION public.submit_subscription_checkout(_pharmacy uuid,_plan_slug text,_months integer,_method text,_reference text,_receipt_path text,_expected_amount numeric)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE q jsonb; result uuid; configuration jsonb;
BEGIN
 IF NOT can_manage_business_subscription(_pharmacy) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 PERFORM 1 FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 q:=subscription_checkout_quote(_pharmacy,_plan_slug,_months);
 IF _expected_amount IS NULL OR _expected_amount<>(q->>'amount')::numeric THEN RAISE EXCEPTION 'Price changed. Refresh the checkout before submitting'; END IF;
 SELECT value INTO configuration FROM platform_settings WHERE key='subscription_checkout';
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(configuration->'accounts','[]')) a WHERE a->>'method'=_method AND coalesce(a->>'number','')<>'') THEN RAISE EXCEPTION 'Payment method is not configured'; END IF;
 IF length(coalesce(_reference,''))>300 OR length(coalesce(_receipt_path,''))>500 THEN RAISE EXCEPTION 'Payment reference is too long'; END IF;
 IF coalesce(trim(_reference),'')='' AND coalesce(trim(_receipt_path),'')='' THEN RAISE EXCEPTION 'Add a reference or receipt'; END IF;
 IF coalesce(_receipt_path,'')<>'' AND (split_part(_receipt_path,'/',1)<>auth.uid()::text OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='payment-receipts' AND name=_receipt_path)) THEN RAISE EXCEPTION 'Invalid receipt'; END IF;
 IF EXISTS(SELECT 1 FROM subscription_payments WHERE pharmacy_id=_pharmacy AND status='pending') THEN RAISE EXCEPTION 'A payment is already awaiting review'; END IF;
 INSERT INTO subscription_payments(pharmacy_id,plan_id,amount_tzs,period_months,method,reference,receipt_path,submitted_by)
 VALUES(_pharmacy,(q->>'plan_id')::uuid,(q->>'amount')::numeric,_months,_method,nullif(trim(_reference),''),nullif(_receipt_path,''),auth.uid()) RETURNING id INTO result;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'payment_submitted','subscription_payment',result::text,q);
 RETURN result;
END $$;

-- Legacy clients also use the current owner-only, server-priced path.
CREATE OR REPLACE FUNCTION public.submit_subscription_payment(_pharmacy_id uuid,_plan_slug text,_method text,_reference text,_receipt_path text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE q jsonb;
BEGIN
 q:=subscription_checkout_quote(_pharmacy_id,_plan_slug,12);
 RETURN submit_subscription_checkout(_pharmacy_id,_plan_slug,12,_method,_reference,_receipt_path,(q->>'amount')::numeric);
END $$;

CREATE FUNCTION public.get_subscription_checkout_settings()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT (is_platform_admin() OR EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=auth.uid())) THEN RAISE EXCEPTION 'Business owner required'; END IF;
 RETURN coalesce((SELECT value FROM platform_settings WHERE key='subscription_checkout'),'{"accounts":[],"qr_path":"","instructions":""}'::jsonb);
END $$;

CREATE FUNCTION public.admin_save_checkout_settings(_accounts jsonb,_qr_path text,_instructions text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF _accounts IS NULL OR jsonb_typeof(_accounts)<>'array' OR jsonb_array_length(_accounts)>10 OR length(coalesce(_instructions,''))>2000 THEN RAISE EXCEPTION 'Invalid payment settings'; END IF;
 FOR a IN SELECT * FROM jsonb_array_elements(_accounts) LOOP
  IF coalesce(a->>'method','') NOT IN ('mpesa','tigopesa','airtel_money','halopesa','bank_transfer') OR length(coalesce(a->>'number','')) NOT BETWEEN 1 AND 150 OR length(coalesce(a->>'name','')) NOT BETWEEN 1 AND 150 OR a - ARRAY['method','number','name'] <> '{}'::jsonb THEN RAISE EXCEPTION 'Invalid payment account'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM jsonb_array_elements(_accounts))<>(SELECT count(distinct a->>'method') FROM jsonb_array_elements(_accounts) a) THEN RAISE EXCEPTION 'Duplicate payment method'; END IF;
 IF coalesce(_qr_path,'')<>'' AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='billing-assets' AND name=_qr_path) THEN RAISE EXCEPTION 'Upload a QR image first'; END IF;
 INSERT INTO platform_settings(key,value,description) VALUES('subscription_checkout',jsonb_build_object('accounts',_accounts,'qr_path',coalesce(_qr_path,''),'instructions',coalesce(_instructions,'')),'Owner subscription payment instructions') ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=now();
 INSERT INTO audit_logs(user_id,action,entity,details) VALUES(auth.uid(),'checkout_settings_updated','platform_settings',jsonb_build_object('methods',(SELECT jsonb_agg(a->>'method') FROM jsonb_array_elements(_accounts) a)));
END $$;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('billing-assets','billing-assets',false,5242880,ARRAY['image/png','image/jpeg','image/webp']) ON CONFLICT(id) DO NOTHING;
CREATE POLICY billing_assets_admin_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='billing-assets' AND is_platform_admin());
CREATE POLICY billing_assets_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='billing-assets' AND (is_platform_admin() OR (EXISTS(SELECT 1 FROM public.pharmacies WHERE owner_id=auth.uid()) AND name=(SELECT value->>'qr_path' FROM public.platform_settings WHERE key='subscription_checkout'))));
-- Storage policy cannot read admin-only settings through caller RLS: allowlist via a narrow helper.
CREATE FUNCTION public.can_read_billing_asset(_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (is_platform_admin() OR (EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=auth.uid()) AND _path=(SELECT value->>'qr_path' FROM platform_settings WHERE key='subscription_checkout')));
$$;
DROP POLICY billing_assets_read ON storage.objects;
CREATE POLICY billing_assets_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='billing-assets' AND public.can_read_billing_asset(name));

REVOKE ALL ON FUNCTION public.subscription_checkout_quote(uuid,text,integer),public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric),public.get_subscription_checkout_settings(),public.admin_save_checkout_settings(jsonb,text,text),public.can_read_billing_asset(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.subscription_checkout_quote(uuid,text,integer),public.submit_subscription_checkout(uuid,text,integer,text,text,text,numeric),public.get_subscription_checkout_settings(),public.admin_save_checkout_settings(jsonb,text,text),public.can_read_billing_asset(text) TO authenticated;
NOTIFY pgrst,'reload schema';
