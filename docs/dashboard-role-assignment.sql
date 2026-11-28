-- Business dashboard roles are tenant assignments, never global staff labels.
CREATE OR REPLACE FUNCTION public.sync_owned_provider_roles(_user uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 DELETE FROM user_roles r WHERE user_id=_user AND role IN ('pharmacy_owner','supplier') AND NOT EXISTS(
  SELECT 1 FROM pharmacies p WHERE p.owner_id=_user AND p.business_type=CASE WHEN r.role='supplier' THEN 'supplier' ELSE 'pharmacy' END);
 INSERT INTO user_roles(user_id,role) SELECT DISTINCT _user,CASE WHEN business_type='supplier' THEN 'supplier'::user_role ELSE 'pharmacy_owner'::user_role END FROM pharmacies WHERE owner_id=_user ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.sync_owned_provider_roles(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.admin_business_role_context(_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'business_type',p.business_type,
 'owner_id',p.owner_id,'owner_name',pr.full_name,'current_role',CASE WHEN p.owner_id=_user THEN 'owner' ELSE m.role::text END,
 'profile_name',r.name,'branch_ids',coalesce(m.branch_ids,'{}'::uuid[]),'organization_access',coalesce(m.organization_access,false),'active',coalesce(m.is_active,false),
 'branches',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name) ORDER BY b.name),'[]'::jsonb) FROM branches b WHERE b.pharmacy_id=p.id AND b.is_active)) ORDER BY p.name),'[]'::jsonb)
 FROM pharmacies p LEFT JOIN profiles pr ON pr.id=p.owner_id LEFT JOIN pharmacy_memberships m ON m.pharmacy_id=p.id AND m.user_id=_user LEFT JOIN pharmacy_access_roles r ON r.id=m.access_role_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_business_role_context(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_business_role_context(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_assign_business_role(_user uuid,_pharmacy uuid,_role user_role,_branches uuid[] DEFAULT '{}',_organization boolean DEFAULT false,_active boolean DEFAULT true,_replacement_owner uuid DEFAULT NULL,_remove_platform_admin boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p pharmacies; previous_member jsonb; role_id uuid; old_owner uuid; new_owner uuid; target_name text;
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-role-assignment',0));
 IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN profiles pr ON pr.id=u.id WHERE u.id=_user AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Target account must have a confirmed email'; END IF;
 SELECT * INTO p FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Choose an existing business'; END IF;
 IF _role NOT IN ('pharmacy_owner','supplier','manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider') THEN RAISE EXCEPTION 'Choose a business dashboard role'; END IF;
 IF _branches IS NULL OR _organization IS NULL OR _active IS NULL THEN RAISE EXCEPTION 'Explicit branch scope and active status required'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_branches) b WHERE b IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=b AND pharmacy_id=p.id AND is_active)) THEN RAISE EXCEPTION 'Every branch must be active and belong to this business'; END IF;
 IF _remove_platform_admin THEN
  IF _user=auth.uid() THEN RAISE EXCEPTION 'You cannot remove your own platform admin access'; END IF;
  IF EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user AND role='super_admin') AND (SELECT count(*) FROM user_roles WHERE role='super_admin')<=1 THEN RAISE EXCEPTION 'The last platform administrator cannot be removed'; END IF;
  DELETE FROM admin_email_allowlist WHERE email IN (SELECT lower(email) FROM auth.users WHERE id=_user);
  DELETE FROM user_roles WHERE user_id=_user AND role='super_admin';
 END IF;
 old_owner:=p.owner_id;
 SELECT to_jsonb(m) INTO previous_member FROM pharmacy_memberships m WHERE pharmacy_id=p.id AND user_id=_user;
 IF _role IN ('pharmacy_owner','supplier') THEN
  IF (_role='supplier') IS DISTINCT FROM (p.business_type='supplier') THEN RAISE EXCEPTION 'The owner role must match the selected business type'; END IF;
  IF NOT _active THEN RAISE EXCEPTION 'Business ownership cannot be assigned as inactive'; END IF;
  new_owner:=_user;
 ELSE
  IF p.business_type='supplier' AND _role IN ('cashier','pharmacist') THEN RAISE EXCEPTION 'Cashier and pharmacist dashboards require a pharmacy business'; END IF;
  IF p.owner_id=_user THEN
   IF _replacement_owner IS NULL OR _replacement_owner=_user OR NOT EXISTS(SELECT 1 FROM auth.users u JOIN profiles pr ON pr.id=u.id WHERE u.id=_replacement_owner AND u.email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Choose a different confirmed account as replacement business owner'; END IF;
   new_owner:=_replacement_owner;
  END IF;
  IF NOT _organization AND cardinality(_branches)=0 THEN RAISE EXCEPTION 'Select assigned branches or explicitly allow organization-wide access'; END IF;
  SELECT id INTO role_id FROM pharmacy_access_roles WHERE pharmacy_id=p.id AND code=_role::text AND is_default;
  IF role_id IS NULL THEN RAISE EXCEPTION 'Default access profile is missing. Repair business access profiles first'; END IF;
  INSERT INTO pharmacy_memberships(pharmacy_id,user_id,role,access_role_id,branch_ids,branch_id,organization_access,is_active,employment_status,branch_permissions)
  VALUES(p.id,_user,_role,role_id,CASE WHEN _organization THEN '{}'::uuid[] ELSE _branches END,CASE WHEN NOT _organization AND cardinality(_branches)=1 THEN _branches[1] END,_organization,_active,CASE WHEN _active THEN 'active' ELSE 'inactive' END,'{}')
  ON CONFLICT(pharmacy_id,user_id) DO UPDATE SET role=excluded.role,access_role_id=excluded.access_role_id,branch_ids=excluded.branch_ids,branch_id=excluded.branch_id,
   organization_access=excluded.organization_access,is_active=excluded.is_active,employment_status=excluded.employment_status,branch_permissions='{}',access_revision=pharmacy_memberships.access_revision+1;
 END IF;
 IF new_owner IS NOT NULL THEN
  SELECT full_name INTO target_name FROM profiles WHERE id=new_owner;
  UPDATE pharmacies SET owner_id=new_owner,owner_name=coalesce(nullif(trim(target_name),''),'Owner name not provided'),updated_at=now() WHERE id=p.id;
  PERFORM sync_owned_provider_roles(new_owner);
  IF old_owner IS NOT NULL THEN PERFORM sync_owned_provider_roles(old_owner); END IF;
 END IF;
 -- Remove invalid legacy global staff labels without changing other businesses' memberships.
 DELETE FROM user_roles WHERE user_id=_user AND role IN ('manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider');
 PERFORM sync_owned_provider_roles(_user);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.id,auth.uid(),'business_role_assigned','pharmacy_memberships',_user::text,
  jsonb_build_object('role',_role,'previous_owner',old_owner,'new_owner',new_owner,'previous_membership',previous_member,'branches',_branches,'organization_access',_organization,'active',_active,'removed_platform_admin',_remove_platform_admin));
END $$;
REVOKE ALL ON FUNCTION public.admin_assign_business_role(uuid,uuid,user_role,uuid[],boolean,boolean,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_assign_business_role(uuid,uuid,user_role,uuid[],boolean,boolean,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(_user_id uuid,_role user_role) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE confirmed_email text;
BEGIN
 IF NOT is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required'; END IF;
 IF _role<>'super_admin' THEN RAISE EXCEPTION 'Choose a business and branches using Assign dashboard role. Global staff labels do not grant business access'; END IF;
 SELECT lower(email) INTO confirmed_email FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL;
 IF confirmed_email IS NULL THEN RAISE EXCEPTION 'A confirmed account email is required for platform administrator access'; END IF;
 INSERT INTO admin_email_allowlist(email) VALUES(confirmed_email) ON CONFLICT DO NOTHING;
 INSERT INTO user_roles(user_id,role) VALUES(_user_id,'super_admin') ON CONFLICT DO NOTHING;
 INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES(auth.uid(),'platform_admin_granted','user_roles',_user_id::text,'{}');
END $$;

CREATE OR REPLACE FUNCTION public.my_dashboard_roles() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 RETURN jsonb_build_object('roles',(SELECT coalesce(jsonb_agg(role ORDER BY role),'[]') FROM user_roles WHERE user_id=auth.uid()),
 'owned',(SELECT coalesce(jsonb_agg(id ORDER BY id),'[]') FROM pharmacies WHERE owner_id=auth.uid()),
 'memberships',(SELECT coalesce(jsonb_agg(jsonb_build_object('business',pharmacy_id,'role',role,'profile',access_role_id,'active',is_active,'employment',employment_status,'branches',branch_ids,'organization',organization_access,'revision',access_revision) ORDER BY pharmacy_id),'[]') FROM pharmacy_memberships WHERE user_id=auth.uid()));
END $$;
REVOKE ALL ON FUNCTION public.my_dashboard_roles() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_dashboard_roles() TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid,user_role) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid,user_role) TO authenticated;
