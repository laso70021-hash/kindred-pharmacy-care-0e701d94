-- Transactional fixtures only; production shifts, sales and emails are never altered.
BEGIN;
DO $$
DECLARE users uuid[]; admin_id uuid; plan uuid; org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); role_id uuid; s1 uuid; s2 uuid; n int; checks int:=0; snap jsonb; original jsonb; closed timestamptz; rules jsonb;
BEGIN
 SELECT user_id INTO admin_id FROM user_roles WHERE role='super_admin' LIMIT 1;
 SELECT array_agg(id) INTO users FROM (SELECT p.id FROM profiles p JOIN auth.users u ON u.id=p.id WHERE p.id<>admin_id AND u.email_confirmed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM employee_shifts s WHERE s.user_id=p.id AND s.ended_at IS NULL) ORDER BY p.created_at LIMIT 3)x;
 IF cardinality(users)<3 THEN RAISE EXCEPTION 'Three available fixture identities required'; END IF;
 SELECT id INTO plan FROM subscription_plans WHERE max_branches>=2 AND max_employees>=2 LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
 PERFORM set_config('app.registration_write','on',true);
 INSERT INTO pharmacies(id,name,owner_name,owner_id,business_type,plan_id,status,trial_ends_at) VALUES(org,'Shift rollback A','Fixture',users[1],'pharmacy',plan,'trial',now()+interval '15 days'),(other_org,'Shift rollback B','Fixture',users[3],'pharmacy',plan,'trial',now()+interval '15 days');
 INSERT INTO branches(id,pharmacy_id,name,code,is_main,is_active) VALUES(b1,org,'A1','A1',true,true),(b2,org,'A2','A2',false,true),(ob,other_org,'B1','B1',true,true);
 INSERT INTO pharmacy_access_roles(pharmacy_id,name,code,permissions,legacy_role) VALUES(org,'Shift test','shift_test',ARRAY['shifts.view','sales.pos'],'cashier') RETURNING id INTO role_id;
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,access_role_id,organization_access) VALUES(org,users[2],'cashier',b1,ARRAY[b1],role_id,false);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[2],'role','authenticated')::text,true); EXECUTE 'SET LOCAL ROLE authenticated';

 rules:=shift_rules(org);
 BEGIN PERFORM save_shift_rules(org,rules||'{"default_shift_minutes":360}'::jsonb);RAISE EXCEPTION 'Staff changed working hours';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Staff changed working hours' THEN RAISE;END IF;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 PERFORM save_shift_rules(org,rules||jsonb_build_object('default_shift_minutes',420,'employee_minutes',jsonb_build_object(users[2]::text,360)));
 IF (shift_rules(other_org)->>'default_shift_minutes') IS NOT NULL THEN RAISE EXCEPTION 'Settings leaked across tenants';END IF;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(org,rules||'{"default_shift_minutes":30}'::jsonb);RAISE EXCEPTION 'Invalid duration accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Invalid duration accepted' THEN RAISE;END IF;END;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(org,rules||jsonb_build_object('employee_minutes',jsonb_build_object(users[3]::text,360)));RAISE EXCEPTION 'Foreign employee accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Foreign employee accepted' THEN RAISE;END IF;END;checks:=checks+1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[2],'role','authenticated')::text,true);
 s1:=manual_start_shift(org,b1,900,0,NULL);
 SELECT scheduled_minutes INTO n FROM employee_shifts WHERE id=s1;IF n<>360 THEN RAISE EXCEPTION 'Employee chose duration instead of owner override: %',n;END IF;checks:=checks+1;
 SELECT minutes INTO n FROM shift_events WHERE shift_id=s1 AND action='start';IF n<>360 THEN RAISE EXCEPTION 'Start audit duration mismatch';END IF;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(other_org,rules);RAISE EXCEPTION 'Cross tenant save allowed';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Cross tenant save allowed' THEN RAISE;END IF;END;checks:=checks+1;
 PERFORM close_shift_checked(s1,0,'Fixture close',NULL,0,'{}'::jsonb);
 EXECUTE 'RESET ROLE';
 INSERT INTO employee_shifts(pharmacy_id,branch_id,user_id,status,started_at,ended_at,scheduled_minutes,handover_to,handover_cash) VALUES(org,b1,users[1],'transferred',now()-interval '1 hour',now(),900,users[2],0) RETURNING id INTO s1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[2],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 s2:=accept_handover(s1,0,'Fixture receipt',900);
 SELECT scheduled_minutes INTO n FROM employee_shifts WHERE id=s2;IF n<>360 THEN RAISE EXCEPTION 'Handover accepted employee duration';END IF;checks:=checks+1;
 SELECT minutes INTO n FROM shift_events WHERE shift_id=s2 AND action='start';IF n<>360 THEN RAISE EXCEPTION 'Handover audit duration mismatch';END IF;checks:=checks+1;
 EXECUTE 'RESET ROLE';
 BEGIN UPDATE employee_shifts SET scheduled_minutes=900 WHERE id=s2;RAISE EXCEPTION 'Non-owner duration update allowed';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Non-owner duration update allowed' THEN RAISE;END IF;END;checks:=checks+1;
 RAISE NOTICE '% owner-duration checks passed',checks;
END $$;
ROLLBACK;
