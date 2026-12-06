-- Transactional fixtures only; production shifts, sales and emails are never altered.
BEGIN;
DO $$
DECLARE users uuid[]; admin_id uuid; plan uuid; org uuid:=gen_random_uuid(); other_org uuid:=gen_random_uuid(); b1 uuid:=gen_random_uuid(); b2 uuid:=gen_random_uuid(); ob uuid:=gen_random_uuid(); role_id uuid; s1 uuid; s2 uuid; n int; checks int:=0; snap jsonb; original jsonb; closed timestamptz; rules jsonb; week jsonb; report jsonb; d date; expected_start timestamptz; expected_end timestamptz; dst_org uuid:=gen_random_uuid(); original_history jsonb; test_definition text; product uuid:=gen_random_uuid(); batch uuid:=gen_random_uuid(); sale uuid; document uuid;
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



 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 INSERT INTO products(id,pharmacy_id,name,sku,selling_price,cost_price,is_active) VALUES(product,org,'Invoice fixture',gen_random_uuid()::text,100,50,true);
 INSERT INTO inventory_batches(id,pharmacy_id,product_id,branch_id,batch_number,quantity,cost_per_unit,expiry_date,received_date) VALUES(batch,org,product,b1,'Fixture',5,50,current_date+365,current_date);
 EXECUTE 'SET LOCAL ROLE authenticated';
 sale:=create_sale(org,b1,jsonb_build_array(jsonb_build_object('product_id',product,'quantity',2)),'cash',0,NULL);
 document:=create_business_document(org,'invoice',jsonb_build_object('source_sale_id',sale));
 IF NOT EXISTS(SELECT 1 FROM business_documents WHERE id=document AND source_sale_id=sale AND total=200 AND status='paid' AND jsonb_array_length(items)=1 AND (items->0->>'quantity')::numeric=2) THEN RAISE EXCEPTION 'Sale invoice values wrong';END IF;checks:=checks+1;
 document:=create_business_document(org,'invoice',jsonb_build_object('source_sale_id',sale));
 IF NOT EXISTS(SELECT 1 FROM business_documents WHERE id=document AND doc_number='INV-000002') THEN RAISE EXCEPTION 'Repeated invoice numbering wrong';END IF;checks:=checks+1;
 IF (SELECT quantity FROM inventory_batches WHERE id=batch)<>3 THEN RAISE EXCEPTION 'Document creation moved stock again';END IF;checks:=checks+1;
 BEGIN PERFORM create_business_document(other_org,'invoice',jsonb_build_object('source_sale_id',sale));RAISE EXCEPTION 'Foreign business document created';EXCEPTION WHEN insufficient_privilege THEN NULL;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[3],'role','authenticated')::text,true);EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM create_business_document(other_org,'invoice',jsonb_build_object('source_sale_id',sale));RAISE EXCEPTION 'Foreign sale read';EXCEPTION WHEN raise_exception THEN IF SQLERRM='Foreign sale read' THEN RAISE;END IF;END;checks:=checks+1;
 EXECUTE 'RESET ROLE';PERFORM set_config('app.document_fix_result',jsonb_build_object('passed',checks,'rollback',true)::text,true);
END $$;
SELECT current_setting('app.document_fix_result')::jsonb AS result;
ROLLBACK;
