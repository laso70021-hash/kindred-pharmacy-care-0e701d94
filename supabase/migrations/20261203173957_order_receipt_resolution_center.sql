alter table public.order_receipt_discrepancies
 add column item_issues jsonb not null default '[]',
 add column state text not null default 'open' check(state in ('open','proposed','agreed','escalated')),
 add column proposal_note text, add column proposed_by uuid references auth.users(id),
 add column accepted_by uuid references auth.users(id), add column revision bigint not null default 1;
update public.order_receipt_discrepancies set state='agreed' where resolved_at is not null;

create function afyadawa_private.order_case_access(_order uuid,_side text default null,_write boolean default false)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select auth.uid() is not null and exists(select 1 from public.wholesale_orders o where o.id=_order and
 ((_side is null or _side='buyer') and public.can_access_branch(o.buyer_pharmacy_id,o.branch_id) and
 case when _write then public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.receive',true) and public.can_write_pharmacy(o.buyer_pharmacy_id,array['manager','inventory_manager']::public.user_role[])
 else public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'inventory.view') or public.has_business_permission(o.buyer_pharmacy_id,o.branch_id,'procurement.view') end
 or (_side is null or _side='supplier') and public.can_access_branch(o.supplier_id,null) and
 public.has_business_permission(o.supplier_id,null,case when _write then 'procurement.manage' else 'procurement.view' end,_write)
 and (not _write or public.can_write_pharmacy(o.supplier_id,array['manager','inventory_manager']::public.user_role[]))));
$$;
revoke all on function afyadawa_private.order_case_access(uuid,text,boolean) from public,anon;
grant execute on function afyadawa_private.order_case_access(uuid,text,boolean) to authenticated;
create table public.order_resolution_events(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references public.wholesale_orders(id),
 actor_id uuid not null references auth.users(id),action text not null,note text not null,
 items jsonb not null default '[]',created_at timestamptz not null default now()
);
alter table public.order_resolution_events enable row level security;
grant select on public.order_resolution_events to authenticated;
create policy order_case_events_read on public.order_resolution_events for select to authenticated using(afyadawa_private.order_case_access(order_id));
drop policy order_receipt_discrepancies_read on public.order_receipt_discrepancies;
create policy order_receipt_discrepancies_read on public.order_receipt_discrepancies for select to authenticated using(afyadawa_private.order_case_access(order_id));

create function public.report_order_item_issues(_order uuid,_items jsonb,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if o.status not in ('dispatched','in_transit','delivered') then raise exception 'Problems can be reported for dispatched deliveries before receipt'; end if;
 if nullif(trim(_note),'') is null or length(_note)>4000 then raise exception 'Describe the delivery problem (up to 4000 characters)'; end if;
 if jsonb_typeof(_items) is distinct from 'array' or jsonb_array_length(_items) not between 1 and 500 then raise exception 'Select the products with a problem'; end if;
 if exists(select 1 from jsonb_array_elements(_items) e where e-array['item_id','condition','note']<>'{}'::jsonb
  or coalesce(e->>'condition','') not in ('damaged','missing','wrong_product','expired','other') or length(coalesce(e->>'note',''))>1000
  or not exists(select 1 from public.wholesale_order_items i where i.order_id=_order and i.id::text=e->>'item_id'))
  or (select count(distinct e->>'item_id') from jsonb_array_elements(_items) e)<>jsonb_array_length(_items) then raise exception 'Choose each affected order product once; quantities cannot be changed'; end if;
 select * into d from public.order_receipt_discrepancies where order_id=_order;
 if found and d.resolved_at is null then
  if d.reported_by=auth.uid() and d.item_issues=_items and d.note=_note then return; end if;
  raise exception 'An active case already exists. Add a comment in the Resolution Center';
 end if;
 insert into public.order_receipt_discrepancies(order_id,reported_by,note,item_issues)
 values(_order,auth.uid(),trim(_note),_items)
 on conflict(order_id) do update set reported_by=auth.uid(),reported_at=now(),note=excluded.note,item_issues=_items,state='open',resolved_by=null,resolved_at=null,resolution_note=null,proposed_by=null,proposal_note=null,accepted_by=null,revision=order_receipt_discrepancies.revision+1;
 insert into public.order_resolution_events(order_id,actor_id,action,note,items) values(_order,auth.uid(),'reported',trim(_note),_items);
 insert into public.wholesale_order_events(order_id,status,actor_id,note) values(_order,o.status,auth.uid(),'Delivery problem reported; inventory receipt on hold');
end $$;

create function public.order_resolution_action(_order uuid,_action text,_note text,_expected bigint)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; d public.order_receipt_discrepancies;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,null,true) then raise exception 'Order resolution permission required' using errcode='42501'; end if;
 select * into d from public.order_receipt_discrepancies where order_id=_order for update;
 if not found then raise exception 'No delivery case exists'; end if;
 if _expected is distinct from d.revision then raise exception 'This case changed. Refresh before responding'; end if;
 if nullif(trim(_note),'') is null or length(_note)>4000 then raise exception 'Add a clear resolution note (up to 4000 characters)'; end if;
 if _action='propose' then
  if not afyadawa_private.order_case_access(_order,'supplier',true) or auth.uid()=d.reported_by then raise exception 'An independent source manager must propose a resolution' using errcode='42501'; end if;
  if d.state not in ('open','proposed') then raise exception 'This case cannot receive a new proposal'; end if;
  update public.order_receipt_discrepancies set state='proposed',proposal_note=trim(_note),proposed_by=auth.uid(),revision=revision+1 where order_id=_order;
 elsif _action='agree' then
  if not afyadawa_private.order_case_access(_order,'buyer',true) or auth.uid()=d.proposed_by then raise exception 'The authorized receiver must independently agree' using errcode='42501'; end if;
  if d.state<>'proposed' then raise exception 'There is no current proposal to accept'; end if;
  update public.order_receipt_discrepancies set state='agreed',accepted_by=auth.uid(),resolved_by=d.proposed_by,resolved_at=now(),resolution_note=d.proposal_note,revision=revision+1 where order_id=_order;
 elsif _action='escalate' then
  if d.state not in ('open','proposed') then raise exception 'Only an unresolved case can be escalated'; end if;
  update public.order_receipt_discrepancies set state='escalated',revision=revision+1 where order_id=_order;
 elsif _action in ('admin_release','admin_hold') then
  if not public.is_platform_admin() or auth.uid()=d.reported_by or auth.uid()=d.proposed_by then raise exception 'An independent platform administrator must review this escalation' using errcode='42501'; end if;
  if d.state<>'escalated' then raise exception 'This case has not been escalated'; end if;
  if length(trim(_note))<10 then raise exception 'Document the administrator findings'; end if;
  if _action='admin_release' then update public.order_receipt_discrepancies set state='agreed',resolved_by=auth.uid(),resolved_at=now(),resolution_note=trim(_note),revision=revision+1 where order_id=_order;
  else update public.order_receipt_discrepancies set revision=revision+1 where order_id=_order; end if;
 elsif _action='comment' then update public.order_receipt_discrepancies set revision=revision+1 where order_id=_order;
 else raise exception 'Unknown resolution action'; end if;
 insert into public.order_resolution_events(order_id,actor_id,action,note) values(_order,auth.uid(),_action,trim(_note));
end $$;

-- Legacy source-only resolution becomes a proposal, never an inventory-release bypass.
create or replace function public.resolve_order_receipt_discrepancy(_order uuid,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare rev bigint;
begin select revision into rev from public.order_receipt_discrepancies where order_id=_order;
 perform public.order_resolution_action(_order,'propose',_note,rev); end $$;

create function public.order_resolution_details(_order uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if not afyadawa_private.order_case_access(_order) then raise exception 'Order viewing permission required' using errcode='42501'; end if;
 return jsonb_build_object('case',(select to_jsonb(d) from public.order_receipt_discrepancies d where order_id=_order),'events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'action',action,'note',note,'created_at',created_at) order by created_at,id) from public.order_resolution_events where order_id=_order),'[]'::jsonb));
end $$;
create function public.order_resolution_cases(_pharmacy uuid,_branch uuid default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null or not (public.is_platform_admin() or public.user_belongs_to_pharmacy(_pharmacy)) then raise exception 'Business membership required' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'number',o.order_number,'state',d.state,'note',d.note,'branchId',o.branch_id,'side',case when o.supplier_id=_pharmacy then 'supplier' else 'buyer' end) order by d.reported_at desc)
 from public.wholesale_orders o join public.order_receipt_discrepancies d on d.order_id=o.id
 where (o.supplier_id=_pharmacy and afyadawa_private.order_case_access(o.id,'supplier') or o.buyer_pharmacy_id=_pharmacy and (_branch is null or o.branch_id=_branch) and afyadawa_private.order_case_access(o.id,'buyer'))),'[]'::jsonb);
end $$;

-- Keep the tested stock transaction private. All public entry points now require final product review.
do $$ declare def text; begin
 def:=pg_get_functiondef('public.receive_wholesale_order(uuid,text)'::regprocedure);
 execute replace(def,'FUNCTION public.receive_wholesale_order','FUNCTION afyadawa_private.receive_wholesale_manifest');
end $$;
revoke all on function afyadawa_private.receive_wholesale_manifest(uuid,text) from public,anon,authenticated;
create or replace function public.receive_wholesale_order(_order uuid,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if exists(select 1 from public.wholesale_orders where id=_order and status='completed') then return; end if;
 raise exception 'Review and confirm each delivered product before adding stock';
end $$;
create function public.confirm_order_receipt(_order uuid,_review jsonb,_note text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders;
begin
 select * into o from public.wholesale_orders where id=_order for update;
 if not found or not afyadawa_private.order_case_access(_order,'buyer',true) then raise exception 'Receiving-branch permission required' using errcode='42501'; end if;
 if o.status='completed' then return; end if;
 if o.status<>'delivered' then raise exception 'The source must mark delivery complete before final receipt review'; end if;
 if length(coalesce(_note,''))>4000 then raise exception 'Receiving note must be at most 4000 characters'; end if;
 if jsonb_typeof(_review) is distinct from 'array' or jsonb_array_length(_review)<>(select count(*) from public.wholesale_order_items where order_id=_order) then raise exception 'Review every product on this order'; end if;
 if exists(select 1 from jsonb_array_elements(_review) e where e-array['item_id','condition']<>'{}'::jsonb or coalesce(e->>'condition','')<>'good' or not exists(select 1 from public.wholesale_order_items i where i.order_id=_order and i.id::text=e->>'item_id'))
 or (select count(distinct e->>'item_id') from jsonb_array_elements(_review) e)<>jsonb_array_length(_review) then raise exception 'Confirm every original product as acceptable, or report the affected products. Quantities cannot change'; end if;
 perform afyadawa_private.receive_wholesale_manifest(_order,_note);
 insert into public.order_resolution_events(order_id,actor_id,action,note,items) values(_order,auth.uid(),'receipt_confirmed',left(coalesce(_note,'Products reviewed and received'),4000),_review);
end $$;
revoke all on function public.report_order_item_issues(uuid,jsonb,text),public.order_resolution_action(uuid,text,text,bigint),public.order_resolution_details(uuid),public.order_resolution_cases(uuid,uuid),public.confirm_order_receipt(uuid,jsonb,text) from public,anon;
grant execute on function public.report_order_item_issues(uuid,jsonb,text),public.order_resolution_action(uuid,text,text,bigint),public.order_resolution_details(uuid),public.order_resolution_cases(uuid,uuid),public.confirm_order_receipt(uuid,jsonb,text) to authenticated;
create index order_resolution_events_order_time on public.order_resolution_events(order_id,created_at);
create function afyadawa_private.notify_order_resolution()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare o public.wholesale_orders; recipient record;
begin
 if new.action='receipt_confirmed' then return new; end if;
 select * into o from public.wholesale_orders where id=new.order_id;
 for recipient in select id,owner_id from public.pharmacies where id in(o.buyer_pharmacy_id,o.supplier_id) and owner_id is not null loop
  perform public.notify_user(recipient.owner_id,recipient.id,'info','Delivery case - '||o.order_number,'A delivery case has a new response. Review it in the Resolution Center.','/pharmacy?id='||recipient.id||'#resolution-center');
 end loop;
 if new.action='escalate' then
  for recipient in select distinct user_id from public.user_roles where role='super_admin' loop
   perform public.notify_user(recipient.user_id,o.buyer_pharmacy_id,'warning','Escalated delivery case - '||o.order_number,'An independent administrator review is required.','/pharmacy?id='||o.buyer_pharmacy_id||'#resolution-center');
  end loop;
 end if;
 return new;
end $$;
revoke all on function afyadawa_private.notify_order_resolution() from public,anon,authenticated;
create trigger order_resolution_notify after insert on public.order_resolution_events for each row execute function afyadawa_private.notify_order_resolution();
notify pgrst,'reload schema';
