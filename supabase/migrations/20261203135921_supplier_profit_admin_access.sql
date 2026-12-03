-- Platform administrators may inspect a supplier without holding tenant membership.
-- Every finance/price permission and the reporting window remain mandatory.
create or replace function public.wholesale_product_profit_costs(_pharmacy uuid,_starts_at timestamptz,_ends_at timestamptz)
returns table(item_id uuid,total_cost numeric) language plpgsql stable security definer
set search_path=public,pg_temp as $$
begin
  if auth.uid() is null
    or not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy))
    or not public.has_business_permission(_pharmacy,null,'procurement.view',false)
    or not public.has_business_permission(_pharmacy,null,'prices.selling',false)
    or not public.has_business_permission(_pharmacy,null,'prices.buying',false)
    or not public.has_business_permission(_pharmacy,null,'reports.finance',false)
    then raise exception 'Supplier profit access denied' using errcode='42501'; end if;
  if _starts_at is null or _ends_at is null or _ends_at<=_starts_at or _ends_at-_starts_at>interval '370 days'
    then raise exception 'Invalid profit reporting window'; end if;
  return query select c.item_id,c.total_cost from afyadawa_private.wholesale_cost_snapshots c
    join public.wholesale_order_items i on i.id=c.item_id join public.wholesale_orders o on o.id=i.order_id
    where o.supplier_id=_pharmacy and o.status in ('confirmed','preparing','dispatched','in_transit','delivered','completed')
      and o.reviewed_at>=_starts_at and o.reviewed_at<_ends_at;
end $$;
revoke all on function public.wholesale_product_profit_costs(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.wholesale_product_profit_costs(uuid,timestamptz,timestamptz) to authenticated;
