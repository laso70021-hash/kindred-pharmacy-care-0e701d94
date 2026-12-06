ALTER FUNCTION public.can_access_covlo_scope(uuid, uuid) SECURITY INVOKER;
REVOKE ALL ON FUNCTION public.can_access_covlo_scope(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_covlo_scope(uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.guard_covlo_thread_scope() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_covlo_message_scope() FROM PUBLIC, anon, authenticated;
