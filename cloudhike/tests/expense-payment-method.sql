-- Run in a development transaction and roll back the fixtures.
DO $$
DECLARE
  org uuid:=gen_random_uuid(); actor uuid; staff uuid; plan uuid;
  branch uuid:=gen_random_uuid(); op uuid; payload jsonb; method text; denied boolean;
BEGIN
 SELECT id INTO actor FROM profiles WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=profiles.id AND ur.role='super_admin') LIMIT 1;
 SELECT id INTO staff FROM profiles WHERE id<>actor AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=profiles.id AND ur.role='super_admin') LIMIT 1;
 SELECT id INTO plan FROM subscription_plans ORDER BY max_branches DESC LIMIT 1;
 PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('request.jwt.claim.sub',(SELECT user_id::text FROM user_roles WHERE role='super_admin' LIMIT 1),true);
 INSERT INTO pharmacies(id,name,owner_id,owner_name,business_type,plan_id,status,subscription_ends_at)
 VALUES(org,'Expense rollback fixture',actor,'Fixture','supplier',plan,'active',now()+interval '1 year');
 INSERT INTO branches(id,pharmacy_id,name,code) VALUES(branch,org,'Expense fixture','EXP');
 PERFORM seed_business_access(org);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 FOREACH method IN ARRAY ARRAY['cash','mobile','bank','cheque','others',NULL] LOOP
   op:=gen_random_uuid();
   payload:=jsonb_strip_nulls(jsonb_build_object('category','Transport','amount',123,'expense_date',current_date,'payment_method',method));
   PERFORM sync_offline_operation(op,org,NULL,'expense',payload,now());
   PERFORM sync_offline_operation(op,org,NULL,'expense',payload,now());
   IF (SELECT count(*) FROM expenses WHERE id=op AND pharmacy_id=org AND recorded_by=actor AND payment_method IS NOT DISTINCT FROM method)<>1 THEN
     RAISE EXCEPTION 'Expense method or retry failed';
   END IF;
 END LOOP;
 denied:=false;
 BEGIN
   PERFORM sync_offline_operation(gen_random_uuid(),org,NULL,'expense',payload||'{"payment_method":"invalid"}'::jsonb,now());
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM NOT LIKE '%Invalid expense payment method%' THEN RAISE; END IF;
   denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Invalid method accepted'; END IF;
 PERFORM set_config('request.jwt.claim.sub',staff::text,true);
 denied:=false;
 BEGIN
   PERFORM sync_offline_operation(gen_random_uuid(),org,NULL,'expense',payload,now());
 EXCEPTION WHEN insufficient_privilege OR raise_exception THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Foreign tenant accepted'; END IF;
END $$;
