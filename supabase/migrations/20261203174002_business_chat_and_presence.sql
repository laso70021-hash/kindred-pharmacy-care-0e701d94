alter table public.wholesale_messages add column client_request uuid;
create unique index wholesale_message_request on public.wholesale_messages(sender_id,client_request) where client_request is not null;
create index wholesale_messages_pair_time on public.wholesale_messages(buyer_pharmacy_id,supplier_id,created_at desc);
create function afyadawa_private.business_chat_access(_buyer uuid,_supplier uuid,_side text,_write boolean default false)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(auth.uid() is not null and _buyer<>_supplier and _side in ('buyer','supplier')
 and exists(select 1 from public.pharmacies where id=_buyer) and exists(select 1 from public.pharmacies where id=_supplier)
 and public.has_business_permission(case when _side='buyer' then _buyer else _supplier end,null,case when _write then 'procurement.manage' else 'procurement.view' end,_write)
 and (exists(select 1 from public.wholesale_orders where buyer_pharmacy_id=_buyer and supplier_id=_supplier)
 or exists(select 1 from public.wholesale_messages where buyer_pharmacy_id=_buyer and supplier_id=_supplier)
 or _side='buyer' and exists(select 1 from public.pharmacies where id=_supplier and business_type='supplier')),false);
$$;
revoke all on function afyadawa_private.business_chat_access(uuid,uuid,text,boolean) from public,anon;
grant execute on function afyadawa_private.business_chat_access(uuid,uuid,text,boolean) to authenticated;
drop policy "Thread members read messages" on public.wholesale_messages;
drop policy "Thread members send messages" on public.wholesale_messages;
drop policy wholesale_messages_permission on public.wholesale_messages;
create policy business_chat_read on public.wholesale_messages for select to authenticated using(afyadawa_private.business_chat_access(buyer_pharmacy_id,supplier_id,'buyer') or afyadawa_private.business_chat_access(buyer_pharmacy_id,supplier_id,'supplier'));
revoke insert,update,delete on public.wholesale_messages from authenticated,anon;
create function public.send_business_message(_buyer uuid,_supplier uuid,_side text,_body text,_request uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare previous public.wholesale_messages; result uuid; sender text;
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side,true) then raise exception 'Business-wide procurement permission is required to send messages in this conversation' using errcode='42501'; end if;
 if _request is null or nullif(trim(_body),'') is null or length(_body)>2000 then raise exception 'Enter a message up to 2000 characters'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_request::text,0));
 select * into previous from public.wholesale_messages where sender_id=auth.uid() and client_request=_request;
 if found then
  if previous.buyer_pharmacy_id<>_buyer or previous.supplier_id<>_supplier or previous.sender_side<>_side or previous.body<>trim(_body) then raise exception 'This message request changed. Start a new message'; end if;
  return previous.id;
 end if;
 select full_name into sender from public.profiles where id=auth.uid();
 insert into public.wholesale_messages(buyer_pharmacy_id,supplier_id,sender_side,sender_id,sender_name,body,client_request)
 values(_buyer,_supplier,_side,auth.uid(),coalesce(nullif(sender,''),'Business staff'),trim(_body),_request) returning id into result;
 return result;
end $$;
create function public.business_chat_messages(_buyer uuid,_supplier uuid,_side text)
returns setof public.wholesale_messages language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side) then raise exception 'Business-wide procurement viewing permission is required for this conversation' using errcode='42501'; end if;
 return query select m.* from (select * from public.wholesale_messages where buyer_pharmacy_id=_buyer and supplier_id=_supplier order by created_at desc,id desc limit 300) m order by m.created_at,m.id;
end $$;
create function public.business_conversations(_pharmacy uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 return coalesce((select jsonb_agg(jsonb_build_object('buyerId',p.buyer,'supplierId',p.supplier,'side',case when p.buyer=_pharmacy then 'buyer' else 'supplier' end,'name',ph.name,'last',coalesce(m.body,'Start a conversation about your order'),'at',m.created_at) order by m.created_at desc nulls last)
 from (select buyer_pharmacy_id buyer,supplier_id supplier from public.wholesale_orders where buyer_pharmacy_id=_pharmacy or supplier_id=_pharmacy union select buyer_pharmacy_id,supplier_id from public.wholesale_messages where buyer_pharmacy_id=_pharmacy or supplier_id=_pharmacy) p
 join public.pharmacies ph on ph.id=case when p.buyer=_pharmacy then p.supplier else p.buyer end
 left join lateral(select body,created_at from public.wholesale_messages where buyer_pharmacy_id=p.buyer and supplier_id=p.supplier order by created_at desc,id desc limit 1)m on true
 where afyadawa_private.business_chat_access(p.buyer,p.supplier,case when p.buyer=_pharmacy then 'buyer' else 'supplier' end)),'[]'::jsonb);
end $$;

create table afyadawa_private.business_chat_presence(
 user_id uuid not null references auth.users(id),pharmacy_id uuid not null references public.pharmacies(id),client_id uuid not null,seen_at timestamptz not null default now(),primary key(user_id,pharmacy_id,client_id)
);
alter table afyadawa_private.business_chat_presence enable row level security;
revoke all on afyadawa_private.business_chat_presence from public,anon,authenticated;
create index business_chat_presence_lookup on afyadawa_private.business_chat_presence(pharmacy_id,seen_at);
create function public.business_chat_heartbeat(_pharmacy uuid,_client uuid,_active boolean default true)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.require_business_permission(_pharmacy,null,'procurement.view',false);
 if _client is null then raise exception 'Device session required'; end if;
 delete from afyadawa_private.business_chat_presence where user_id=auth.uid() and seen_at<now()-interval '5 minutes';
 if _active then insert into afyadawa_private.business_chat_presence(user_id,pharmacy_id,client_id) values(auth.uid(),_pharmacy,_client) on conflict(user_id,pharmacy_id,client_id) do update set seen_at=now();
 else delete from afyadawa_private.business_chat_presence where user_id=auth.uid() and pharmacy_id=_pharmacy and client_id=_client; end if;
end $$;
create function public.business_partner_online(_buyer uuid,_supplier uuid,_side text)
returns boolean language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not afyadawa_private.business_chat_access(_buyer,_supplier,_side) then raise exception 'Conversation access required' using errcode='42501'; end if;
 return exists(select 1 from afyadawa_private.business_chat_presence where pharmacy_id=case when _side='buyer' then _supplier else _buyer end and seen_at>now()-interval '90 seconds');
end $$;
revoke all on function public.send_business_message(uuid,uuid,text,text,uuid),public.business_chat_messages(uuid,uuid,text),public.business_conversations(uuid),public.business_chat_heartbeat(uuid,uuid,boolean),public.business_partner_online(uuid,uuid,text) from public,anon;
grant execute on function public.send_business_message(uuid,uuid,text,text,uuid),public.business_chat_messages(uuid,uuid,text),public.business_conversations(uuid),public.business_chat_heartbeat(uuid,uuid,boolean),public.business_partner_online(uuid,uuid,text) to authenticated;
notify pgrst,'reload schema';
