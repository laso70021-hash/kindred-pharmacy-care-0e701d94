-- Owning/managing another business must not invalidate this business's rider assignment.
CREATE OR REPLACE FUNCTION public.is_active_delivery_rider(_pharmacy uuid,_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT _user IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM user_roles WHERE user_id=_user AND role='super_admin')
 AND NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_user)
 AND EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=_user AND role='delivery_rider' AND is_active AND employment_status='active')
 AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships WHERE pharmacy_id=_pharmacy AND user_id=_user AND role='manager' AND is_active);
$$;
REVOKE ALL ON FUNCTION public.is_active_delivery_rider(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.is_active_delivery_rider(uuid,uuid) TO authenticated;
