-- Forward-only authorization and retry repair for independent procurement APIs.
alter table public.procurement_idempotency add column if not exists payload_hash text;
alter function public.review_procurement_request(uuid,integer,uuid,text,text) set schema afyadawa_private;
alter function afyadawa_private.review_procurement_request(uuid,integer,uuid,text,text) rename to review_procurement_request_v1;
revoke all on function afyadawa_private.review_procurement_request_v1(uuid,integer,uuid,text,text) from public,anon,authenticated;
alter function public.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb) set schema afyadawa_private;
alter function afyadawa_private.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb) rename to save_procurement_draft_v1;
revoke all on function afyadawa_private.save_procurement_draft_v1(uuid,uuid,uuid,integer,uuid,jsonb) from public,anon,authenticated;
alter function public.send_procurement_supplier(uuid,uuid,uuid) set schema afyadawa_private;
alter function afyadawa_private.send_procurement_supplier(uuid,uuid,uuid) rename to send_procurement_supplier_v1;
revoke all on function afyadawa_private.send_procurement_supplier_v1(uuid,uuid,uuid) from public,anon,authenticated;
alter function public.submit_procurement_request(uuid,integer,uuid) set schema afyadawa_private;
alter function afyadawa_private.submit_procurement_request(uuid,integer,uuid) rename to submit_procurement_request_v1;
revoke all on function afyadawa_private.submit_procurement_request_v1(uuid,integer,uuid) from public,anon,authenticated;

create or replace function afyadawa_private.require_procurement_actor(_pharmacy uuid,_branch uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if _pharmacy is null or not exists(select 1 from public.pharmacies where id=_pharmacy) then raise exception 'Business not found'; end if;
 if _branch is null or not exists(select 1 from public.branches where id=_branch and pharmacy_id=_pharmacy and is_active) then raise exception 'Choose an active branch'; end if;
 if not public.is_platform_admin() then
  perform public.require_business_permission(_pharmacy,_branch,'procurement.manage',true);
  if not public.can_access_branch(_pharmacy,_branch) or not public.pharmacy_is_current(_pharmacy) then raise exception 'Active subscription and branch access required' using errcode='42501'; end if;
 end if;
end $$;
revoke all on function afyadawa_private.require_procurement_actor(uuid,uuid) from public,anon,authenticated;

create or replace function afyadawa_private.procurement_cached(_pharmacy uuid,_request uuid,_operation text,_target uuid,_fingerprint text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare k public.procurement_idempotency;
begin
 if _request is null then raise exception 'An idempotency request UUID is required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(_pharmacy::text || ':' || _request::text,0));
 select * into k from public.procurement_idempotency where pharmacy_id=_pharmacy and request_key=_request and operation=_operation;
 if found then
  if k.created_by<>auth.uid() or k.payload_hash is distinct from _fingerprint or (_target is not null and k.target_id<>_target) then raise exception 'Request key belongs to another actor, target or payload' using errcode='42501'; end if;
  return k.result;
 end if;
 return null;
end $$;
revoke all on function afyadawa_private.procurement_cached(uuid,uuid,text,uuid,text) from public,anon,authenticated;

create or replace function public.save_procurement_draft(_pharmacy uuid,_branch uuid,_id uuid default null,_expected_revision integer default null,_request uuid default null,_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare fingerprint text; cached jsonb; result jsonb; item jsonb;
begin
 perform afyadawa_private.require_procurement_actor(_pharmacy,_branch);
 if jsonb_typeof(_payload) is distinct from 'object' or _payload-array['items','expected_delivery','payment_terms','note']<>'{}'::jsonb then raise exception 'Invalid purchase request fields'; end if;
 if jsonb_typeof(_payload->'items') is distinct from 'array' or jsonb_array_length(_payload->'items') not between 1 and 500 then raise exception 'Add between 1 and 500 items'; end if;
 for item in select value from jsonb_array_elements(_payload->'items') loop
  if jsonb_typeof(item) is distinct from 'object' or item-array['product_id','supplier_product_id','supplier_id','quantity']<>'{}'::jsonb then raise exception 'Invalid purchase line fields; prices are server-owned'; end if;
 end loop;
 if length(coalesce(_payload->>'note',''))>2000 or length(coalesce(_payload->>'payment_terms',''))>200 then raise exception 'Purchase note or payment terms too long'; end if;
 if _id is not null and not exists(select 1 from public.procurement_requests where id=_id and pharmacy_id=_pharmacy and branch_id=_branch) then raise exception 'Procurement request not found'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('pharmacy',_pharmacy,'branch',_branch,'id',_id,'revision',_expected_revision,'payload',_payload)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(_pharmacy,_request,'save_draft',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.save_procurement_draft_v1(_pharmacy,_branch,_id,_expected_revision,_request,_payload);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=_pharmacy and request_key=_request and operation='save_draft';
 return result;
end $$;

create or replace function public.submit_procurement_request(_id uuid,_expected_revision integer,_request uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'revision',_expected_revision)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'submit',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.submit_procurement_request_v1(_id,_expected_revision,_request);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=r.pharmacy_id and request_key=_request and operation='submit';
 return result;
end $$;

create or replace function public.review_procurement_request(_id uuid,_expected_revision integer,_request uuid,_decision text,_note text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 if r.created_by=auth.uid() then raise exception 'Requesters cannot review their own requests' using errcode='42501'; end if;
 if not public._can_approve_procurement(r.pharmacy_id,r.branch_id,r.total) then raise exception 'Authorized independent approver required' using errcode='42501'; end if;
 if _decision is null or _decision not in ('approve','reject','changes') then raise exception 'Invalid review decision'; end if;
 if length(coalesce(_note,''))>2000 or (_decision in ('reject','changes') and nullif(trim(_note),'') is null) then raise exception 'A review reason is required (up to 2000 characters)'; end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'revision',_expected_revision,'decision',_decision,'note',_note)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'review',_id,fingerprint);
 if cached is not null then return cached; end if;
 result:=afyadawa_private.review_procurement_request_v1(_id,_expected_revision,_request,_decision,_note);
 update public.procurement_idempotency set payload_hash=fingerprint where pharmacy_id=r.pharmacy_id and request_key=_request and operation='review';
 return result;
end $$;

create or replace function public.send_procurement_supplier(_id uuid,_supplier uuid,_request uuid)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.procurement_requests; fingerprint text; cached jsonb; result uuid; linked public.procurement_request_orders;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.procurement_requests where id=_id;
 if not found then raise exception 'Procurement request not found'; end if;
 perform afyadawa_private.require_procurement_actor(r.pharmacy_id,r.branch_id);
 fingerprint:=encode(sha256(convert_to(jsonb_build_object('id',_id,'supplier',_supplier)::text,'UTF8')),'hex');
 cached:=afyadawa_private.procurement_cached(r.pharmacy_id,_request,'send_supplier',_id,fingerprint);
 if cached is not null then return (cached#>>'{}')::uuid; end if;
 -- Existing v1 implementation also serializes the parent row and supplier link.
 select * into linked from public.procurement_request_orders where pharmacy_id=r.pharmacy_id and idempotency_key=_request;
 if found and (linked.request_id<>_id or linked.supplier_id<>_supplier or linked.created_by<>auth.uid()) then raise exception 'Supplier send key belongs to another request' using errcode='42501'; end if;
 result:=afyadawa_private.send_procurement_supplier_v1(_id,_supplier,_request);
 insert into public.procurement_idempotency(pharmacy_id,request_key,operation,target_id,result,created_by,payload_hash)
 values(r.pharmacy_id,_request,'send_supplier',_id,to_jsonb(result),auth.uid(),fingerprint);
 return result;
end $$;
revoke all on function public.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb) from public,anon;
revoke all on function public.submit_procurement_request(uuid,integer,uuid) from public,anon;
revoke all on function public.review_procurement_request(uuid,integer,uuid,text,text) from public,anon;
revoke all on function public.send_procurement_supplier(uuid,uuid,uuid) from public,anon;
grant execute on function public.save_procurement_draft(uuid,uuid,uuid,integer,uuid,jsonb),public.submit_procurement_request(uuid,integer,uuid),public.review_procurement_request(uuid,integer,uuid,text,text),public.send_procurement_supplier(uuid,uuid,uuid) to authenticated,service_role;
