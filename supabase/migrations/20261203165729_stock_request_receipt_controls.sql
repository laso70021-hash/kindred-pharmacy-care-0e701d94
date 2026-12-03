-- Local review migration. Do not apply to a hosted project as part of local testing.
create schema if not exists afyadawa_private;

alter table public.stock_transfers add column required_delivery_date date;
create table afyadawa_private.stock_request_keys (
  user_id uuid not null references auth.users(id), request_key uuid not null,
  payload jsonb not null, transfer_id uuid not null references public.stock_transfers(id),
  primary key(user_id,request_key)
);
alter table afyadawa_private.stock_request_keys enable row level security;
revoke all on afyadawa_private.stock_request_keys from public,anon,authenticated;

create function public.submit_stock_request(_pharmacy uuid,_to_branch uuid,_from_branch uuid,_items jsonb,
  _priority text,_reason text,_notes text,_required_by date,_key uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp set timezone='Africa/Dar_es_Salaam' as $$
declare original afyadawa_private.stock_request_keys; payload jsonb; transfer uuid;
begin
  perform public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',true);
  if _key is null or auth.uid() is null then raise exception 'Sign in and supply a request key'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500
    then raise exception 'Choose 1 to 500 products'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where e-array['product_id','quantity']<>'{}'::jsonb or coalesce(e->>'quantity','') !~ '^[1-9][0-9]{0,5}$')
    or (select count(distinct e->>'product_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items)
    then raise exception 'Choose each product once with a whole quantity between 1 and 999999'; end if;
  payload:=jsonb_build_object('pharmacy',_pharmacy,'to',_to_branch,'from',_from_branch,'items',_items,'priority',_priority,'reason',_reason,'notes',_notes,'required_by',_required_by);
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_key::text,0));
  select * into original from afyadawa_private.stock_request_keys where user_id=auth.uid() and request_key=_key;
  if found then
    if original.payload<>payload then raise exception 'Request changed; use a new request key'; end if;
    return original.transfer_id;
  end if;
  if _required_by is null or _required_by<current_date then raise exception 'Choose a required delivery date today or later'; end if;
  transfer:=public.request_stock_transfer(_pharmacy,_to_branch,_from_branch,_items,_priority,_reason,_notes);
  update public.stock_transfers set required_delivery_date=_required_by where id=transfer;
  insert into afyadawa_private.stock_request_keys values(auth.uid(),_key,payload,transfer);
  return transfer;
end $$;
revoke all on function public.submit_stock_request(uuid,uuid,uuid,jsonb,text,text,text,date,uuid) from public,anon;
grant execute on function public.submit_stock_request(uuid,uuid,uuid,jsonb,text,text,text,date,uuid) to authenticated;

create table public.stock_receipt_discrepancies (
  transfer_id uuid primary key references public.stock_transfers(id),
  reported_by uuid not null references auth.users(id),
  reported_at timestamptz not null default now(),
  comments jsonb not null,
  note text,
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  resolution_note text,
  check ((resolved_by is null) = (resolved_at is null)),
  check (resolved_by is distinct from reported_by)
);
alter table public.stock_receipt_discrepancies enable row level security;
grant select on public.stock_receipt_discrepancies to authenticated;
create policy stock_receipt_discrepancies_read on public.stock_receipt_discrepancies
for select to authenticated using (exists (
  select 1 from public.stock_transfers t where t.id=transfer_id
    and (public.user_belongs_to_pharmacy(t.pharmacy_id) or public.is_platform_admin())
    and (public.can_access_branch(t.pharmacy_id,t.to_branch_id)
      or public.can_access_branch(t.pharmacy_id,t.from_branch_id))
));

create or replace function public.stock_request_catalogue(_pharmacy uuid,_to_branch uuid,_from_branch uuid default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp
set timezone='Africa/Dar_es_Salaam' as $$
declare result jsonb;
begin
  perform public.require_business_permission(_pharmacy,_to_branch,'inventory.transfer',false);
  if not public.can_access_branch(_pharmacy,_to_branch)
    or not exists(select 1 from public.branches where id=_to_branch and pharmacy_id=_pharmacy and is_active)
    then raise exception 'An authorized receiving branch is required'; end if;
  if _from_branch is not null and (_from_branch=_to_branch
    or not public.can_access_branch(_pharmacy,_from_branch)
    or not exists(select 1 from public.branches where id=_from_branch and pharmacy_id=_pharmacy and is_active))
    then raise exception 'Select a different authorized source branch in this business'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id',p.id,'name',p.name,'generic_name',coalesce(p.generic_name,''),
    'strength',coalesce(p.strength,''),'dosage_form',coalesce(p.dosage_form,''),
    'sku',coalesce(p.sku,''),'barcode',coalesce(p.barcode,''),
    'unit_of_measurement',coalesce(p.unit_of_measurement,''),'packaging',coalesce(p.packaging,''),
    'on_hand',coalesce((select sum(b.quantity) from public.inventory_batches b where b.product_id=p.id and b.branch_id=_to_branch and b.pharmacy_id=_pharmacy and b.quantity>0 and b.expiry_date>=current_date),0),
    'reserved',greatest(0,coalesce((select sum(b.quantity) from public.inventory_batches b where b.product_id=p.id and b.branch_id=_to_branch and b.pharmacy_id=_pharmacy and b.quantity>0 and b.expiry_date>=current_date),0)-public.transfer_available_qty(p.id,_to_branch,null)),
    'pending_customer_orders',case when public.can_access_branch(_pharmacy,null) then coalesce((select sum(i.quantity) from public.wholesale_order_items i join public.wholesale_orders o on o.id=i.order_id where i.supplier_product_id=p.id and o.supplier_id=_pharmacy and o.status in ('quote_requested','quoted','payment_submitted')),0) end,
    'available',public.transfer_available_qty(p.id,_to_branch,null),
    'minimum',nullif(p.min_stock_level,0),
    'incoming',coalesce((select sum(case when t.status='approved' then i.approved_qty else i.dispatched_qty end)
      from public.stock_transfer_items i join public.stock_transfers t on t.id=i.transfer_id
      where i.product_id=p.id and t.pharmacy_id=_pharmacy and t.to_branch_id=_to_branch
        and t.status in ('approved','in_transit')),0),
    'source_available',case when _from_branch is not null then public.transfer_available_qty(p.id,_from_branch,null) end
  ) order by p.name,p.id),'[]'::jsonb) into result
  from public.products p where p.pharmacy_id=_pharmacy and p.is_active;
  return result;
end $$;

-- Receiving an external delivery is all-or-nothing when a discrepancy is reported.
create table public.order_receipt_discrepancies (
  order_id uuid primary key references public.wholesale_orders(id),
  reported_by uuid not null references auth.users(id),
  note text not null check(length(trim(note)) between 1 and 4000),
  reported_at timestamptz not null default now(),
  resolved_by uuid references auth.users(id), resolved_at timestamptz, resolution_note text,
  check(resolved_by is distinct from reported_by),
  check((resolved_by is null)=(resolved_at is null))
);
alter table public.order_receipt_discrepancies enable row level security;
grant select on public.order_receipt_discrepancies to authenticated;
create policy order_receipt_discrepancies_read on public.order_receipt_discrepancies for select to authenticated
using(exists(select 1 from public.wholesale_orders o where o.id=order_id and
  (public.is_platform_admin() or public.user_belongs_to_pharmacy(o.buyer_pharmacy_id) and public.can_access_branch(o.buyer_pharmacy_id,o.branch_id)
   or public.user_belongs_to_pharmacy(o.supplier_id) and public.can_access_branch(o.supplier_id,null))));

create function public.report_order_receipt_discrepancy(_order uuid,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found or inaccessible'; end if;
  perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true);
  if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) then raise exception 'Receiving branch access required'; end if;
  if o.status not in ('dispatched','in_transit','delivered') then raise exception 'Only dispatched deliveries can be disputed'; end if;
  if nullif(trim(_note),'') is null then raise exception 'Describe how the delivery differs from the order'; end if;
  select * into d from public.order_receipt_discrepancies where order_id=_order;
  if found then
    if d.reported_by=auth.uid() and d.note=_note and d.resolved_at is null then return; end if;
    if d.resolved_at is null then raise exception 'A discrepancy is already recorded; contact the source manager'; end if;
    update public.order_receipt_discrepancies set reported_by=auth.uid(),note=_note,reported_at=now(),resolved_by=null,resolved_at=null,resolution_note=null where order_id=_order;
    insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Receipt discrepancy reopened: '||_note);
    return;
  end if;
  insert into public.order_receipt_discrepancies(order_id,reported_by,note) values(_order,auth.uid(),_note);
  insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Receipt on hold: '||_note);
end $$;
revoke all on function public.report_order_receipt_discrepancy(uuid,text) from public,anon;
grant execute on function public.report_order_receipt_discrepancy(uuid,text) to authenticated;

create function public.resolve_order_receipt_discrepancy(_order uuid,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found or inaccessible'; end if;
  perform public.require_business_permission(o.supplier_id,null,'procurement.manage',true);
  if not public.can_access_branch(o.supplier_id,null) then raise exception 'Source business-wide procurement access required'; end if;
  select * into d from public.order_receipt_discrepancies where order_id=_order for update;
  if not found then raise exception 'No reported discrepancy exists'; end if;
  if d.reported_by=auth.uid() then raise exception 'An independent source manager must verify the delivery'; end if;
  if d.resolved_at is not null then return; end if;
  if nullif(trim(_note),'') is null then raise exception 'Document how the original delivery quantities were verified or corrected'; end if;
  update public.order_receipt_discrepancies set resolved_by=auth.uid(),resolved_at=now(),resolution_note=_note where order_id=_order;
  insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Source manager verified original dispatch quantities. Receiver confirmation required: '||_note);
end $$;
revoke all on function public.resolve_order_receipt_discrepancy(uuid,text) from public,anon;
grant execute on function public.resolve_order_receipt_discrepancy(uuid,text) to authenticated;
revoke all on function public.stock_request_catalogue(uuid,uuid,uuid) from public,anon;
grant execute on function public.stock_request_catalogue(uuid,uuid,uuid) to authenticated;

-- Preserve the existing transactional allocation code behind a non-client callable function.
alter function public.receive_stock_transfer(uuid,jsonb,text) set schema afyadawa_private;
alter function afyadawa_private.receive_stock_transfer(uuid,jsonb,text) rename to receive_stock_transfer_manifest;
revoke all on function afyadawa_private.receive_stock_transfer_manifest(uuid,jsonb,text) from public,anon,authenticated;

create or replace function public.receive_stock_transfer(_transfer uuid,_items jsonb,_note text default null)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.stock_transfers; payload jsonb;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  if not public.can_access_branch(t.pharmacy_id,t.to_branch_id) then raise exception 'Receiving branch access is required'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items)>500 then raise exception 'Invalid receiving comments'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where jsonb_typeof(e)<>'object'
    or e ?| array['received','damaged','quantity','received_qty','damaged_qty']
    or exists(select 1 from jsonb_object_keys(e) k where k not in ('item_id','note'))
    or not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id')
    or length(coalesce(e->>'note',''))>2000)
    then raise exception 'Received quantities are locked to the dispatch record. Send item comments only.'; end if;
  if (select count(*) from jsonb_array_elements(_items))<>(select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)
    then raise exception 'Duplicate receipt item'; end if;
  if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer and resolved_at is null)
    then raise exception 'This delivery has an unresolved discrepancy. An independent authorized manager must resolve it first.'; end if;
  if t.status in ('received','partially_received') then return t.status; end if;
  if t.status<>'in_transit' then raise exception 'Only dispatched stock can be received'; end if;
  if exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and coalesce(i.dispatched_qty,0)<>(select coalesce(sum(b.quantity),0) from public.stock_transfer_batches b where b.item_id=i.id))
    then raise exception 'The batch manifest does not match dispatched quantities. Ask the dispatch manager to investigate.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id',i.id,'received',i.dispatched_qty,'damaged',0,
    'note',(select e->>'note' from jsonb_array_elements(_items) e where e->>'item_id'=i.id::text))),'[]') into payload
  from public.stock_transfer_items i where i.transfer_id=_transfer and i.dispatched_qty>0;
  return afyadawa_private.receive_stock_transfer_manifest(_transfer,payload,_note);
end $$;
revoke all on function public.receive_stock_transfer(uuid,jsonb,text) from public,anon;
grant execute on function public.receive_stock_transfer(uuid,jsonb,text) to authenticated;

create function public.report_stock_receipt_discrepancy(_transfer uuid,_items jsonb,_note text default null)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.stock_transfers;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  if not public.can_access_branch(t.pharmacy_id,t.to_branch_id) then raise exception 'Receiving branch access is required'; end if;
  if t.status<>'in_transit' then raise exception 'Only an in-transit delivery can be disputed'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items)>500 or length(coalesce(_note,''))>4000
    then raise exception 'Invalid discrepancy comments'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where jsonb_typeof(e)<>'object'
    or exists(select 1 from jsonb_object_keys(e) k where k not in ('item_id','note'))
    or not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id')
    or length(coalesce(e->>'note',''))>2000)
    then raise exception 'Report item comments only; receiving quantities cannot be changed'; end if;
  if nullif(trim(_note),'') is null and not exists(select 1 from jsonb_array_elements(_items) e where nullif(trim(e->>'note'),'') is not null)
    then raise exception 'Describe how this delivery differs from the dispatch record'; end if;
  if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer) then
    if exists(select 1 from public.stock_receipt_discrepancies where transfer_id=_transfer and reported_by=auth.uid() and comments=_items and note is not distinct from _note) then return 'disputed'; end if;
    raise exception 'A discrepancy is already recorded for this transfer; contact the reviewing manager';
  end if;
  insert into public.stock_receipt_discrepancies(transfer_id,reported_by,comments,note) values(_transfer,auth.uid(),_items,_note);
  insert into public.stock_transfer_events(transfer_id,action,actor_id,note) values(_transfer,'receipt_disputed',auth.uid(),_note);
  return 'disputed';
end $$;
revoke all on function public.report_stock_receipt_discrepancy(uuid,jsonb,text) from public,anon;
grant execute on function public.report_stock_receipt_discrepancy(uuid,jsonb,text) to authenticated;

-- Managers resolve discrepancies, never the employee who reported the receipt.
-- This posts only the independently verified quantity against existing dispatched batches.
create function public.resolve_stock_receipt_discrepancy(_transfer uuid,_items jsonb,_note text)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.stock_transfers; d public.stock_receipt_discrepancies; result text;
begin
  select * into t from public.stock_transfers where id=_transfer for update;
  if not found then raise exception 'Transfer not found or inaccessible'; end if;
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.approve_transfer',true);
  perform public.require_business_permission(t.pharmacy_id,t.to_branch_id,'inventory.receive',true);
  select * into d from public.stock_receipt_discrepancies where transfer_id=_transfer for update;
  if not found then raise exception 'No reported discrepancy exists'; end if;
  if d.reported_by=auth.uid() then raise exception 'Another authorized manager must verify this discrepancy'; end if;
  if d.resolved_at is not null then return t.status; end if;
  if nullif(trim(_note),'') is null then raise exception 'A resolution reason is required'; end if;
  if jsonb_typeof(_items) is distinct from 'array' then raise exception 'Verify every dispatched item'; end if;
  if jsonb_array_length(_items)<>(select count(*) from public.stock_transfer_items where transfer_id=_transfer and dispatched_qty>0)
    or (select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items)
    or exists(select 1 from jsonb_array_elements(_items) e where not exists(select 1 from public.stock_transfer_items i where i.transfer_id=_transfer and i.id::text=e->>'item_id' and i.dispatched_qty>0)
      or not (e ? 'received' and e ? 'damaged') or jsonb_typeof(e->'received')<>'number' or jsonb_typeof(e->'damaged')<>'number'
      or (e->>'received')::numeric<>trunc((e->>'received')::numeric) or (e->>'damaged')::numeric<>trunc((e->>'damaged')::numeric))
    then raise exception 'Verify every dispatched item exactly once using whole quantities'; end if;
  result:=afyadawa_private.receive_stock_transfer_manifest(_transfer,_items,_note);
  update public.stock_receipt_discrepancies set resolved_by=auth.uid(),resolved_at=now(),resolution_note=_note where transfer_id=_transfer;
  insert into public.stock_transfer_events(transfer_id,action,actor_id,note) values(_transfer,'discrepancy_resolved',auth.uid(),_note);
  return result;
end $$;
revoke all on function public.resolve_stock_receipt_discrepancy(uuid,jsonb,text) from public,anon;
grant execute on function public.resolve_stock_receipt_discrepancy(uuid,jsonb,text) to authenticated;

-- Pharmacies expose stock to another business only by an explicit source-owner grant.
create table public.business_stock_connections (
  source_id uuid not null references public.pharmacies(id),
  buyer_id uuid not null references public.pharmacies(id),
  granted_by uuid not null references auth.users(id),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(source_id,buyer_id), check(source_id<>buyer_id)
);
alter table public.business_stock_connections enable row level security;
grant select on public.business_stock_connections to authenticated;
create policy business_stock_connections_read on public.business_stock_connections for select to authenticated
using (public.is_platform_admin() or public.user_belongs_to_pharmacy(source_id) or public.user_belongs_to_pharmacy(buyer_id));

create function public.share_business_stock(_source uuid,_buyer uuid,_enabled boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not (public.is_pharmacy_owner(_source) or public.is_platform_admin()) then raise exception 'Only the source business owner can share its catalogue'; end if;
  perform public.require_business_permission(_source,null,'procurement.manage',true);
  if _source=_buyer or not exists(select 1 from public.pharmacies where id=_buyer and public.pharmacy_is_current(id)) then raise exception 'Choose another active business using its actual database ID'; end if;
  insert into public.business_stock_connections(source_id,buyer_id,granted_by,enabled) values(_source,_buyer,auth.uid(),_enabled)
    on conflict(source_id,buyer_id) do update set granted_by=auth.uid(),enabled=excluded.enabled,updated_at=now();
end $$;
revoke all on function public.share_business_stock(uuid,uuid,boolean) from public,anon;
grant execute on function public.share_business_stock(uuid,uuid,boolean) to authenticated;

create function public.stock_order_catalogue(_buyer uuid,_branch uuid)
returns table(product_id uuid,supplier_id uuid,supplier_name text,supplier_city text,name text,generic_name text,
  dosage_form text,strength text,unit_price numeric,image_url text,is_prescription_required boolean,stock bigint,unit_of_measurement text,packaging text,buyer_stock jsonb)
language plpgsql stable security definer set search_path=public,pg_temp set timezone='Africa/Dar_es_Salaam' as $$
begin
  perform public.require_business_permission(_buyer,_branch,'procurement.view',false);
  perform public.require_business_permission(_buyer,_branch,'prices.buying',false);
  if not public.can_access_branch(_buyer,_branch) then raise exception 'Receiving branch access required'; end if;
  return query select p.id,s.id,s.name,s.city,p.name,p.generic_name,p.dosage_form,p.strength,p.selling_price,p.image_url,
    coalesce(p.is_prescription_required,false),coalesce((select sum(public.transfer_available_qty(p.id,b.id,null)) from public.branches b where b.pharmacy_id=s.id and b.is_active),0)::bigint,p.unit_of_measurement,p.packaging,
    (select case when count(*)=1 then (jsonb_agg(jsonb_build_object('product_id',bp.id,'available',public.transfer_available_qty(bp.id,_branch,null),'minimum',nullif(bp.min_stock_level,0),
      'incoming',coalesce((select sum(i.quantity) from public.wholesale_order_items i join public.wholesale_orders o on o.id=i.order_id where o.buyer_pharmacy_id=_buyer and o.branch_id=_branch and i.supplier_product_id=p.id and o.status in ('confirmed','preparing','dispatched','in_transit','delivered')),0)+
      coalesce((select sum(case when t.status='approved' then ti.approved_qty else ti.dispatched_qty end) from public.stock_transfer_items ti join public.stock_transfers t on t.id=ti.transfer_id where t.to_branch_id=_branch and t.pharmacy_id=_buyer and ti.product_id=bp.id and t.status in ('approved','in_transit')),0))) -> 0) else null end
      from public.products bp where bp.pharmacy_id=_buyer and bp.is_active and lower(bp.name)=lower(p.name)
        and lower(coalesce(bp.strength,''))=lower(coalesce(p.strength,'')) and lower(coalesce(bp.dosage_form,''))=lower(coalesce(p.dosage_form,''))
        and nullif(trim(p.unit_of_measurement),'') is not null and lower(bp.unit_of_measurement)=lower(p.unit_of_measurement)
        and lower(coalesce(bp.packaging,''))=lower(coalesce(p.packaging,'')))
    from public.products p join public.pharmacies s on s.id=p.pharmacy_id
    where s.id<>_buyer and public.pharmacy_is_current(s.id) and p.is_active
      and (s.business_type='supplier' or exists(select 1 from public.business_stock_connections c where c.source_id=s.id and c.buyer_id=_buyer and c.enabled))
    order by s.name,p.name;
end $$;
revoke all on function public.stock_order_catalogue(uuid,uuid) from public,anon;
grant execute on function public.stock_order_catalogue(uuid,uuid) to authenticated;

create or replace function public.request_wholesale_quote(_buyer uuid,_supplier uuid,_branch uuid,_items jsonb,_note text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare _id uuid:=gen_random_uuid(); item jsonb; p public.products; qty int; total numeric:=0;
begin
  perform public.require_business_permission(_buyer,_branch,'procurement.manage',true);
  if not public.can_access_branch(_buyer,_branch) or not public.can_write_pharmacy(_buyer,array['manager','inventory_manager']::public.user_role[])
    then raise exception 'Authorized procurement access is required'; end if;
  if _buyer=_supplier or not exists(select 1 from public.pharmacies s where s.id=_supplier and public.pharmacy_is_current(s.id)
    and (s.business_type='supplier' or exists(select 1 from public.business_stock_connections c where c.source_id=s.id and c.buyer_id=_buyer and c.enabled)))
    then raise exception 'Source unavailable. Pharmacy sources must explicitly share their catalogue with your business.'; end if;
  if not exists(select 1 from public.branches where id=_branch and pharmacy_id=_buyer and is_active) then raise exception 'Choose an active receiving branch'; end if;
  if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500 then raise exception 'Choose 1 to 500 products'; end if;
  if exists(select 1 from jsonb_array_elements(_items) e where coalesce(e->>'quantity','') !~ '^[1-9][0-9]{0,5}$') then raise exception 'Enter whole positive quantities'; end if;
  if (select count(distinct e->>'product_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items) then raise exception 'Combine repeated products'; end if;
  insert into public.wholesale_orders(id,order_number,buyer_pharmacy_id,supplier_id,branch_id,status,payment_method,delivery_note,created_by)
    values(_id,'QR-'||to_char(now(),'YYMMDD')||'-'||upper(substr(_id::text,1,5)),_buyer,_supplier,_branch,'quote_requested','pending',nullif(trim(_note),''),auth.uid());
  for item in select value from jsonb_array_elements(_items) loop
    qty:=(item->>'quantity')::int;
    select * into p from public.products where products.id=public.try_uuid(item->>'product_id') and pharmacy_id=_supplier and is_active for share;
    if not found then raise exception 'Source product is no longer available'; end if;
    insert into public.wholesale_order_items(order_id,supplier_product_id,product_name,quantity,unit_price,total_price)
      values(_id,p.id,p.name||coalesce(' '||nullif(p.strength,''),''),qty,p.selling_price,p.selling_price*qty);
    total:=total+p.selling_price*qty;
  end loop;
  update public.wholesale_orders set total_amount=total where wholesale_orders.id=_id;
  return _id;
end $$;

-- Keep the existing idempotent create/merge routine, extending only source eligibility.
do $$ declare original text; updated text;
begin
  original:=pg_get_functiondef('public.submit_restock_order(uuid,uuid,uuid,jsonb,text,uuid,integer,uuid)'::regprocedure);
  updated:=replace(original,
    'IF NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_supplier AND business_type=''supplier'' AND pharmacy_is_current(id)) THEN RAISE EXCEPTION ''Supplier unavailable''; END IF;',
    'IF _buyer=_supplier OR NOT EXISTS(SELECT 1 FROM pharmacies s WHERE s.id=_supplier AND pharmacy_is_current(s.id) AND (s.business_type=''supplier'' OR EXISTS(SELECT 1 FROM public.business_stock_connections c WHERE c.source_id=s.id AND c.buyer_id=_buyer AND c.enabled))) THEN RAISE EXCEPTION ''Source unavailable or catalogue access has been revoked''; END IF;');
  if updated=original then raise exception 'Restock source eligibility contract changed; review migration before applying'; end if;
  execute updated;
end $$;

create or replace function public.review_wholesale_order(_order uuid,_decision text,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp set timezone='Africa/Dar_es_Salaam' as $$
declare o public.wholesale_orders; item record; batch record; need int; take int; protected int;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found'; end if;
  perform public.require_business_permission(o.supplier_id,null,'procurement.manage',true);
  if not public.can_access_branch(o.supplier_id,null) or not public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Business-wide source procurement access required'; end if;
  if o.status<>'payment_submitted' then raise exception 'This order was already reviewed'; end if;
  if _decision='reject' then update public.wholesale_orders set status='rejected',supplier_note=_note,reviewed_by=auth.uid(),reviewed_at=now() where id=_order; return; end if;
  if _decision<>'accept' then raise exception 'Unknown decision'; end if;
  perform set_config('app.wholesale_transfer','on',true);
  -- Same product locks and ordering used by transfer/sale paths.
  perform 1 from public.products p where p.id in(select supplier_product_id from public.wholesale_order_items where order_id=_order) order by p.id for update;
  for item in select * from public.wholesale_order_items where order_id=_order order by supplier_product_id loop
    if not exists(select 1 from public.products where id=item.supplier_product_id and pharmacy_id=o.supplier_id and is_active) then raise exception 'Source product is no longer available'; end if;
    need:=item.quantity;
    for batch in select b.* from public.inventory_batches b join public.branches br on br.id=b.branch_id and br.pharmacy_id=o.supplier_id and br.is_active
      where b.product_id=item.supplier_product_id and b.pharmacy_id=o.supplier_id and b.quantity>0 and b.expiry_date>=current_date order by b.expiry_date,b.created_at,b.id for update of b loop
      exit when need=0;
      select coalesce(sum(quantity),0)::int into protected from afyadawa_private.continuity_reservations where batch_id=batch.id;
      take:=least(need,greatest(0,batch.quantity-protected),public.transfer_available_qty(item.supplier_product_id,batch.branch_id,null));
      if take<=0 then continue; end if;
      update public.inventory_batches set quantity=quantity-take,updated_at=now() where id=batch.id;
      insert into public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by)
        values(o.supplier_id,item.supplier_product_id,batch.id,'wholesale_out',-take,_order,'Order '||o.order_number,auth.uid());
      insert into public.wholesale_order_allocations(order_id,item_id,batch_number,expiry_date,quantity) values(_order,item.id,batch.batch_number,batch.expiry_date,take);
      need:=need-take;
    end loop;
    if need<>0 then raise exception 'Not enough unreserved, unexpired stock of % to fill this order',item.product_name; end if;
  end loop;
  update public.wholesale_orders set status='confirmed',supplier_note=_note,reviewed_by=auth.uid(),reviewed_at=now() where id=_order;
end $$;

create or replace function public.receive_wholesale_order(_order uuid,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp set timezone='Africa/Dar_es_Salaam' as $$
declare o public.wholesale_orders; item record; sp public.products; allocation record; buyer_product uuid; matches uuid[]; batch_id uuid;
begin
  select * into o from public.wholesale_orders where id=_order for update;
  if not found then raise exception 'Order not found'; end if;
  perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true);
  if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) or not public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Authorized receiving-branch procurement access required'; end if;
  if exists(select 1 from public.order_receipt_discrepancies where order_id=_order and resolved_at is null) then raise exception 'Receipt on hold: the source manager must resolve the delivery discrepancy'; end if;
  if o.status='completed' then return; end if;
  if o.status not in ('dispatched','in_transit','delivered') then raise exception 'This order has not been dispatched'; end if;
  perform set_config('app.wholesale_transfer','on',true);
  perform pg_advisory_xact_lock(hashtextextended(o.buyer_pharmacy_id::text||':stock-receipt',0));
  for item in select * from public.wholesale_order_items where order_id=_order order by supplier_product_id loop
    if item.quantity<>(select coalesce(sum(quantity),0) from public.wholesale_order_allocations where item_id=item.id)
      then raise exception 'Dispatched batch quantities do not match the order; contact the source manager'; end if;
    if exists(select 1 from public.wholesale_order_allocations where item_id=item.id and expiry_date<current_date) then raise exception 'Delivery contains expired stock; report a discrepancy before receiving'; end if;
    select * into sp from public.products where id=item.supplier_product_id and pharmacy_id=o.supplier_id;
    if not found then raise exception 'Source product identity is missing'; end if;
    select array_agg(id) into matches from public.products where pharmacy_id=o.buyer_pharmacy_id and lower(name)=lower(sp.name)
      and lower(coalesce(strength,''))=lower(coalesce(sp.strength,'')) and lower(coalesce(dosage_form,''))=lower(coalesce(sp.dosage_form,''))
      and lower(coalesce(unit_of_measurement,''))=lower(coalesce(sp.unit_of_measurement,'')) and lower(coalesce(packaging,''))=lower(coalesce(sp.packaging,''));
    if cardinality(matches)>1 then raise exception 'Multiple receiving products match this medicine and pack; resolve the catalogue identity first'; end if;
    buyer_product:=matches[1];
    if buyer_product is null then
      insert into public.products(pharmacy_id,name,generic_name,dosage_form,strength,cost_price,selling_price,is_prescription_required,image_url,is_active,unit_of_measurement,packaging)
        values(o.buyer_pharmacy_id,sp.name,sp.generic_name,sp.dosage_form,sp.strength,item.unit_price,item.unit_price,coalesce(sp.is_prescription_required,false),sp.image_url,true,sp.unit_of_measurement,sp.packaging) returning id into buyer_product;
    else
      update public.products set cost_price=item.unit_price,image_url=coalesce(image_url,sp.image_url) where id=buyer_product;
    end if;
    for allocation in select * from public.wholesale_order_allocations where item_id=item.id loop
      insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date,received_date)
        values(o.buyer_pharmacy_id,o.branch_id,buyer_product,allocation.batch_number,allocation.quantity,item.unit_price,allocation.expiry_date,current_date) returning id into batch_id;
      insert into public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by)
        values(o.buyer_pharmacy_id,buyer_product,batch_id,'stock_in',allocation.quantity,_order,'Supplier order '||o.order_number,auth.uid());
    end loop;
  end loop;
  perform set_config('app.order_note',coalesce(_note,''),true);
  update public.wholesale_orders set status='completed' where id=_order;
end $$;
