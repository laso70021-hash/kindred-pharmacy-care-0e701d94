BEGIN;
CREATE TEMP TABLE checkout_test AS SELECT
 (SELECT user_id FROM user_roles WHERE role='super_admin' LIMIT 1) AS admin_id,
 (SELECT owner_id FROM pharmacies WHERE owner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=owner_id AND role='super_admin') LIMIT 1) AS owner_id,
 (SELECT m.user_id FROM pharmacy_memberships m WHERE NOT EXISTS(SELECT 1 FROM pharmacies WHERE owner_id=m.user_id) AND NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=m.user_id AND role='super_admin') LIMIT 1) AS staff_id,
 gen_random_uuid() AS business_id;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM checkout_test WHERE admin_id IS NULL OR owner_id IS NULL OR staff_id IS NULL) THEN RAISE EXCEPTION 'Test identities unavailable'; END IF; END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true) FROM checkout_test;
INSERT INTO pharmacies(id,name,business_type,owner_id,status,billing_choice,plan_id) SELECT business_id,'ROLLBACK ONLY checkout verification','pharmacy',owner_id,'trial','trial',(SELECT id FROM subscription_plans WHERE slug='starter') FROM checkout_test;
GRANT SELECT ON checkout_test TO authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true) FROM checkout_test;
SET LOCAL ROLE authenticated;
SELECT admin_save_checkout_settings('[{"method":"mpesa","number":"TEST ONLY","name":"Rollback test"}]','','Verification only');
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true) FROM checkout_test;
DO $$ DECLARE b uuid; q jsonb; p uuid; BEGIN
 SELECT business_id INTO b FROM checkout_test;
 q:=subscription_checkout_quote(b,'starter',12); IF (q->>'amount')::numeric<>165000 THEN RAISE EXCEPTION 'First year incorrect'; END IF;
 q:=subscription_checkout_quote(b,'starter',24); IF (q->>'amount')::numeric<>345000 THEN RAISE EXCEPTION 'Two year incorrect'; END IF;
 q:=subscription_checkout_quote(b,'starter',1); IF (q->>'amount')::numeric<>15000 THEN RAISE EXCEPTION 'Monthly incorrect'; END IF;
 BEGIN PERFORM submit_subscription_checkout(b,'starter',24,'mpesa','test','',1); RAISE EXCEPTION 'Tampered amount accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Price changed%' THEN RAISE; END IF; END;
 p:=submit_subscription_checkout(b,'starter',24,'mpesa','test','',345000);
 BEGIN PERFORM submit_subscription_checkout(b,'starter',24,'mpesa','test duplicate','',345000); RAISE EXCEPTION 'Duplicate pending accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'A payment is already%' THEN RAISE; END IF; END;
 IF (SELECT status FROM subscription_payments WHERE id=p)<>'pending' OR (SELECT period_months FROM subscription_payments WHERE id=p)<>24 THEN RAISE EXCEPTION 'Payment not pending or incorrect term'; END IF;
 IF (SELECT status FROM pharmacies WHERE id=b)<>'trial' THEN RAISE EXCEPTION 'Proof activated account'; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true) FROM checkout_test;
SELECT review_subscription_payment(p.id,'confirm','Rollback-only verification') FROM subscription_payments p JOIN checkout_test t ON t.business_id=p.pharmacy_id;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true) FROM checkout_test;
DO $$ DECLARE q jsonb; BEGIN q:=subscription_checkout_quote((SELECT business_id FROM checkout_test),'starter',12); IF (q->>'amount')::numeric<>180000 OR (q->>'first_year_offer')::boolean THEN RAISE EXCEPTION 'Renewal offer repeated'; END IF; END $$;
DO $$ DECLARE other_id uuid; BEGIN
 SELECT id INTO other_id FROM pharmacies WHERE owner_id<>(SELECT owner_id FROM checkout_test) LIMIT 1;
 IF other_id IS NOT NULL THEN BEGIN PERFORM subscription_checkout_quote(other_id,'starter',12); RAISE EXCEPTION 'Cross-tenant quote allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Business owner required' THEN RAISE; END IF; END; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true) FROM checkout_test;
DO $$ DECLARE b uuid:=gen_random_uuid(); expected timestamptz; BEGIN
 INSERT INTO pharmacies(id,name,business_type,owner_id,status,billing_choice,plan_id) SELECT b,'ROLLBACK ONLY monthly registration','pharmacy',owner_id,'pending','annual',(SELECT id FROM subscription_plans WHERE slug='starter') FROM checkout_test;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT owner_id FROM checkout_test),'role','authenticated')::text,true);
 PERFORM submit_subscription_checkout(b,'starter',1,'mpesa','monthly registration test','',15000);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT admin_id FROM checkout_test),'role','authenticated')::text,true);
 PERFORM review_registration(b,'approve','Rollback only');
 SELECT subscription_ends_at INTO expected FROM pharmacies WHERE id=b;
 IF expected<now()+interval '27 days' OR expected>now()+interval '32 days' THEN RAISE EXCEPTION 'Registration ignored monthly term'; END IF;
 PERFORM review_registration(b,'approve','Safe retry');
 IF expected IS DISTINCT FROM (SELECT subscription_ends_at FROM pharmacies WHERE id=b) THEN RAISE EXCEPTION 'Approval retry extended access'; END IF;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',staff_id,'role','authenticated')::text,true) FROM checkout_test;
DO $$ BEGIN
 BEGIN PERFORM subscription_checkout_quote((SELECT business_id FROM checkout_test),'starter',12); RAISE EXCEPTION 'Staff quoted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Business owner required' THEN RAISE; END IF; END;
 BEGIN PERFORM get_subscription_checkout_settings(); RAISE EXCEPTION 'Staff read settings'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Business owner required' THEN RAISE; END IF; END;
 BEGIN PERFORM admin_save_checkout_settings('[]','',''); RAISE EXCEPTION 'Staff wrote settings'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Administrator required' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM subscription_payments p JOIN checkout_test t ON t.business_id=p.pharmacy_id) THEN RAISE EXCEPTION 'Staff read payment history'; END IF;
END $$;
RESET ROLE;
SELECT 'PASS: first-year, renewal, monthly and multi-year prices; tamper/duplicate denial; owner-only checkout; admin-only settings; staff RLS; no activation before confirmation' AS result;
ROLLBACK;
