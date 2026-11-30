BEGIN;
CREATE TEMP TABLE intelligence_test AS SELECT
 (SELECT user_id FROM user_roles WHERE role='super_admin' LIMIT 1) AS admin_id,
 (SELECT owner_id FROM pharmacies WHERE owner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=owner_id AND role='super_admin') LIMIT 1) AS owner_id,
 gen_random_uuid() AS saved_report, gen_random_uuid() AS staff_id,
 gen_random_uuid() AS business_id, gen_random_uuid() AS branch_id,gen_random_uuid() AS other_branch,gen_random_uuid() AS product_id,gen_random_uuid() AS batch_id;
GRANT SELECT ON intelligence_test TO authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true) FROM intelligence_test;
INSERT INTO auth.users(id,email,raw_user_meta_data,raw_app_meta_data,email_confirmed_at) SELECT staff_id,staff_id::text||'@rollback-intelligence.invalid','{}','{}',now() FROM intelligence_test;
INSERT INTO pharmacies(id,name,business_type,owner_id,status,billing_choice,trial_ends_at,plan_id) SELECT business_id,'ROLLBACK ONLY intelligence verification','pharmacy',owner_id,'trial','trial',now()+interval '30 days',(SELECT id FROM subscription_plans WHERE slug='starter') FROM intelligence_test;
INSERT INTO branches(id,pharmacy_id,name,code,is_active) SELECT branch_id,business_id,'Rollback branch','ROLLBACK',true FROM intelligence_test;
INSERT INTO branches(id,pharmacy_id,name,code,is_active) SELECT other_branch,business_id,'Rollback branch two','ROLLBACK2',true FROM intelligence_test;
INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,is_active,employment_status) SELECT business_id,staff_id,'cashier',branch_id,ARRAY[branch_id],true,'active' FROM intelligence_test;
UPDATE pharmacy_access_roles SET permissions=permissions||ARRAY['sales.discount'] WHERE pharmacy_id=(SELECT business_id FROM intelligence_test) AND legacy_role='cashier';
INSERT INTO products(id,pharmacy_id,name,sku,selling_price,cost_price,report_classification,report_unit_multiplier,report_base_unit) SELECT product_id,business_id,'Rollback reporting medicine','REPORT-TEST',100,40,'medicine',1,'tablet' FROM intelligence_test;
INSERT INTO inventory_batches(id,pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) SELECT batch_id,business_id,branch_id,product_id,'MANUFACTURER-TEST',10,40,current_date+365 FROM intelligence_test;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true) FROM intelligence_test;
DO $$ DECLARE b uuid; configuration jsonb; target uuid; result jsonb; report_id uuid:=(SELECT saved_report FROM intelligence_test); filters jsonb; BEGIN
 SELECT business_id INTO b FROM intelligence_test;
 configuration:=jsonb_build_object('shift_defaults',jsonb_build_object('show_modal',false,'require_active',true),'employee_policies',jsonb_build_object((SELECT staff_id::text FROM intelligence_test),jsonb_build_object('show_modal',false,'require_active',true)));
 PERFORM save_operational_settings(b,configuration,0);
 IF (operational_settings(b)->>'revision')::int<>1 THEN RAISE EXCEPTION 'Settings revision not stored'; END IF;
 BEGIN PERFORM save_operational_settings(b,configuration,0);RAISE EXCEPTION 'Stale settings allowed';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Settings changed%' THEN RAISE; END IF;END;
 BEGIN PERFORM save_operational_settings(b,jsonb_build_object('employee_policies',jsonb_build_object(gen_random_uuid()::text,jsonb_build_object('manager_access',true))),1);RAISE EXCEPTION 'Unknown employee accepted';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Employee belongs%' THEN RAISE; END IF;END;
 target:=save_sales_target(b,jsonb_build_object('name','Rollback daily target','amount',1000,'period','day','starts_on',current_date,'ends_on',current_date,'branch_id',(SELECT branch_id FROM intelligence_test)),NULL,0);
 IF target IS NULL THEN RAISE EXCEPTION 'Target not saved'; END IF;
 PERFORM save_report_preferences(b,'[{"id":"sales-ranking","visible":true}]','midnight-blue');
 IF NOT EXISTS(SELECT 1 FROM business_report_preferences WHERE pharmacy_id=b AND theme='midnight-blue') THEN RAISE EXCEPTION 'Theme did not persist'; END IF;
 filters:=jsonb_build_object('starts_on',current_date,'ends_on',current_date);
 result:=reporting_source(b,filters,'analytics',NULL);
 IF result->'sales'<>'[]'::jsonb OR result->'shifts'<>'[]'::jsonb THEN RAISE EXCEPTION 'Empty report invented rows'; END IF;
 result:=create_intelligence_report(b,filters,'midnight-blue','sales-ranking',report_id);
 PERFORM create_intelligence_report(b,filters,'midnight-blue','sales-ranking',report_id);
 IF (SELECT count(*) FROM generated_business_reports WHERE id=report_id)<>1 THEN RAISE EXCEPTION 'Duplicate report metadata'; END IF;
 PERFORM get_intelligence_report(report_id);
 BEGIN PERFORM reporting_source(b,filters||jsonb_build_object('branch_id',gen_random_uuid()),'analytics',NULL);RAISE EXCEPTION 'Unknown branch widened report';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Authorized financial%' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',staff_id,'role','authenticated')::text,true) FROM intelligence_test;
DO $$ DECLARE b uuid; policy jsonb; BEGIN
 SELECT business_id INTO b FROM intelligence_test;
 policy:=my_operation_policy(b,(SELECT branch_id FROM intelligence_test));
 IF (policy->>'show_modal')::boolean OR NOT (policy->>'require_active')::boolean THEN RAISE EXCEPTION 'Prompt visibility bypassed mandatory shift'; END IF;
 BEGIN PERFORM my_operation_policy(b,(SELECT other_branch FROM intelligence_test));RAISE EXCEPTION 'Other branch policy read';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Assigned business%' THEN RAISE; END IF;END;
 BEGIN PERFORM save_operational_settings(b,'{}',1);RAISE EXCEPTION 'Cashier wrote settings';EXCEPTION WHEN raise_exception OR insufficient_privilege THEN IF SQLERRM NOT LIKE '%denied%' AND SQLERRM NOT LIKE '%required%' THEN RAISE; END IF;END;
 IF EXISTS(SELECT 1 FROM generated_business_reports WHERE id=(SELECT saved_report FROM intelligence_test)) THEN RAISE EXCEPTION 'Cashier discovered another creator report in archive'; END IF;
 BEGIN PERFORM get_intelligence_report((SELECT saved_report FROM intelligence_test)); RAISE EXCEPTION 'Cashier reopened owner report'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Report not found%' THEN RAISE; END IF; END;
 BEGIN PERFORM get_intelligence_report_export((SELECT saved_report FROM intelligence_test)); RAISE EXCEPTION 'Cashier exported owner report'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Authorized report export required%' THEN RAISE; END IF; END;
 IF can_reconcile_shift(b,(SELECT branch_id FROM intelligence_test)) THEN RAISE EXCEPTION 'Cashier gained finance'; END IF;
 BEGIN PERFORM reporting_source(b,jsonb_build_object('starts_on',current_date,'ends_on',current_date),'analytics',NULL);RAISE EXCEPTION 'Cashier read reporting source';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Authorized financial%' THEN RAISE; END IF; END;
 BEGIN PERFORM create_sale(b,(SELECT branch_id FROM intelligence_test),jsonb_build_array(jsonb_build_object('product_id',(SELECT product_id FROM intelligence_test),'quantity',2)),'cash',20,'Rollback only');RAISE EXCEPTION 'Off-shift sale succeeded';EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE 'Start your assigned shift%' THEN RAISE; END IF; END;
 PERFORM manual_start_shift(b,(SELECT branch_id FROM intelligence_test),480,0,'Rollback drawer');
 PERFORM create_sale(b,(SELECT branch_id FROM intelligence_test),jsonb_build_array(jsonb_build_object('product_id',(SELECT product_id FROM intelligence_test),'quantity',2)),'cash',20,'Rollback only');
END $$;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true) FROM intelligence_test;
DO $$ DECLARE source jsonb; BEGIN
 source:=reporting_source((SELECT business_id FROM intelligence_test),jsonb_build_object('starts_on',current_date-1,'ends_on',current_date+1),'analytics',NULL);
 IF jsonb_array_length(source->'sales')<>1 OR (source->'sales'->0->>'total')::numeric<>180 OR source->'sales'->0->>'shift_id' IS NULL THEN RAISE EXCEPTION 'Attribution or net sale total incorrect'; END IF;
 IF (source->'sales'->0->'items'->0->>'unit_cost')::numeric<>40 OR source->'sales'->0->'items'->0->>'classification'<>'medicine' THEN RAISE EXCEPTION 'Reporting snapshot missing'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_function_privilege('anon','public.get_intelligence_report(uuid)','EXECUTE') OR has_function_privilege('anon','public.get_intelligence_report_export(uuid)','EXECUTE') OR has_function_privilege('anon','public.snapshot_sale_reporting()','EXECUTE') OR has_function_privilege('authenticated','public.snapshot_sale_item_reporting()','EXECUTE') THEN RAISE EXCEPTION 'Unexpected public API grant'; END IF;
END $$;
SELECT 'PASS: archive discovery, reopening/export denial, internal trigger grants; settings revision, invalid employee denial, targets, cross-device preferences, separate prompt/enforcement policies, branch denial and cashier financial restriction' AS result;
ROLLBACK;
