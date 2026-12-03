-- Separate from the ordinary data mirror: password verifiers must never enter
-- public replica tables, snapshot archives, responses or application logs.
CREATE FUNCTION public.cloudhike_continuity_identities() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,public
SET statement_timeout='10s'
AS $$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN
    RAISE EXCEPTION 'Service role required' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('version',1,'capturedAt',statement_timestamp(),'users',
    coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',u.id,'email',lower(u.email),'passwordHash',u.encrypted_password,
      'confirmed',u.email_confirmed_at IS NOT NULL,
      'bannedUntil',u.banned_until,'deleted',u.deleted_at IS NOT NULL,
      'anonymous',coalesce(u.is_anonymous,false),'sso',coalesce(u.is_sso_user,false),
      'mfa',EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=u.id AND f.status='verified'),
      'passwordRequired',EXISTS(SELECT 1 FROM public.account_onboarding o WHERE o.user_id=u.id AND o.password_required),
      'updatedAt',u.updated_at
    ) ORDER BY u.id) FROM auth.users u),'[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.cloudhike_continuity_identities() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cloudhike_continuity_identities() TO service_role;
COMMENT ON FUNCTION public.cloudhike_continuity_identities() IS
  'Server-only continuity identity export. Encrypt verifiers with a separate server key before storing on a standby. Does not enable failover.';
