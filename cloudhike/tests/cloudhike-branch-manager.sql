BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE m pharmacy_memberships; b branches; other_branch uuid; row_data jsonb; choices jsonb; result uuid; checks integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Development target required'; END IF;
 SELECT member.* INTO STRICT m FROM pharmacy_memberships member JOIN pharmacies p ON p.id=member.pharmacy_id WHERE member.is_active AND member.user_id IS DISTINCT FROM p.owner_id AND NOT EXISTS(SELECT 1 FROM user_roles r WHERE r.user_id=member.user_id AND r.role='super_admin') LIMIT 1;
 SELECT * INTO STRICT b FROM branches WHERE pharmacy_id=m.pharmacy_id ORDER BY is_main,id LIMIT 1;
 SELECT id INTO other_branch FROM branches WHERE pharmacy_id=m.pharmacy_id AND id<>b.id LIMIT 1;
 UPDATE pharmacy_memberships SET role='manager',organization_access=false,branch_id=b.id,branch_ids=ARRAY[b.id],branch_permissions=jsonb_build_object(b.id::text,jsonb_build_array('branches.view','branches.manage')) WHERE id=m.id;
 PERFORM set_config('request.jwt.claim.sub',m.user_id::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true); PERFORM set_config('afyadawa.rpc_definer','off',true);
 IF has_business_permission(m.pharmacy_id,b.id,'staff.view') OR has_business_permission(m.pharmacy_id,NULL,'branches.manage') THEN RAISE EXCEPTION 'Scoped fixture incorrectly grants staff or organization access'; END IF;
 SELECT jsonb_agg(to_jsonb(c)) INTO choices FROM branch_manager_choices(m.pharmacy_id) c;
 IF NOT choices @> jsonb_build_array(jsonb_build_object('value',m.user_id)) THEN RAISE EXCEPTION 'Active assigned manager missing from choices'; END IF; checks:=checks+1;
 IF current_setting('afyadawa.rpc_definer',true)<>'off' THEN RAISE EXCEPTION 'Choice lookup leaked privileges'; END IF; checks:=checks+1;
 row_data:=jsonb_build_object('name',b.name,'code',b.code,'address',b.address,'phone',b.phone,'is_active',b.is_active,'is_main',b.is_main,'manager_id',m.user_id);
 result:=save_branch_details(m.pharmacy_id,row_data,b.id);
 IF result<>b.id THEN RAISE EXCEPTION 'Assigned branch update failed'; END IF; checks:=checks+1;
 IF current_setting('afyadawa.rpc_definer',true)<>'off' THEN RAISE EXCEPTION 'Branch update leaked privileges'; END IF; checks:=checks+1;
 BEGIN PERFORM save_branch_details(m.pharmacy_id,row_data,NULL); RAISE EXCEPTION 'Branch-only manager created organization branch'; EXCEPTION WHEN SQLSTATE '42501' THEN checks:=checks+1; END;
 IF other_branch IS NOT NULL THEN
  BEGIN PERFORM save_branch_details(m.pharmacy_id,row_data,other_branch); RAISE EXCEPTION 'Unassigned branch was editable'; EXCEPTION WHEN SQLSTATE '42501' THEN checks:=checks+1; END;
 END IF;
 IF NOT b.is_main THEN
  BEGIN PERFORM save_branch_details(m.pharmacy_id,row_data||'{"is_main":true}',b.id); RAISE EXCEPTION 'Branch-only manager changed organization main branch'; EXCEPTION WHEN SQLSTATE '42501' THEN checks:=checks+1; END;
 END IF;
 BEGIN PERFORM save_branch_details(m.pharmacy_id,row_data||jsonb_build_object('manager_id',gen_random_uuid()),b.id); RAISE EXCEPTION 'Invalid manager accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE 'Select an active manager%' THEN RAISE; END IF; checks:=checks+1; END;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM set_config('request.jwt.claim.sub',(SELECT user_id::text FROM user_roles WHERE role='super_admin' LIMIT 1),true);
 UPDATE pharmacy_memberships SET organization_access=true,branch_id=NULL,branch_ids='{}',branch_permissions='{}' WHERE id=m.id;
 UPDATE pharmacy_access_roles SET permissions=ARRAY['branches.create'] WHERE id=m.access_role_id;
 PERFORM set_config('request.jwt.claim.sub',m.user_id::text,true);
 PERFORM set_config('afyadawa.rpc_definer','off',true);
 SELECT jsonb_agg(to_jsonb(c)) INTO choices FROM branch_manager_choices(m.pharmacy_id) c;
 IF NOT choices @> jsonb_build_array(jsonb_build_object('value',m.user_id)) THEN RAISE EXCEPTION 'Branch creator cannot select a manager'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 BEGIN PERFORM branch_manager_choices(m.pharmacy_id); RAISE EXCEPTION 'Outsider read manager choices'; EXCEPTION WHEN SQLSTATE '42501' THEN checks:=checks+1; END;
 RAISE NOTICE 'CLOUDHIKE_BRANCH_MANAGER_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
