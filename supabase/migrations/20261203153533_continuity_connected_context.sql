-- Online checkout uses live permissions, independently of standby certificates.
create function public.continuity_source_context(_user uuid) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare claims text:=current_setting('request.jwt.claims',true); result jsonb;
begin
 perform afyadawa_private.require_continuity_service();
 if not exists(select 1 from auth.users where id=_user and deleted_at is null and email_confirmed_at is not null and (banned_until is null or banned_until<now())) then
  raise exception 'Sign in again to access checkout.' using errcode='42501';
 end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',_user,'role','authenticated')::text,true);
 select jsonb_build_object('isAdministrator',public.is_platform_admin(),'branches',coalesce(jsonb_agg(jsonb_build_object(
  'id',b.id,'pharmacyId',b.pharmacy_id,'business',p.name,'name',b.name,
  'canDiscount',public.has_business_permission(p.id,b.id,'sales.discount',true)
 ) order by p.name,b.name),'[]')) into result
 from public.branches b join public.pharmacies p on p.id=b.pharmacy_id
 where b.is_active is not false and public.pharmacy_is_current(p.id)
 and public.can_access_branch(p.id,b.id)
 and public.has_business_permission(p.id,b.id,'sales.create',true)
 and public.has_business_permission(p.id,b.id,'sales.payments',true);
 perform set_config('request.jwt.claims',coalesce(claims,''),true);
 return result;
end $$;
revoke all on function public.continuity_source_context(uuid) from public,anon,authenticated;
grant execute on function public.continuity_source_context(uuid) to service_role;
notify pgrst,'reload schema';
