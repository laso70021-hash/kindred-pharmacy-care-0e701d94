-- Run against the connected project with an administrative SQL connection.
-- Real user identities supply JWT subjects; every business/test row is rolled back.
BEGIN;
DO $$
DECLARE
 users uuid[]; plan uuid; org uuid:=gen_random_uuid(); supplier uuid:=gen_random_uuid();
 hq uuid:=gen_random_uuid(); pongwe uuid:=gen_random_uuid(); miko uuid:=gen_random_uuid(); warehouse uuid:=gen_random_uuid();
 product_a uuid:=gen_random_uuid(); product_b uuid:=gen_random_uuid(); catalogue_only uuid:=gen_random_uuid(); supplier_product uuid:=gen_random_uuid();
 rx_hq uuid:=gen_random_uuid(); rx_miko uuid:=gen_random_uuid(); member uuid; dispenser uuid; custom uuid; transfer uuid; sale uuid; wholesale uuid;
 n bigint; q bigint; result jsonb; checks integer:=0; fixture_name text:='RBAC rollback fixture '||gen_random_uuid();
BEGIN
 SELECT array_agg(id) INTO users FROM (SELECT p.id FROM public.profiles p WHERE NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.id AND r.role='super_admin') AND NOT EXISTS(SELECT 1 FROM public.employee_shifts s WHERE s.user_id=p.id AND s.ended_at IS NULL) ORDER BY p.created_at LIMIT 6) p;
 IF cardinality(users)<6 THEN RAISE EXCEPTION 'Six existing non-admin test identities without open shifts are required'; END IF;
 SELECT id INTO plan FROM subscription_plans WHERE max_branches>=3 AND max_employees>=5 AND has_delivery_management ORDER BY max_branches DESC LIMIT 1;
 IF plan IS NULL THEN RAISE EXCEPTION 'No suitable fixture plan'; END IF;
 PERFORM set_config('request.jwt.claims','{}',true);
 PERFORM set_config('app.registration_write','on',true);
 INSERT INTO pharmacies(id,name,owner_id,owner_name,business_type,plan_id,status,subscription_ends_at) VALUES(org,fixture_name,users[1],'Fixture owner','pharmacy',plan,'active',now()+interval '1 year'),(supplier,fixture_name||' supplier',users[6],'Supplier owner','supplier',plan,'active',now()+interval '1 year');
 INSERT INTO branches(id,pharmacy_id,name,code,is_main,is_active) VALUES(hq,org,'HQ','HQ',true,true),(pongwe,org,'Pongwe City','PON',false,true),(miko,org,'Mikocheni','MIK',false,true),(warehouse,supplier,'Supplier warehouse','WH',true,true);
 INSERT INTO products(id,pharmacy_id,name,sku,unit_of_measurement,cost_price,selling_price,min_stock_level,is_active) VALUES(product_a,org,'Fixture A','A','tablet',10,20,5,true),(product_b,org,'Pongwe only','B','tablet',5,15,3,true),(catalogue_only,org,'Catalogue only','C','tablet',8,30,1,true),(supplier_product,supplier,'Fixture A','SA','tablet',4,10,1,true);
 INSERT INTO inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date) VALUES(org,hq,product_a,'A-HQ',0,10,current_date+365),(org,pongwe,product_a,'A-PON',50,10,current_date+365),(org,miko,product_a,'A-MIK',20,10,current_date+365),(org,pongwe,product_b,'B-PON',0,5,current_date+365),(supplier,warehouse,supplier_product,'SUP',10,4,current_date+365);
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids) VALUES(org,users[2],'cashier',pongwe,ARRAY[pongwe]),(org,users[3],'pharmacist',miko,ARRAY[miko]),(org,users[4],'manager',hq,ARRAY[hq]);
 SELECT id INTO dispenser FROM pharmacy_access_roles WHERE pharmacy_id=org AND code='dispenser';
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,branch_id,branch_ids,access_role_id) VALUES(org,users[5],'pharmacist',pongwe,ARRAY[pongwe],dispenser) RETURNING id INTO member;
 INSERT INTO prescriptions(id,pharmacy_id,branch_id,patient_name,created_by,items,status) VALUES(rx_hq,org,hq,'Fixture patient',users[1],jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',1)),'pending'),(rx_miko,org,miko,'Fixture patient',users[1],jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',1)),'pending');

 -- Owner sees three distinct inventories and an explicit aggregate.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 SELECT count(*) INTO n FROM workspace_products(org,ARRAY[hq],false); IF n<>1 THEN RAISE EXCEPTION 'HQ catalogue leak: %',n; END IF; checks:=checks+1;
 SELECT (p->>'cost_price')::numeric INTO q FROM workspace_products(org,ARRAY[hq],false) p; IF q<>10 THEN RAISE EXCEPTION 'Owner price read failed'; END IF; checks:=checks+1;
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[hq]) b; IF q<>0 THEN RAISE EXCEPTION 'HQ borrowed another branch stock'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM workspace_products(org,ARRAY[pongwe],false); IF n<>2 THEN RAISE EXCEPTION 'Pongwe inventory membership failed'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM workspace_products(org,ARRAY[miko],false); IF n<>1 THEN RAISE EXCEPTION 'Mikocheni inventory membership failed'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM workspace_products(org,NULL,false); IF n<>2 THEN RAISE EXCEPTION 'Aggregate included catalogue-only rows'; END IF; checks:=checks+1;

 -- A cashier cannot recover private prices or another branch/tenant directly.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[2],'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM branches WHERE pharmacy_id=org; IF n<>1 THEN RAISE EXCEPTION 'Cashier branch read leak'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM products WHERE pharmacy_id IN (org,supplier); IF n<>0 THEN RAISE EXCEPTION 'Private product prices leaked'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM inventory_batches WHERE pharmacy_id IN (org,supplier); IF n<>0 THEN RAISE EXCEPTION 'Private batch costs leaked'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM workspace_products(org,ARRAY[pongwe],false) p WHERE p->>'cost_price' IS NOT NULL; IF n<>0 THEN RAISE EXCEPTION 'RPC buying price leak'; END IF; checks:=checks+1;
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[pongwe]) b; IF q<>50 THEN RAISE EXCEPTION 'Cashier quantity read failed'; END IF; checks:=checks+1;
 BEGIN PERFORM workspace_batches(org,ARRAY[miko]); RAISE EXCEPTION 'Unauthorized branch accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 BEGIN PERFORM workspace_products(supplier,ARRAY[warehouse],false); RAISE EXCEPTION 'Unauthorized supplier accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 BEGIN PERFORM workspace_batches(org,NULL); RAISE EXCEPTION 'Unauthorized aggregate accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 UPDATE pharmacy_memberships SET role='manager' WHERE pharmacy_id=org AND user_id=users[2]; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Self privilege escalation'; END IF; checks:=checks+1;
 BEGIN INSERT INTO sales(pharmacy_id,branch_id,invoice_number,total) VALUES(org,pongwe,'FORGED',0); RAISE EXCEPTION 'Direct sale insert accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 BEGIN PERFORM correct_batch_stock(org,(SELECT id FROM inventory_batches WHERE product_id=product_a LIMIT 1),999,'forged'); RAISE EXCEPTION 'Cashier adjusted inventory'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 PERFORM start_shift(org,pongwe,60,0,'Fixture');
 sale:=create_sale(org,pongwe,jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',1)),'cash',0,'fixture');
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[pongwe]) b WHERE b->>'product_id'=product_a::text; IF q<>49 THEN RAISE EXCEPTION 'POS did not debit the selected branch once'; END IF; checks:=checks+1;
 BEGIN PERFORM create_sale(org,hq,jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',1)),'cash',0,'forged'); RAISE EXCEPTION 'Cross-branch sale accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;

 -- Pharmacists cannot reject or dispense a prescription in an unassigned branch.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[3],'role','authenticated')::text,true);
 BEGIN PERFORM review_prescription(rx_hq,'reject','cash','forged'); RAISE EXCEPTION 'Cross-branch rejection accepted'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 PERFORM start_shift(org,miko,60,0,'Fixture');
 PERFORM review_prescription(rx_miko,'dispense','cash','fixture');
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[miko]) b; IF q<>19 THEN RAISE EXCEPTION 'Dispensing stock regression'; END IF; checks:=checks+1;
 BEGIN UPDATE products SET selling_price=0 WHERE id=product_a; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'Unauthorized price update accepted'; END IF; checks:=checks+1; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;

 -- Branch manager can receive into HQ but cannot inspect Pongwe.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[4],'role','authenticated')::text,true);
 BEGIN PERFORM workspace_batches(org,ARRAY[pongwe]); RAISE EXCEPTION 'Manager read another branch'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 PERFORM save_business_entry(org,'batches',jsonb_build_object('product_sku','A','branch_code','HQ','batch_number','HQ-RECEIPT','quantity','10','cost_per_unit','10','expiry_date',(current_date+365)::text),NULL);
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[hq]) b; IF q<>10 THEN RAISE EXCEPTION 'Branch receipt regression'; END IF; checks:=checks+1;

 -- Transfer workflow moves stock once between two explicit branches.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 transfer:=request_stock_transfer(org,pongwe,hq,jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',2)),'normal','fixture',NULL);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 PERFORM review_stock_transfer(transfer,'approve',hq,'[]'::jsonb,'fixture');
 PERFORM dispatch_stock_transfer(transfer,'fixture');
 PERFORM set_staff_access(org,member,dispenser,ARRAY[pongwe],false,jsonb_build_object(pongwe::text,(SELECT to_jsonb(permissions||ARRAY['inventory.receive']) FROM pharmacy_access_roles WHERE id=dispenser)),true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 PERFORM receive_stock_transfer(transfer,'[]'::jsonb,'fixture');
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[pongwe]) b WHERE b->>'product_id'=product_a::text; IF q<>51 THEN RAISE EXCEPTION 'Transfer destination mismatch'; END IF; checks:=checks+1;
 SELECT count(*) INTO n FROM stock_transfer_batches WHERE item_id IN (SELECT id FROM stock_transfer_items WHERE transfer_id=transfer); IF n<>0 THEN RAISE EXCEPTION 'Buying prices leaked through transfer allocations'; END IF; checks:=checks+1;

 -- Custom roles and immediate revocation do not depend on refreshed JWT claims.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 custom:=save_access_profile(org,'Fixture custom',ARRAY['dashboard.view','branches.view','inventory.view','products.view','prices.selling'],NULL);
 PERFORM set_staff_access(org,member,custom,ARRAY[pongwe],false,'{}',true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 PERFORM workspace_batches(org,ARRAY[pongwe]); checks:=checks+1;
 BEGIN PERFORM create_sale(org,pongwe,jsonb_build_array(jsonb_build_object('product_id',product_a,'quantity',1)),'cash',0,'forged'); RAISE EXCEPTION 'Custom role inherited manager permissions'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims','{}',true);
 UPDATE pharmacy_access_roles SET permissions=ARRAY['dashboard.view','branches.view'],updated_at=clock_timestamp() WHERE id=custom;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM workspace_batches(org,ARRAY[pongwe]); RAISE EXCEPTION 'Revocation required JWT refresh'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims','{}',true);
 UPDATE pharmacy_memberships SET is_active=false,employment_status='inactive' WHERE id=member;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.user_belongs_to_pharmacy(org) OR public.can_access_branch(org,pongwe) THEN RAISE EXCEPTION 'Suspension did not revoke access'; END IF; checks:=checks+1;

 -- Product import/edit and procurement retain the existing transactional paths.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 result:=import_business_rows(org,'products',jsonb_build_array(jsonb_build_object('name','Imported fixture','sku','IMP','unit_of_measurement','tablet','selling_price','40','cost_price','20')),fixture_name,'fixture.csv');
 IF result->>'status'<>'completed' THEN RAISE EXCEPTION 'Product import regression: %',result; END IF; checks:=checks+1;
 PERFORM save_business_entry(org,'products',jsonb_build_object('name','Fixture A','sku','A','unit_of_measurement','tablet','selling_price','21','cost_price','10','min_stock_level','5'),product_a);
 SELECT (p->>'selling_price')::numeric INTO q FROM workspace_products(org,ARRAY[hq],false) p WHERE p->>'id'=product_a::text; IF q<>21 THEN RAISE EXCEPTION 'Product edit regression'; END IF; checks:=checks+1;
 PERFORM save_business_entry(org,'branches',jsonb_build_object('name','HQ','code','HQ','is_main','true','is_active','true'),hq); checks:=checks+1;
 wholesale:=place_wholesale_order(org,supplier,hq,jsonb_build_array(jsonb_build_object('product_id',supplier_product,'quantity',1)),'cash','fixture',NULL);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[6],'role','authenticated')::text,true);
 PERFORM review_wholesale_order(wholesale,'accept','fixture');
 PERFORM advance_wholesale_order(wholesale,'preparing','fixture');
 PERFORM advance_wholesale_order(wholesale,'dispatched','fixture');
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(supplier,ARRAY[warehouse]) b; IF q<>9 THEN RAISE EXCEPTION 'Supplier dispatch stock regression'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[1],'role','authenticated')::text,true);
 PERFORM receive_wholesale_order(wholesale,'fixture');
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[hq]) b; IF q<>9 THEN RAISE EXCEPTION 'Procurement receipt affected wrong branch: %',q; END IF; checks:=checks+1;
 SELECT sum((b->>'quantity')::int) INTO q FROM workspace_batches(org,ARRAY[miko]) b; IF q<>19 THEN RAISE EXCEPTION 'Procurement changed another branch'; END IF; checks:=checks+1;
 BEGIN PERFORM receive_wholesale_order(wholesale,'duplicate'); RAISE EXCEPTION 'Duplicate receipt accepted'; EXCEPTION WHEN raise_exception THEN IF SQLERRM NOT LIKE '%not been dispatched%' THEN RAISE; END IF; checks:=checks+1; END;

 -- Legacy entry forms cannot turn a limited inviter into an administrator.
 custom:=save_access_profile(org,'Limited inviter',ARRAY['staff.invite','staff.roles','staff.view','branches.view'],NULL);
 PERFORM set_staff_access(org,member,custom,ARRAY[]::uuid[],true,'{}',true);
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',users[5],'role','authenticated')::text,true);
 BEGIN PERFORM save_business_entry(org,'staff',jsonb_build_object('full_name','Fixture invite','email','fixture-'||org||'@example.invalid','role','manager','employment_status','active','branch_codes','HQ'),NULL); RAISE EXCEPTION 'Inviter escalated permissions'; EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;

 -- Reports must check the recipient's actual grants even under service-role scheduling.
 EXECUTE 'RESET ROLE';
 IF public.can_receive_business_report(org,users[2]) THEN RAISE EXCEPTION 'Cashier eligible for organization finance report'; END IF; checks:=checks+1;
 IF NOT public.can_receive_business_report(org,users[1]) THEN RAISE EXCEPTION 'Owner report regression'; END IF; checks:=checks+1;
 PERFORM set_config('app.branch_access_test_result',jsonb_build_object('passed',checks,'fixture',fixture_name,'rollback',true)::text,true);
END $$;
SELECT current_setting('app.branch_access_test_result')::jsonb AS result;
ROLLBACK;
