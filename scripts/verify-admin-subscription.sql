BEGIN;
CREATE TEMP TABLE billing_fixture AS SELECT gen_random_uuid() pharmacy,(SELECT user_id FROM user_roles WHERE role='super_admin' LIMIT 1) admin,
 (SELECT user_id FROM pharmacy_memberships WHERE role='cashier' AND is_active LIMIT 1) cashier,
 (SELECT id FROM subscription_plans WHERE is_active IS NOT FALSE LIMIT 1) plan;
GRANT SELECT ON billing_fixture TO authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin,'role','authenticated')::text,true) FROM billing_fixture;
INSERT INTO pharmacies(id,name,status,trial_ends_at,plan_id) SELECT pharmacy,'ROLLBACK ONLY subscription control verification','trial',now()+interval '30 days',plan FROM billing_fixture;
SET LOCAL ROLE authenticated;
DO $$ DECLARE f record; expected jsonb; ends timestamptz:=date_trunc('second',now()+interval '3 years'); denied boolean; BEGIN
 SELECT * INTO f FROM billing_fixture;
 SELECT jsonb_build_object('plan_id',plan_id,'status',status,'billing_choice',billing_choice,'trial_ends_at',trial_ends_at,'subscription_ends_at',subscription_ends_at) INTO expected FROM pharmacies WHERE id=f.pharmacy;
 PERFORM admin_set_subscription(f.pharmacy,f.plan,'active',ends,'Three-year administrative grant',expected);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=f.pharmacy AND status='active' AND subscription_ends_at=ends AND billing_choice='annual') THEN RAISE EXCEPTION 'Multi-year activation failed'; END IF;
 IF EXISTS(SELECT 1 FROM subscription_payments WHERE pharmacy_id=f.pharmacy) THEN RAISE EXCEPTION 'Access grant fabricated a payment'; END IF;
 PERFORM admin_set_subscription(f.pharmacy,f.plan,'active',ends,'Safe retry',expected);
 IF (SELECT count(*) FROM audit_logs WHERE pharmacy_id=f.pharmacy AND action='admin_subscription_changed')<>1 THEN RAISE EXCEPTION 'Retry duplicated audit'; END IF;
 denied:=false; BEGIN PERFORM admin_set_subscription(f.pharmacy,f.plan,'suspended',ends,'Stale edit',expected); EXCEPTION WHEN raise_exception THEN denied:=SQLERRM='Subscription changed. Refresh before saving your changes'; END;
 IF NOT denied THEN RAISE EXCEPTION 'Stale overwrite accepted'; END IF;
 SELECT jsonb_build_object('plan_id',plan_id,'status',status,'billing_choice',billing_choice,'trial_ends_at',trial_ends_at,'subscription_ends_at',subscription_ends_at) INTO expected FROM pharmacies WHERE id=f.pharmacy;
 denied:=false; BEGIN PERFORM admin_set_subscription(f.pharmacy,f.plan,'active',now()-interval '1 day','Invalid activation',expected); EXCEPTION WHEN raise_exception THEN denied:=true; END; IF NOT denied THEN RAISE EXCEPTION 'Past activation accepted'; END IF;
 PERFORM admin_set_subscription(f.pharmacy,f.plan,'expired',now()-interval '1 day','Expire access',expected);
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=f.pharmacy AND status='active' AND subscription_ends_at<now()) THEN RAISE EXCEPTION 'Derived expiry failed'; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',cashier,'role','authenticated')::text,true) FROM billing_fixture;
DO $$ DECLARE f record; denied boolean:=false; BEGIN SELECT * INTO f FROM billing_fixture;
 BEGIN PERFORM admin_set_subscription(f.pharmacy,f.plan,'active',now()+interval '5 years','Unauthorized grant','{}'); EXCEPTION WHEN raise_exception THEN denied:=SQLERRM='Administrator access required'; END;
 IF NOT denied THEN RAISE EXCEPTION 'Staff changed a subscription'; END IF;
 IF has_function_privilege('anon','public.admin_set_subscription(uuid,uuid,text,timestamp with time zone,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous execution exposed'; END IF;
END $$;
RESET ROLE;
SELECT 'PASS: three-year activation, no fabricated payment, audit, safe retry, stale-edit denial, derived expiry, non-admin denial and anonymous privilege checks' result;
ROLLBACK;
