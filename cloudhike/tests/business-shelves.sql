-- Transactional fixtures only; production shifts, sales and emails are never altered.
BEGIN;
DO $$
DECLARE users uuid[]; admin_id uuid; plan uuid; org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); role_id uuid; s1 uuid; s2 uuid; n int; checks int:=0; snap jsonb; original jsonb; closed timestamptz; rules jsonb; week jsonb; report jsonb; d date; expected_start timestamptz; expected_end timestamptz; dst_org uuid:=gen_random_uuid(); original_history jsonb; test_definition text; shelf uuid; other_shelf uuid; payload jsonb; saved_rules jsonb;
BEGIN
 SELECT user_id INTO admin_id FROM user_roles WHERE role='super_admin' LIMIT 1;
 SELECT array_agg(id) INTO users FROM (SELECT p.id FROM profiles p JOIN auth.users u ON u.id=p.id WHERE p.id<>admin_id AND NOT EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=p.id AND r.role='super_admin') AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM employee_shifts s WHERE s.user_id=p.id AND s.ended_at IS NULL) ORDER BY p.created_at LIMIT 3)x;
 IF cardinality(users)<3 THEN RAISE EXCEPTION 'Three available fixture identities required'; END IF;
 SELECT id INTO plan FROM subscription_plans WHERE max_branches>=2 AND max_employees>=2 LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
 PERFORM set_config('app.registration_write','on',true);
 INSERT INTO pharmacies(id,name,owner_name,owner_id,business_type,plan_id,status,trial_ends_at) VALUES(org,'Shift rollback A','Fixture',users[1],'pharmacy',plan,'trial',now()+interval '15 days'),(other_org,'Shift rollback B','Fixture',users[3],'pharmacy',plan,'trial',now()+interval '15 days');
 INSERT INTO branches(id,pharmacy_id,name,code,is_main,is_active) VALUES(b1,org,'A1','A1',true,true),(b2,org,'A2','A2',false,true),(ob,other_org,'B1','B1',true,true);
 INSERT INTO pharmacy_access_roles(pharmacy_id,name,code,permissions,legacy_role) VALUES(org,'Shift test','shift_test',ARRAY['shifts.view','sales.pos'],'cashier') RETURNING id INTO role_id;
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,access_role_id,organization_access) VALUES(org,users[2],'cashier',b1,ARRAY[b1],role_id,false);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[2],'role','authenticated')::text,true); EXECUTE 'SET LOCAL ROLE authenticated';



 payload:=jsonb_build_object('name','Counter shelf','code','a1','description','Near counter','branch_id',b1,'is_active',true);
 BEGIN PERFORM save_business_shelf(org,payload,NULL);RAISE EXCEPTION 'Staff changed shelves';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM save_shift_rules(org,shift_rules(org)||'{"default_shift_minutes":420}'::jsonb);saved_rules:=shift_rules(org);
 shelf:=save_business_shelf(org,payload,NULL);
 IF NOT EXISTS(SELECT 1 FROM pharmacies p CROSS JOIN LATERAL jsonb_array_elements(p.settings->'shelves') s WHERE p.id=org AND s->>'id'=shelf::text AND s->>'code'='A1') THEN RAISE EXCEPTION 'Shelf not persisted';END IF;checks:=checks+1;
 BEGIN PERFORM save_business_shelf(org,payload,NULL);RAISE EXCEPTION 'Duplicate code accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Duplicate code accepted' THEN RAISE;END IF;END;checks:=checks+1;
 other_shelf:=save_business_shelf(org,payload||jsonb_build_object('branch_id',b2),NULL);checks:=checks+1;
 PERFORM save_business_shelf(org,payload||'{"name":"Updated shelf","is_active":false}'::jsonb,shelf);
 IF NOT EXISTS(SELECT 1 FROM pharmacies p CROSS JOIN LATERAL jsonb_array_elements(p.settings->'shelves') s WHERE p.id=org AND s->>'id'=shelf::text AND s->>'name'='Updated shelf' AND NOT (s->>'is_active')::boolean) OR (SELECT jsonb_array_length(settings->'shelves') FROM pharmacies WHERE id=org)<>2 THEN RAISE EXCEPTION 'Update/archive lost shelves';END IF;checks:=checks+1;
 PERFORM save_business_shelf(org,payload,shelf);
 IF NOT EXISTS(SELECT 1 FROM audit_logs WHERE pharmacy_id=org AND entity='shelves' AND entity_id=shelf::text AND action='archived') THEN RAISE EXCEPTION 'Archive audit missing';END IF;checks:=checks+1;
 IF shift_rules(org) IS DISTINCT FROM saved_rules THEN RAISE EXCEPTION 'Shelf save changed operating rules';END IF;checks:=checks+1;
 BEGIN PERFORM save_business_shelf(org,payload||jsonb_build_object('branch_id',ob),NULL);RAISE EXCEPTION 'Foreign branch accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Foreign branch accepted' THEN RAISE;END IF;END;checks:=checks+1;
 BEGIN PERFORM save_business_shelf(other_org,payload,NULL);RAISE EXCEPTION 'Foreign business accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 BEGIN PERFORM save_business_shelf(org,payload,gen_random_uuid());RAISE EXCEPTION 'Unknown shelf updated';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Unknown shelf updated' THEN RAISE;END IF;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';UPDATE branches SET is_active=false WHERE id=b1;EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM save_business_shelf(org,payload,shelf);RAISE EXCEPTION 'Active shelf in closed branch accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Active shelf in closed branch accepted' THEN RAISE;END IF;END;checks:=checks+1;
 PERFORM save_business_shelf(org,payload||'{"is_active":false}'::jsonb,shelf);checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);UPDATE pharmacies SET trial_ends_at=now()-interval '1 day' WHERE id=org;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM save_business_shelf(org,payload,other_shelf);RAISE EXCEPTION 'Expired shelf update allowed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('app.shelves_test_result',jsonb_build_object('passed',checks,'rollback',true)::text,true);
END $$;
SELECT current_setting('app.shelves_test_result')::jsonb AS result;
ROLLBACK;
