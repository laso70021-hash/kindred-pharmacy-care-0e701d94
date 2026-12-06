-- Prevent role/branch escalation through older invite and membership writers.
CREATE FUNCTION public.guard_access_delegation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r pharmacy_access_roles; b uuid; p text; ov record; invited boolean:=false;
BEGIN
 IF auth.uid() IS NULL OR public.is_platform_admin() OR public.is_pharmacy_owner(NEW.pharmacy_id) THEN RETURN NEW; END IF;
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
REVOKE ALL ON FUNCTION public.guard_access_delegation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER zzz_guard_membership_delegation BEFORE INSERT OR UPDATE ON public.pharmacy_memberships FOR EACH ROW EXECUTE FUNCTION public.guard_access_delegation();
CREATE TRIGGER zzz_guard_invitation_delegation BEFORE INSERT OR UPDATE ON public.pharmacy_invites FOR EACH ROW EXECUTE FUNCTION public.guard_access_delegation();
NOTIFY pgrst,'reload schema';
