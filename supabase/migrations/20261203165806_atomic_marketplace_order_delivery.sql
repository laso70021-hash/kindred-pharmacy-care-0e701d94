create or replace function public.set_wholesale_order_delivery(_order uuid,_contact_name text,_contact_phone text,_address text,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found then raise exception 'Order not found or inaccessible' using errcode='42501'; end if;
 perform public.require_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.manage',true);
 if not public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) or not public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[]) then
  raise exception 'Receiving branch procurement access required' using errcode='42501';
 end if;
 if o.status not in ('quote_requested','payment_submitted') then raise exception 'This order was already reviewed'; end if;
 if nullif(trim(_contact_phone),'') is null or nullif(trim(_address),'') is null then raise exception 'Add a contact phone and delivery address'; end if;
 update public.wholesale_orders set contact_name=left(trim(_contact_name),120),contact_phone=left(trim(_contact_phone),40),delivery_address=left(trim(_address),300),delivery_note=left(nullif(trim(_note),''),500) where id=_order;
end $$;
create table afyadawa_private.marketplace_order_requests(
 buyer_id uuid not null references public.pharmacies(id),actor_id uuid not null references auth.users(id),request_id uuid not null,
 fingerprint text not null,order_id uuid not null references public.wholesale_orders(id),created_at timestamptz not null default now(),primary key(buyer_id,actor_id,request_id)
);
alter table afyadawa_private.marketplace_order_requests enable row level security;
revoke all on afyadawa_private.marketplace_order_requests from public,anon,authenticated;
create function public.submit_marketplace_order(_buyer uuid,_supplier uuid,_branch uuid,_items jsonb,_mode text,_method text,_reference text,_receipt_path text,_contact jsonb,_request uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid; previous afyadawa_private.marketplace_order_requests; fingerprint text;
begin
 perform public.require_business_permission(_buyer,_branch,'procurement.manage',true);
 if not public.can_access_branch(_buyer,_branch) or not public.can_write_pharmacy(_buyer,array['manager','inventory_manager']::public.user_role[]) then raise exception 'Receiving branch procurement access required' using errcode='42501'; end if;
 if _request is null or _mode is null or _mode not in ('pay','quote') or jsonb_typeof(_contact) is distinct from 'object' then raise exception 'Check the order type and delivery details'; end if;
 if nullif(trim(_contact->>'phone'),'') is null or nullif(trim(_contact->>'address'),'') is null then raise exception 'Add a contact phone and delivery address'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_supplier,_branch,_items,_mode,_method,_reference,_receipt_path,_contact)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(_buyer::text||auth.uid()::text||_request::text,0));
 select * into previous from afyadawa_private.marketplace_order_requests where buyer_id=_buyer and actor_id=auth.uid() and request_id=_request;
 if found then
  if previous.fingerprint<>fingerprint then raise exception 'This order request changed after submission. Open a new checkout.'; end if;
  return previous.order_id;
 end if;
 if coalesce(_receipt_path,'')<>'' and (split_part(_receipt_path,'/',1)<>auth.uid()::text or not exists(select 1 from storage.objects where bucket_id='payment-receipts' and name=_receipt_path)) then raise exception 'Invalid receipt'; end if;
 if _mode='quote' then result:=public.request_wholesale_quote(_buyer,_supplier,_branch,_items,_contact->>'note');
 else result:=public.place_wholesale_order(_buyer,_supplier,_branch,_items,_method,_reference,nullif(_receipt_path,'')); end if;
 perform public.set_wholesale_order_delivery(result,_contact->>'name',_contact->>'phone',_contact->>'address',_contact->>'note');
 insert into afyadawa_private.marketplace_order_requests(buyer_id,actor_id,request_id,fingerprint,order_id) values(_buyer,auth.uid(),_request,fingerprint,result);
 return result;
end $$;
revoke all on function public.submit_marketplace_order(uuid,uuid,uuid,jsonb,text,text,text,text,jsonb,uuid) from public,anon;
grant execute on function public.submit_marketplace_order(uuid,uuid,uuid,jsonb,text,text,text,text,jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
