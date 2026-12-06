-- Business-owned configurable profiles; reuse existing staff/membership/branch tables.
CREATE FUNCTION public.business_permission_codes() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$ SELECT ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','staff.view','staff.invite','staff.roles','staff.permissions','staff.suspend','staff.history','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage','settings.manage']::text[] $$;
CREATE TABLE public.pharmacy_access_roles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
 code text NOT NULL, name text NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
 legacy_role public.user_role NOT NULL DEFAULT 'manager',
 permissions text[] NOT NULL DEFAULT '{}',
 is_default boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(pharmacy_id,code),
 CHECK(legacy_role IN ('manager','pharmacist','cashier','accountant','inventory_manager','delivery_rider')),
 CHECK(permissions <@ public.business_permission_codes())
);
ALTER TABLE public.pharmacy_access_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pharmacy_access_roles FROM anon;
GRANT SELECT ON public.pharmacy_access_roles TO authenticated;
ALTER TABLE public.pharmacy_memberships ADD COLUMN access_role_id uuid REFERENCES public.pharmacy_access_roles(id), ADD COLUMN branch_permissions jsonb NOT NULL DEFAULT '{}', ADD COLUMN organization_access boolean NOT NULL DEFAULT false, ADD COLUMN access_revision bigint NOT NULL DEFAULT 1;
ALTER TABLE public.pharmacy_invites ADD COLUMN access_role_id uuid REFERENCES public.pharmacy_access_roles(id), ADD COLUMN branch_permissions jsonb NOT NULL DEFAULT '{}', ADD COLUMN organization_access boolean NOT NULL DEFAULT false;
CREATE FUNCTION public.seed_business_access(_pharmacy uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'manager','Branch Manager','manager',ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'organization_admin','Organization Administrator','manager',ARRAY['dashboard.view','dashboard.branch','dashboard.organization','products.view','products.catalogue','products.create','products.edit','products.delete','products.import','products.export','prices.buying','prices.selling','inventory.view','inventory.organization','inventory.adjust','inventory.receive','inventory.transfer','inventory.approve_transfer','inventory.dispatch','inventory.batches','inventory.valuation','inventory.alerts','sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','prescriptions.view','prescriptions.create','prescriptions.dispense','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','branches.view','branches.manage','branches.create','branches.all','staff.view','staff.invite','staff.roles','staff.permissions','staff.suspend','staff.history','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage','deliveries.view','deliveries.manage','ai.use','shifts.view','shifts.manage','settings.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'pharmacist','Pharmacist','pharmacist',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create','prescriptions.dispense','reports.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'dispenser','Dispenser','pharmacist',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create','prescriptions.dispense']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'cashier','Cashier','cashier',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.selling','inventory.view','sales.pos','sales.create','sales.payments','sales.history','sales.receipts','documents.view','prescriptions.view','prescriptions.create']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'inventory_manager','Inventory Manager','inventory_manager',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.selling','inventory.view','inventory.batches','inventory.alerts','inventory.transfer','prices.buying','products.create','products.edit','products.import','products.export','inventory.receive','inventory.adjust','inventory.dispatch','inventory.valuation','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','reports.view','reports.export']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'procurement_officer','Procurement Officer','manager',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','products.catalogue','prices.buying','prices.selling','inventory.view','inventory.receive','suppliers.view','suppliers.create','suppliers.edit','procurement.view','procurement.manage','procurement.receive','reports.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'receptionist','Receptionist','cashier',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.selling','prescriptions.view','prescriptions.create']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'accountant','Accountant','accountant',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.buying','prices.selling','inventory.view','inventory.valuation','sales.history','sales.receipts','procurement.view','reports.view','reports.export','reports.finance','reports.organization','expenses.manage','documents.view','documents.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'auditor','Auditor','accountant',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','products.view','prices.buying','prices.selling','inventory.view','inventory.valuation','sales.history','procurement.view','reports.view','reports.export','reports.finance','documents.view']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
 INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,legacy_role,permissions,is_default) VALUES(_pharmacy,'delivery_rider','Delivery Rider','delivery_rider',ARRAY['dashboard.view','dashboard.branch','branches.view','shifts.view','deliveries.view','deliveries.manage']::text[],true) ON CONFLICT(pharmacy_id,code) DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.seed_business_access(uuid) FROM PUBLIC,anon,authenticated;
DO $$ DECLARE p record; BEGIN FOR p IN SELECT id FROM public.pharmacies LOOP PERFORM public.seed_business_access(p.id); END LOOP; END $$;
UPDATE public.pharmacy_memberships m SET access_role_id=r.id,organization_access=(coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL) FROM public.pharmacy_access_roles r WHERE r.pharmacy_id=m.pharmacy_id AND r.code=m.role::text;
UPDATE public.pharmacy_invites m SET access_role_id=r.id,organization_access=(coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL) FROM public.pharmacy_access_roles r WHERE r.pharmacy_id=m.pharmacy_id AND r.code=m.role::text;
CREATE FUNCTION public.seed_new_business_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.seed_business_access(NEW.id); RETURN NEW; END $$;
CREATE TRIGGER seed_access_profiles AFTER INSERT ON public.pharmacies FOR EACH ROW EXECUTE FUNCTION public.seed_new_business_access();

CREATE FUNCTION public.has_business_permission(_pharmacy uuid,_branch uuid,_permission text,_write boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL
 AND _permission=ANY(public.business_permission_codes())
 AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy)
 AND (_branch IS NULL OR EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy))
 AND (NOT _write OR public.is_platform_admin() OR public.pharmacy_is_current(_pharmacy))
 AND (public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy) OR EXISTS(
  SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
  WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
  AND CASE WHEN _branch IS NULL THEN m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL
    WHEN coalesce(cardinality(m.branch_ids),0)>0 THEN _branch=ANY(m.branch_ids)
    WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END
  AND CASE WHEN _branch IS NOT NULL AND m.branch_permissions ? _branch::text
    THEN (m.branch_permissions->(_branch::text)) ? _permission
    ELSE _permission=ANY(r.permissions) END
 ));
$$;
REVOKE ALL ON FUNCTION public.has_business_permission(uuid,uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_business_permission(uuid,uuid,text,boolean) TO authenticated;

CREATE FUNCTION public.has_any_business_permission(_pharmacy uuid,_permission text,_write boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.has_business_permission(_pharmacy,NULL,_permission,_write)
 OR EXISTS(SELECT 1 FROM branches b WHERE b.pharmacy_id=_pharmacy AND public.has_business_permission(_pharmacy,b.id,_permission,_write));
$$;
REVOKE ALL ON FUNCTION public.has_any_business_permission(uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.has_any_business_permission(uuid,text,boolean) TO authenticated;

CREATE FUNCTION public.business_access_snapshot(_pharmacy uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE m pharmacy_memberships; r pharmacy_access_roles; all_access boolean;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy) THEN RAISE EXCEPTION 'Access denied'; END IF;
 all_access:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF all_access THEN RETURN jsonb_build_object('permissions',business_permission_codes(),'branch_permissions','{}'::jsonb,'organization_access',true,'profile_name',CASE WHEN public.is_platform_admin() THEN 'Platform Admin' ELSE 'Owner' END,'revision','owner'); END IF;
 SELECT * INTO m FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=auth.uid() AND is_active AND coalesce(employment_status,'active')<>'inactive';
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=m.access_role_id AND pharmacy_id=_pharmacy;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access profile unavailable'; END IF;
 RETURN jsonb_build_object('permissions',r.permissions,'branch_permissions',m.branch_permissions,'organization_access',m.organization_access,'profile_id',r.id,'profile_name',r.name,'membership_id',m.id,'revision',m.access_revision::text||':'||r.updated_at::text);
END $$;
REVOKE ALL ON FUNCTION public.business_access_snapshot(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.business_access_snapshot(uuid) TO authenticated;

CREATE POLICY access_profiles_read ON public.pharmacy_access_roles FOR SELECT TO authenticated USING(public.has_any_business_permission(pharmacy_id,'staff.view') OR id IN (SELECT access_role_id FROM public.pharmacy_memberships WHERE user_id=(SELECT auth.uid())));

CREATE FUNCTION public.validate_staff_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r pharmacy_access_roles; key text; codes jsonb; b uuid;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.pharmacy_id IS DISTINCT FROM OLD.pharmacy_id) THEN RAISE EXCEPTION 'Business cannot be reassigned'; END IF;
 IF TG_TABLE_NAME='pharmacy_memberships' THEN
 IF TG_OP='UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'Membership identity cannot be reassigned'; END IF;
END IF;
 IF NEW.access_role_id IS NULL OR (TG_OP='UPDATE' AND NEW.role IS DISTINCT FROM OLD.role AND NEW.access_role_id IS NOT DISTINCT FROM OLD.access_role_id) THEN
  SELECT * INTO r FROM pharmacy_access_roles WHERE pharmacy_id=NEW.pharmacy_id AND code=NEW.role::text AND is_default;
  NEW.access_role_id:=r.id;
 ELSE SELECT * INTO r FROM pharmacy_access_roles WHERE id=NEW.access_role_id AND pharmacy_id=NEW.pharmacy_id;
 END IF;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Choose an access profile owned by this business'; END IF;
 NEW.role:=r.legacy_role;
 IF jsonb_typeof(NEW.branch_permissions)<>'object' THEN RAISE EXCEPTION 'Branch permissions must be an object'; END IF;
 FOR key,codes IN SELECT * FROM jsonb_each(NEW.branch_permissions) LOOP
  b:=key::uuid;
  IF NOT EXISTS(SELECT 1 FROM branches WHERE id=b AND pharmacy_id=NEW.pharmacy_id) THEN RAISE EXCEPTION 'Unknown branch override'; END IF;
  IF coalesce(cardinality(NEW.branch_ids),0)>0 AND NOT b=ANY(NEW.branch_ids) OR (coalesce(cardinality(NEW.branch_ids),0)=0 AND NEW.branch_id IS NOT NULL AND NEW.branch_id<>b) THEN RAISE EXCEPTION 'Override is outside assigned branches'; END IF;
  IF jsonb_typeof(codes)<>'array' THEN RAISE EXCEPTION 'Override must be an array'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(codes) c WHERE jsonb_typeof(c)<>'string' OR NOT (c#>>'{}')=ANY(business_permission_codes())) THEN RAISE EXCEPTION 'Unknown permission'; END IF;
 END LOOP;
 IF TG_TABLE_NAME='pharmacy_memberships' THEN NEW.access_revision:=coalesce(NEW.access_revision,0)+1; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zz_validate_staff_access BEFORE INSERT OR UPDATE ON public.pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION public.validate_staff_access();
CREATE TRIGGER zz_validate_invite_access BEFORE INSERT OR UPDATE ON public.pharmacy_invites FOR EACH ROW EXECUTE FUNCTION public.validate_staff_access();

CREATE FUNCTION public.save_access_profile(_pharmacy uuid,_name text,_permissions text[],_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE id uuid; owner boolean;
BEGIN
 owner:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.permissions',true) THEN RAISE EXCEPTION 'Permission management denied'; END IF;
 IF NOT coalesce(_permissions <@ business_permission_codes(),false) OR length(trim(_name)) NOT BETWEEN 1 AND 80 THEN RAISE EXCEPTION 'Invalid access profile'; END IF;
 IF NOT owner AND EXISTS(SELECT 1 FROM unnest(_permissions) p WHERE NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'You cannot grant permissions you do not hold'; END IF;
 IF _id IS NULL THEN
  INSERT INTO pharmacy_access_roles(pharmacy_id,code,name,permissions) VALUES(_pharmacy,'custom-'||gen_random_uuid(),trim(_name),_permissions) RETURNING pharmacy_access_roles.id INTO id;
 ELSE
  UPDATE pharmacy_access_roles SET name=trim(_name),permissions=_permissions,updated_at=clock_timestamp() WHERE pharmacy_id=_pharmacy AND pharmacy_access_roles.id=_id RETURNING pharmacy_access_roles.id INTO id;
  IF id IS NULL THEN RAISE EXCEPTION 'Access profile not found'; END IF;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'access_profile_saved','pharmacy_access_roles',id::text,jsonb_build_object('name',trim(_name),'permissions',_permissions));
 RETURN id;
END $$;
REVOKE ALL ON FUNCTION public.save_access_profile(uuid,text,text[],uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_access_profile(uuid,text,text[],uuid) TO authenticated;

CREATE FUNCTION public.set_staff_access(_pharmacy uuid,_membership uuid,_profile uuid,_branches uuid[],_organization boolean,_overrides jsonb,_active boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE m pharmacy_memberships; r pharmacy_access_roles; b uuid; owner boolean;
BEGIN
 owner:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.roles',true) THEN RAISE EXCEPTION 'Staff access management denied'; END IF;
 SELECT * INTO m FROM pharmacy_memberships WHERE id=_membership AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
 IF m.user_id=auth.uid() AND NOT owner THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=_profile AND pharmacy_id=_pharmacy;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile must belong to this business'; END IF;
 IF NOT owner AND EXISTS(SELECT 1 FROM unnest(r.permissions) p WHERE NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'You cannot grant permissions you do not hold'; END IF;
 FOREACH b IN ARRAY coalesce(_branches,'{}') LOOP
  IF NOT coalesce(public.can_access_branch(_pharmacy,b),false) THEN RAISE EXCEPTION 'Branch delegation denied'; END IF;
 END LOOP;
 IF NOT owner AND (coalesce(cardinality(_branches),0)=0 OR _organization OR _overrides<>'{}'::jsonb) THEN RAISE EXCEPTION 'Only the owner may grant all-branch or customized branch access'; END IF;
 UPDATE pharmacy_memberships SET access_role_id=_profile,role=r.legacy_role,branch_ids=coalesce(_branches,'{}'),branch_id=CASE WHEN cardinality(_branches)=1 THEN _branches[1] ELSE NULL END,organization_access=coalesce(_organization,false),branch_permissions=coalesce(_overrides,'{}'),is_active=_active,employment_status=CASE WHEN _active THEN 'active' ELSE 'inactive' END WHERE id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.set_staff_access(uuid,uuid,uuid,uuid[],boolean,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_staff_access(uuid,uuid,uuid,uuid[],boolean,jsonb,boolean) TO authenticated;

CREATE FUNCTION public.audit_staff_access() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(coalesce(NEW.pharmacy_id,OLD.pharmacy_id),auth.uid(),'staff_access_'||lower(TG_OP),'pharmacy_memberships',coalesce(NEW.id,OLD.id)::text,jsonb_build_object('before',CASE WHEN TG_OP<>'INSERT' THEN jsonb_build_object('profile',OLD.access_role_id,'branches',OLD.branch_ids,'active',OLD.is_active,'employment_status',OLD.employment_status,'organization_access',OLD.organization_access,'overrides',OLD.branch_permissions) END,'after',CASE WHEN TG_OP<>'DELETE' THEN jsonb_build_object('profile',NEW.access_role_id,'branches',NEW.branch_ids,'active',NEW.is_active,'employment_status',NEW.employment_status,'organization_access',NEW.organization_access,'overrides',NEW.branch_permissions) END));
 RETURN coalesce(NEW,OLD);
END $$;
CREATE TRIGGER audit_staff_access AFTER INSERT OR UPDATE OR DELETE ON public.pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION public.audit_staff_access();

CREATE FUNCTION public.staff_access_history(_pharmacy uuid) RETURNS SETOF public.audit_logs LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.history') THEN RAISE EXCEPTION 'Access history denied'; END IF;
 RETURN QUERY SELECT * FROM audit_logs WHERE pharmacy_id=_pharmacy AND entity IN ('pharmacy_memberships','pharmacy_access_roles') ORDER BY created_at DESC LIMIT 200;
END $$;
REVOKE ALL ON FUNCTION public.staff_access_history(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.staff_access_history(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.validate_staff_access(),public.audit_staff_access(),public.seed_new_business_access() FROM PUBLIC,anon,authenticated;
