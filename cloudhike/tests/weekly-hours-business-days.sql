-- Transactional fixtures only; production shifts, sales and emails are never altered.
BEGIN;
DO $$
DECLARE users uuid[]; admin_id uuid; plan uuid; org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); role_id uuid; s1 uuid; s2 uuid; n int; checks int:=0; snap jsonb; original jsonb; closed timestamptz; rules jsonb; week jsonb; report jsonb; d date; expected_start timestamptz; expected_end timestamptz; dst_org uuid:=gen_random_uuid(); original_history jsonb; test_definition text;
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


 rules:=shift_rules(org);
 BEGIN PERFORM save_shift_rules(org,rules||'{"turnover_time":"08:30"}'::jsonb);RAISE EXCEPTION 'Staff changed turnover';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Staff changed turnover' THEN RAISE;END IF;END;checks:=checks+1;
 BEGIN PERFORM business_day_summary(org,NULL,b1);RAISE EXCEPTION 'Staff read finance';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Staff read finance' THEN RAISE;END IF;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 SELECT jsonb_agg(jsonb_build_object('enabled',true,'open','08:00','close','22:00','always_open',false) ORDER BY i) INTO week FROM generate_series(0,6)i;
 PERFORM save_shift_rules(org,rules||jsonb_build_object('weekly',week,'turnover_time','08:30'));
 report:=business_day_summary(org,NULL,NULL);original_history:=report->'configuration_history';
 d:=((original_history->(jsonb_array_length(original_history)-1))->>'effective_day')::date;
 IF d<=(now() AT TIME ZONE 'Africa/Dar_es_Salaam')::date THEN RAISE EXCEPTION 'Cutover backdated';END IF;checks:=checks+1;
 IF shift_rules(org)->'weekly' IS DISTINCT FROM week THEN RAISE EXCEPTION 'Weekly schedule did not persist';END IF;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(org,rules||jsonb_build_object('weekly','[]'::jsonb));RAISE EXCEPTION 'Invalid weekly schedule accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Invalid weekly schedule accepted' THEN RAISE;END IF;END;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(org,rules||'{"turnover_time":"25:00"}'::jsonb);RAISE EXCEPTION 'Invalid cutoff accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Invalid cutoff accepted' THEN RAISE;END IF;END;checks:=checks+1;
 BEGIN PERFORM save_shift_rules(other_org,rules);RAISE EXCEPTION 'Foreign tenant changed';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Foreign tenant changed' THEN RAISE;END IF;END;checks:=checks+1;
 UPDATE pharmacies SET settings=jsonb_set(settings,'{operating_time_history}','[]'::jsonb) WHERE id=org;
 IF business_day_summary(org,NULL,NULL)->'configuration_history' IS DISTINCT FROM original_history THEN RAISE EXCEPTION 'Client rewrote history';END IF;checks:=checks+1;
 PERFORM save_shift_rules(org,shift_rules(org)-'weekly'-'turnover_time'-'operating_configured');
 IF shift_rules(org)->'weekly' IS DISTINCT FROM week OR shift_rules(org)->>'turnover_time'<>'08:30' THEN RAISE EXCEPTION 'Legacy save erased business time fields';END IF;checks:=checks+1;
 PERFORM save_shift_rules(org,shift_rules(org)||'{"turnover_time":"06:30"}'::jsonb);PERFORM save_shift_rules(org,shift_rules(org)||'{"turnover_time":"08:30"}'::jsonb);
 IF jsonb_array_length(business_day_summary(org,NULL,NULL)->'configuration_history')<>2 THEN RAISE EXCEPTION 'Superseded pending cutoff remained scheduled';END IF;checks:=checks+1;
 report:=business_day_summary(org,d-2,b1);
 IF report->>'turnover_time'<>'00:00' OR extract(epoch from((report->>'end_at')::timestamptz-(report->>'start_at')::timestamptz))<>86400 THEN RAISE EXCEPTION 'Historical calendar boundary changed';END IF;checks:=checks+1;
 expected_start:=(d+time '08:30') AT TIME ZONE 'Africa/Dar_es_Salaam';expected_end:=((d+1)+time '08:30') AT TIME ZONE 'Africa/Dar_es_Salaam';
 EXECUTE 'RESET ROLE';
 INSERT INTO sales(pharmacy_id,branch_id,cashier_id,subtotal,total,discount,tax,payment_status,payment_method,created_at,invoice_number) VALUES
 (org,b1,users[1],100,100,0,0,'paid','cash',expected_start-interval '1 second',gen_random_uuid()::text),
 (org,b1,users[1],200,200,0,0,'paid','cash',expected_start,gen_random_uuid()::text),
 (org,b1,users[1],300,300,0,0,'paid','cash',expected_end,gen_random_uuid()::text),
 (org,b1,users[1],400,400,0,0,'paid','cash',expected_end-interval '1 microsecond',gen_random_uuid()::text),
 (org,b2,users[1],1000,1000,0,0,'paid','cash',expected_start,gen_random_uuid()::text);
 EXECUTE 'SET LOCAL ROLE authenticated';report:=business_day_summary(org,d,b1);
 IF (report->>'sales')::numeric<>600 OR (report->>'transactions')::int<>2 OR (report->>'start_at')::timestamptz<>expected_start OR (report->>'end_at')::timestamptz<>expected_end THEN RAISE EXCEPTION 'Boundary or branch totals incorrect: %',report;END IF;checks:=checks+1;
 report:=business_day_summary(org,d,b1,true);IF (report->>'sales')::numeric<>300 OR report->>'turnover_time'<>'00:00' OR (report->>'start_at')::timestamptz<>(d+time '00:00') AT TIME ZONE 'Africa/Dar_es_Salaam' THEN RAISE EXCEPTION 'Calendar report redefined by custom cutoff';END IF;checks:=checks+1;
 IF (business_day_summary(org,d,NULL)->>'sales')::numeric<>1600 THEN RAISE EXCEPTION 'Business consolidated total incorrect';END IF;checks:=checks+1;
 EXECUTE 'RESET ROLE';
 SELECT pg_get_functiondef('public.business_day_summary(uuid,date,uuid,boolean)'::regprocedure) INTO test_definition;
 EXECUTE replace(test_definition,'now()',quote_literal(expected_start-interval '30 minutes')||'::timestamptz');
 EXECUTE 'SET LOCAL ROLE authenticated';report:=business_day_summary(org,NULL,b1);
 IF (report->>'day')::date<>d-1 OR (report->>'sales')::numeric<>100 THEN RAISE EXCEPTION 'Current report jumped into a future cutoff period: %',report;END IF;checks:=checks+1;
 EXECUTE 'RESET ROLE';EXECUTE test_definition;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true);
 INSERT INTO pharmacies(id,name,owner_name,owner_id,business_type,plan_id,status,trial_ends_at,settings) VALUES(dst_org,'DST rollback fixture','Fixture',users[3],'pharmacy',plan,'trial',now()+interval '15 days','{"shifts":{"timezone":"America/New_York"}}');
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[3],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 report:=business_day_summary(dst_org,'2026-03-08',NULL);IF extract(epoch from((report->>'end_at')::timestamptz-(report->>'start_at')::timestamptz))<>23*3600 THEN RAISE EXCEPTION 'Spring DST boundary incorrect';END IF;checks:=checks+1;
 report:=business_day_summary(dst_org,'2026-11-01',NULL);IF extract(epoch from((report->>'end_at')::timestamptz-(report->>'start_at')::timestamptz))<>25*3600 THEN RAISE EXCEPTION 'Autumn DST boundary incorrect';END IF;checks:=checks+1;
 BEGIN PERFORM business_day_summary(org,d,NULL);RAISE EXCEPTION 'Foreign tenant finance leaked';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Foreign tenant finance leaked' THEN RAISE;END IF;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('app.business_time_result',jsonb_build_object('passed',checks,'rollback',true)::text,true);
END $$;
SELECT current_setting('app.business_time_result')::jsonb AS result;
ROLLBACK;
