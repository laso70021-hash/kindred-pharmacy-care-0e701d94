CREATE OR REPLACE FUNCTION public.can_manage_business_subscription(_pharmacy uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND (is_pharmacy_owner(_pharmacy) OR EXISTS(
  SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id
  WHERE m.pharmacy_id=_pharmacy AND m.user_id=auth.uid() AND m.role='manager' AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive'
  AND r.permissions @> ARRAY['branches.manage','shifts.manage']));
$$;
REVOKE ALL ON FUNCTION public.can_manage_business_subscription(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_business_subscription(uuid) TO authenticated;
DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.submit_subscription_payment(uuid,text,text,text,text)'::regprocedure);
 IF strpos(definition,'You can only pay for your own business')=0 THEN RAISE EXCEPTION 'Unexpected subscription payment version'; END IF;
 definition:=replace(definition,'IF NOT EXISTS (SELECT 1 FROM public.pharmacies WHERE id = _pharmacy_id AND owner_id = auth.uid()) THEN','IF NOT public.can_manage_business_subscription(_pharmacy_id) THEN');
 definition:=replace(definition,'You can only pay for your own business','Business owner or active manager required to submit subscription payment proof');
 EXECUTE definition;
END $migration$;
