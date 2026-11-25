CREATE OR REPLACE FUNCTION public.has_business_permission(_pharmacy uuid, _branch uuid, _permission text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 SELECT auth.uid() IS NOT NULL
 AND _permission=ANY(public.business_permission_codes())
 AND NOT ((_permission LIKE 'sales.%' OR _permission LIKE 'prescriptions.%') AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier'))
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
$function$
;
CREATE OR REPLACE FUNCTION public.seed_business_access(_pharmacy uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
 IF EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') THEN
 UPDATE pharmacy_access_roles r SET permissions=ARRAY(SELECT p FROM unnest(r.permissions) p WHERE p NOT LIKE 'sales.%' AND p NOT LIKE 'prescriptions.%'),updated_at=clock_timestamp() WHERE r.pharmacy_id=_pharmacy;
 END IF;
END $function$
;
DO $$ DECLARE p record; BEGIN FOR p IN SELECT id FROM pharmacies WHERE business_type='supplier' LOOP PERFORM seed_business_access(p.id); END LOOP; END $$;
-- Prevent role/branch escalation through older invite and membership writers.
CREATE OR REPLACE FUNCTION public.guard_access_delegation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r pharmacy_access_roles; b uuid; p text; ov record; invited boolean:=false;
BEGIN
 IF auth.uid() IS NULL OR public.is_platform_admin() OR public.is_pharmacy_owner(NEW.pharmacy_id) THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='pharmacy_memberships' AND TG_OP='UPDATE' THEN
  IF NEW.user_id<>auth.uid() AND NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.access_role_id IS NOT DISTINCT FROM OLD.access_role_id AND NEW.branch_id IS NOT DISTINCT FROM OLD.branch_id AND NEW.branch_ids IS NOT DISTINCT FROM OLD.branch_ids AND NEW.organization_access IS NOT DISTINCT FROM OLD.organization_access AND NEW.branch_permissions IS NOT DISTINCT FROM OLD.branch_permissions AND public.has_business_permission(NEW.pharmacy_id,NULL,'staff.suspend',true) THEN RETURN NEW; END IF;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.role IS NOT DISTINCT FROM OLD.role AND NEW.access_role_id IS NOT DISTINCT FROM OLD.access_role_id
   AND NEW.branch_id IS NOT DISTINCT FROM OLD.branch_id AND NEW.branch_ids IS NOT DISTINCT FROM OLD.branch_ids
   AND NEW.organization_access IS NOT DISTINCT FROM OLD.organization_access AND NEW.branch_permissions IS NOT DISTINCT FROM OLD.branch_permissions
   AND NEW.employment_status IS NOT DISTINCT FROM OLD.employment_status THEN
   IF TG_TABLE_NAME='pharmacy_invites' THEN RETURN NEW; END IF;
   IF NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN RETURN NEW; END IF;
  END IF;
 END IF;
 IF TG_TABLE_NAME='pharmacy_memberships' THEN
  IF NEW.user_id=auth.uid() THEN
   SELECT EXISTS(SELECT 1 FROM pharmacy_invites i JOIN auth.users u ON u.id=auth.uid()
    WHERE i.pharmacy_id=NEW.pharmacy_id AND i.status='accepted' AND lower(i.email)=lower(u.email) AND u.email_confirmed_at IS NOT NULL
    AND i.access_role_id=NEW.access_role_id AND i.branch_id IS NOT DISTINCT FROM NEW.branch_id
    AND i.branch_ids IS NOT DISTINCT FROM NEW.branch_ids AND i.branch_permissions=NEW.branch_permissions AND i.organization_access=NEW.organization_access) INTO invited;
   IF invited THEN RETURN NEW; END IF;
   RAISE EXCEPTION 'You cannot change your own access' USING ERRCODE='42501';
  END IF;
 END IF;
 IF NOT public.has_business_permission(NEW.pharmacy_id,NULL,CASE WHEN TG_OP='INSERT' THEN 'staff.invite' ELSE 'staff.roles' END,true) THEN RAISE EXCEPTION 'Staff delegation denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=NEW.access_role_id AND pharmacy_id=NEW.pharmacy_id;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Unknown access profile'; END IF;
 FOREACH p IN ARRAY r.permissions LOOP
  IF NOT public.has_business_permission(NEW.pharmacy_id,NULL,p) THEN RAISE EXCEPTION 'Cannot grant permissions you do not hold' USING ERRCODE='42501'; END IF;
 END LOOP;
 FOREACH b IN ARRAY coalesce(NEW.branch_ids,'{}') LOOP
  IF NOT public.can_access_branch(NEW.pharmacy_id,b) THEN RAISE EXCEPTION 'Cannot delegate an unassigned branch' USING ERRCODE='42501'; END IF;
 END LOOP;
 IF coalesce(cardinality(NEW.branch_ids),0)=0 AND NEW.branch_id IS NULL AND NOT public.can_access_branch(NEW.pharmacy_id,NULL) THEN RAISE EXCEPTION 'Cannot delegate organization access' USING ERRCODE='42501'; END IF;
 FOR ov IN SELECT * FROM jsonb_each(NEW.branch_permissions) LOOP
  FOR p IN SELECT jsonb_array_elements_text(ov.value) LOOP
   IF NOT public.has_business_permission(NEW.pharmacy_id,ov.key::uuid,p) THEN RAISE EXCEPTION 'Cannot delegate broader branch permissions' USING ERRCODE='42501'; END IF;
  END LOOP;
 END LOOP;
 RETURN NEW;
END $$;

CREATE FUNCTION public.suspend_staff_access(_pharmacy uuid,_membership uuid,_suspended boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE m pharmacy_memberships;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'staff.suspend',true);
 SELECT * INTO m FROM pharmacy_memberships WHERE id=_membership AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
 IF m.user_id=auth.uid() THEN RAISE EXCEPTION 'You cannot suspend yourself'; END IF;
 UPDATE pharmacy_memberships SET is_active=NOT _suspended,employment_status=CASE WHEN _suspended THEN 'inactive' ELSE 'active' END WHERE id=m.id;
END $$;
REVOKE ALL ON FUNCTION public.suspend_staff_access(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.suspend_staff_access(uuid,uuid,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.guard_branch_mutation(),public.guard_business_record_scope() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
