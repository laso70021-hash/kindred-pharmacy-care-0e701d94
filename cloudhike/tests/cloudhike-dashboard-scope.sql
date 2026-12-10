BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE tenant uuid; owner_actor uuid; staff_actor uuid; warehouse uuid; other_warehouse uuid; profile uuid:=gen_random_uuid(); fixture uuid; product uuid; result jsonb; denied boolean; checks integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Development target required'; END IF;
 SELECT p.id,p.owner_id INTO STRICT tenant,owner_actor FROM pharmacies p WHERE p.business_type='supplier' AND EXISTS(SELECT 1 FROM sales s WHERE s.pharmacy_id=p.id) AND (SELECT count(*) FROM branches b WHERE b.pharmacy_id=p.id)>=2 ORDER BY p.id LIMIT 1;
 SELECT b.id INTO STRICT warehouse FROM branches b WHERE b.pharmacy_id=tenant ORDER BY b.is_main DESC,b.id LIMIT 1;
 SELECT b.id INTO STRICT other_warehouse FROM branches b WHERE b.pharmacy_id=tenant AND b.id<>warehouse LIMIT 1;
 -- The production supplier may have archived warehouses. Activate only inside
 -- this rollback fixture so the assertion tests assignment, not archival state.
 UPDATE branches SET is_active=true WHERE id IN(warehouse,other_warehouse);
 SELECT p.id INTO STRICT staff_actor FROM profiles p WHERE p.id<>owner_actor AND NOT EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=p.id AND r.role='super_admin') ORDER BY EXISTS(SELECT 1 FROM pharmacy_memberships m WHERE m.pharmacy_id=tenant AND m.user_id=p.id) DESC LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',owner_actor::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 INSERT INTO pharmacy_access_roles(id,pharmacy_id,code,name,legacy_role,permissions) VALUES(profile,tenant,'test-'||profile::text,'Rollback dashboard scope','manager',ARRAY['sales.history','prices.selling']);
 INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,is_active,employment_status,access_role_id,branch_id,branch_ids,organization_access,branch_permissions)
 VALUES(tenant,staff_actor,'manager',true,'active',profile,warehouse,ARRAY[warehouse],false,'{}')
 ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET role='manager',is_active=true,employment_status='active',access_role_id=profile,branch_id=warehouse,branch_ids=ARRAY[warehouse],organization_access=false,branch_permissions='{}';
 -- Keep the fixture inside the operational shift rules; restore it on rollback.
 UPDATE employee_shifts SET started_at=clock_timestamp()-interval '1 minute',status='active',branch_id=warehouse WHERE pharmacy_id=tenant AND user_id=staff_actor AND ended_at IS NULL;
 IF NOT FOUND THEN INSERT INTO employee_shifts(pharmacy_id,user_id,branch_id,status,started_at) VALUES(tenant,staff_actor,warehouse,'active',clock_timestamp()-interval '1 minute'); END IF;
 INSERT INTO sales(pharmacy_id,branch_id,cashier_id,invoice_number,total,payment_status) VALUES(tenant,warehouse,staff_actor,'TEST-READ-'||profile::text,10,'paid') RETURNING id INTO fixture;
 SELECT id INTO STRICT product FROM products WHERE pharmacy_id=tenant LIMIT 1;
 INSERT INTO sale_items(sale_id,product_id,quantity,unit_price,total_price) VALUES(fixture,product,1,10,10);
 PERFORM set_config('request.jwt.claim.sub',staff_actor::text,true);
 result:=dashboard_pos_records(tenant,NULL,'1900-01-01','2100-01-01',true);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'sales') s WHERE s->>'id'=fixture::text) THEN RAISE EXCEPTION 'Personal sale missing'; END IF; checks:=checks+1;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result->'sales') s WHERE s->>'cashier_id'<>staff_actor::text OR s->>'branch_id'<>warehouse::text) THEN RAISE EXCEPTION 'Personal sales leaked another actor or warehouse'; END IF; checks:=checks+1;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(result->'sales') s CROSS JOIN LATERAL jsonb_array_elements(s->'sale_items') i WHERE i ? 'report_unit_cost') THEN RAISE EXCEPTION 'Buying costs leaked through includeCosts hint'; END IF; checks:=checks+1;
 denied:=false; BEGIN PERFORM dashboard_pos_records(tenant,ARRAY[other_warehouse],'1900-01-01','2100-01-01',true); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unassigned warehouse accepted'; END IF; checks:=checks+1;
 IF current_setting('afyadawa.rpc_definer',true)<>'on' THEN RAISE EXCEPTION 'Prior definer state not restored'; END IF; checks:=checks+1;
 PERFORM set_config('afyadawa.rpc_definer','off',true);
 PERFORM dashboard_pos_records(tenant,ARRAY[warehouse],'1900-01-01','2100-01-01',true);
 IF current_setting('afyadawa.rpc_definer',true)<>'off' THEN RAISE EXCEPTION 'Reporting leaked elevated RLS state'; END IF; checks:=checks+1;
 RAISE NOTICE 'CLOUDHIKE_DASHBOARD_SCOPE_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
