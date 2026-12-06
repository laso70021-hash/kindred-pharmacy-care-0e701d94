-- Transactional fixtures only; production shifts, sales and emails are never altered.
BEGIN;
DO $$
DECLARE users uuid[]; admin_id uuid; plan uuid; org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); role_id uuid; s1 uuid; s2 uuid; n int; checks int:=0; snap jsonb; original jsonb; closed timestamptz; rules jsonb; week jsonb; report jsonb; d date; expected_start timestamptz; expected_end timestamptz; dst_org uuid:=gen_random_uuid(); original_history jsonb; test_definition text; payload jsonb; profile jsonb; saved_rules jsonb; field text; bad jsonb;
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



 payload:='{"name":"Profile fixture","owner_name":"Fixture","email":"fixture@example.test","phone":"+255712345678","address":"Shop address","city":"Dar es Salaam","country":"Tanzania","website":"https://example.test/shop","whatsapp":"+255712345678","instagram":"https://www.instagram.com/fixture","facebook":"https://www.facebook.com/fixture","landmarks":"Next to the clinic","latitude":"-6.7906","longitude":"39.2632"}'::jsonb;
 BEGIN PERFORM save_business_entry(org,'settings',payload,org);RAISE EXCEPTION 'Staff changed business profile';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM save_shift_rules(org,shift_rules(org)||'{"default_shift_minutes":420}'::jsonb);saved_rules:=shift_rules(org);
 PERFORM save_business_entry(org,'settings',payload||jsonb_build_object('owner_id',users[3],'status','active'),org);
 SELECT settings->'business_profile' INTO profile FROM pharmacies WHERE id=org;
 IF profile->>'latitude'<>'-6.7906' OR profile->>'website'<>'https://example.test/shop' OR profile->>'whatsapp'<>'+255712345678' THEN RAISE EXCEPTION 'Profile did not persist';END IF;checks:=checks+1;
 IF shift_rules(org) IS DISTINCT FROM saved_rules THEN RAISE EXCEPTION 'Profile save changed operating settings';END IF;checks:=checks+1;
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=org AND owner_id=users[1] AND status='trial') THEN RAISE EXCEPTION 'Profile changed ownership or billing';END IF;checks:=checks+1;
 FOR bad IN SELECT value FROM jsonb_array_elements('[{"role":"super_admin"},{"landmarks":{"invalid":true}}]'::jsonb) LOOP
  BEGIN UPDATE pharmacies SET settings=jsonb_set(settings,'{business_profile}',bad) WHERE id=org;RAISE EXCEPTION 'Unallowlisted or non-text profile accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Unallowlisted or non-text profile accepted' THEN RAISE;END IF;END;checks:=checks+1;
 END LOOP;
 FOR bad IN SELECT value FROM jsonb_array_elements('[{"website":"javascript:alert(1)"},{"website":"https://user:password@example.test"},{"instagram":"https://instagram.com.evil.test/fixture"},{"whatsapp":"0712345678"},{"latitude":"91"},{"longitude":"181"},{"longitude":""}]'::jsonb) LOOP
  BEGIN PERFORM save_business_entry(org,'settings',payload||bad||'{"name":"Must not persist"}'::jsonb,org);RAISE EXCEPTION 'Invalid profile accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Invalid profile accepted' THEN RAISE;END IF;END;
  IF (SELECT name FROM pharmacies WHERE id=org)<>'Profile fixture' THEN RAISE EXCEPTION 'Failed profile save partially committed';END IF;checks:=checks+1;
 END LOOP;
 BEGIN PERFORM save_business_entry(other_org,'settings',payload,other_org);RAISE EXCEPTION 'Cross tenant profile update allowed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 BEGIN PERFORM save_business_entry(org,'settings',payload,other_org);RAISE EXCEPTION 'Cross tenant record id allowed';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Cross tenant record id allowed' THEN RAISE;END IF;END;checks:=checks+1;
 PERFORM save_business_entry(org,'settings',payload-ARRAY['website','whatsapp','instagram','facebook','landmarks','latitude','longitude'],org);
 IF (SELECT settings->'business_profile' FROM pharmacies WHERE id=org) IS DISTINCT FROM profile THEN RAISE EXCEPTION 'Legacy client erased new fields';END IF;checks:=checks+1;
 PERFORM save_business_entry(org,'settings',payload||'{"website":"","whatsapp":"","instagram":"","facebook":"","landmarks":"","latitude":"","longitude":""}'::jsonb,org);
 IF (SELECT settings->'business_profile'->>'latitude' FROM pharmacies WHERE id=org)<>'' THEN RAISE EXCEPTION 'Optional profile clear failed';END IF;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM save_business_entry(other_org,'settings',payload,other_org);
 IF (SELECT settings ? 'shifts' FROM pharmacies WHERE id=other_org) THEN RAISE EXCEPTION 'Contact update manufactured business hours';END IF;checks:=checks+1;
 EXECUTE 'RESET ROLE';UPDATE pharmacies SET trial_ends_at=now()-interval '1 day' WHERE id=org;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM save_business_entry(org,'settings',payload,org);RAISE EXCEPTION 'Expired account updated profile';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('app.profile_test_result',jsonb_build_object('passed',checks,'rollback',true)::text,true);
END $$;
SELECT current_setting('app.profile_test_result')::jsonb AS result;
ROLLBACK;
