-- Minimal operational view: prices remain behind existing financial RLS policies.
create function public.order_fulfillment(_pharmacy uuid,_side text,_branch uuid default null,_order uuid default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
 if auth.uid() is null or _side is null or _side not in ('buyer','supplier') then raise exception 'Sign in and choose an order scope' using errcode='42501'; end if;
 if not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy)) then raise exception 'Business membership is required to view orders' using errcode='42501'; end if;
 if _side='supplier' then perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 elsif _branch is not null and not (public.can_access_branch(_pharmacy,_branch) and (public.has_business_permission(_pharmacy,_branch,'inventory.view') or public.has_business_permission(_pharmacy,_branch,'procurement.view'))) then
  raise exception 'Order or inventory viewing permission is required for this branch' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',o.id,'number',o.order_number,'status',o.status,'createdAt',o.created_at,'branchId',o.branch_id,
  'branchName',(select name from public.branches where id=o.branch_id),
  'partnerName',(select name from public.pharmacies where id=case when _side='supplier' then o.buyer_pharmacy_id else o.supplier_id end),
  'canManage',_side='supplier' and public.has_business_permission(_pharmacy,null,'procurement.manage',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager']::public.user_role[]),
  'canAdvance',_side='supplier' and public.has_business_permission(_pharmacy,null,'deliveries.manage',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager','delivery_rider']::public.user_role[]),
  'canReceive',_side='buyer' and public.has_business_permission(_pharmacy,o.branch_id,'procurement.receive',true) and public.can_write_pharmacy(_pharmacy,array['manager','inventory_manager']::public.user_role[]),
  'discrepancy',(select jsonb_build_object('note',d.note,'resolution',d.resolution_note,'resolved',d.resolved_at is not null) from public.order_receipt_discrepancies d where d.order_id=o.id),
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.product_name,'quantity',i.quantity,
   'batches',coalesce((select jsonb_agg(jsonb_build_object('number',a.batch_number,'expiry',a.expiry_date,'quantity',a.quantity) order by a.expiry_date,a.id) from public.wholesale_order_allocations a where a.item_id=i.id),'[]'::jsonb)) order by i.id) from public.wholesale_order_items i where i.order_id=o.id),'[]'::jsonb)
 ) order by o.created_at desc,o.id),'[]'::jsonb) into result
 from public.wholesale_orders o
 where (_order is null or o.id=_order)
 and case when _side='supplier' then o.supplier_id=_pharmacy else o.buyer_pharmacy_id=_pharmacy and (_branch is null or o.branch_id=_branch)
  and public.can_access_branch(_pharmacy,o.branch_id)
  and (public.has_business_permission(_pharmacy,o.branch_id,'inventory.view') or public.has_business_permission(_pharmacy,o.branch_id,'procurement.view')) end;
 return result;
end $$;
revoke all on function public.order_fulfillment(uuid,text,uuid,uuid) from public,anon;
grant execute on function public.order_fulfillment(uuid,text,uuid,uuid) to authenticated;

-- A repeated status request is a successful retry, never another state transition.
create or replace function public.advance_wholesale_order(_order uuid,_status text,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; next_status text;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found then raise exception 'Order not found or inaccessible' using errcode='42501'; end if;
 perform public.require_business_permission(o.supplier_id,null,'deliveries.manage',true);
 if not public.can_access_branch(o.supplier_id,null) or not public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager','delivery_rider']::public.user_role[]) then raise exception 'Authorized source delivery access required' using errcode='42501'; end if;
 if _status in ('preparing','dispatched','in_transit','delivered') and o.status=_status then return; end if;
 next_status:=case o.status when 'confirmed' then 'preparing' when 'preparing' then 'dispatched' when 'dispatched' then 'in_transit' when 'in_transit' then 'delivered' end;
 if next_status is null or _status is distinct from next_status then raise exception 'Order is %; next step is %',o.status,coalesce(next_status,'none'); end if;
 perform set_config('app.order_note',left(coalesce(_note,''),1000),true);
 update public.wholesale_orders set status=next_status where id=_order;
end $$;
notify pgrst,'reload schema';
