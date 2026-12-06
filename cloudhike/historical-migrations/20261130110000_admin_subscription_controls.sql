-- User-authorized direct Supabase administration; access grants never fabricate payments.
CREATE OR REPLACE FUNCTION public.admin_set_subscription(_pharmacy uuid,_plan uuid,_status text,_ends timestamptz,_reason text,_expected jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; stored_status text; choice text; trial_end timestamptz; paid_end timestamptz; desired jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 IF _status IS NULL OR _status NOT IN ('pending','trial','active','expired','suspended','rejected') OR _reason IS NULL OR length(trim(_reason)) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Valid status and administrative reason required'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Business not found'; END IF;
 IF _plan IS NOT NULL AND NOT EXISTS(SELECT 1 FROM subscription_plans WHERE id=_plan AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Choose an active plan'; END IF;
 IF _status IN ('active','trial') AND (_plan IS NULL OR _ends IS NULL OR NOT isfinite(_ends) OR _ends<=clock_timestamp()) THEN RAISE EXCEPTION 'Activation requires a plan and a future end date'; END IF;
 IF _status='expired' AND (_ends IS NULL OR NOT isfinite(_ends) OR _ends>clock_timestamp()) THEN RAISE EXCEPTION 'Expiry requires an end date in the past'; END IF;
 IF _ends IS NOT NULL AND NOT isfinite(_ends) THEN RAISE EXCEPTION 'Choose a finite end date'; END IF;
 stored_status:=CASE WHEN _status='expired' THEN CASE WHEN p.billing_choice='trial' THEN 'trial' ELSE 'active' END ELSE _status END;
 choice:=CASE WHEN _status='active' THEN 'annual' WHEN _status='trial' THEN 'trial' ELSE p.billing_choice END;
 trial_end:=CASE WHEN choice='trial' AND _ends IS NOT NULL THEN _ends ELSE p.trial_ends_at END;
 paid_end:=CASE WHEN choice='annual' AND _ends IS NOT NULL THEN _ends ELSE p.subscription_ends_at END;
 desired:=jsonb_build_object('plan_id',_plan,'status',stored_status,'billing_choice',choice,'trial_ends_at',trial_end,'subscription_ends_at',paid_end);
 IF p.plan_id IS NOT DISTINCT FROM _plan AND p.status::text=stored_status AND p.billing_choice=choice AND p.trial_ends_at IS NOT DISTINCT FROM trial_end AND p.subscription_ends_at IS NOT DISTINCT FROM paid_end THEN RETURN; END IF;
 IF _expected IS NULL OR jsonb_typeof(_expected)<>'object' OR p.plan_id IS DISTINCT FROM (_expected->>'plan_id')::uuid OR p.status::text IS DISTINCT FROM _expected->>'status' OR p.billing_choice IS DISTINCT FROM _expected->>'billing_choice'
 OR p.trial_ends_at IS DISTINCT FROM (_expected->>'trial_ends_at')::timestamptz OR p.subscription_ends_at IS DISTINCT FROM (_expected->>'subscription_ends_at')::timestamptz THEN RAISE EXCEPTION 'Subscription changed. Refresh before saving your changes'; END IF;
 UPDATE pharmacies SET plan_id=_plan,status=stored_status::pharmacy_status,billing_choice=choice,trial_ends_at=trial_end,subscription_ends_at=paid_end,
 approved_at=CASE WHEN _status IN ('active','trial') THEN coalesce(approved_at,clock_timestamp()) ELSE approved_at END,
 approved_by=CASE WHEN _status IN ('active','trial') THEN coalesce(approved_by,auth.uid()) ELSE approved_by END,updated_at=clock_timestamp() WHERE id=p.id;
 IF _status IN ('active','trial') AND p.owner_id IS NOT NULL THEN INSERT INTO user_roles(user_id,role) VALUES(p.owner_id,CASE WHEN p.business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END) ON CONFLICT DO NOTHING; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'admin_subscription_changed','pharmacies',p.id::text,
 jsonb_build_object('reason',trim(_reason),'before',jsonb_build_object('plan_id',p.plan_id,'status',p.status,'billing_choice',p.billing_choice,'trial_ends_at',p.trial_ends_at,'subscription_ends_at',p.subscription_ends_at),'after',desired,'payment_recorded',false));
END $$;
REVOKE ALL ON FUNCTION public.admin_set_subscription(uuid,uuid,text,timestamptz,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_subscription(uuid,uuid,text,timestamptz,text,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
