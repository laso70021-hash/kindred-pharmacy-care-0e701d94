-- Extend existing private reviews; aggregate documents never enter transaction/stock tables.
alter table public.covlo_document_reviews add column business_payload jsonb,
  add column business_revision integer not null default 0,
  add column business_status text check(business_status in ('uploaded','analyzing','classified','review','missing_information','duplicate','destination_recommended','permission_restricted','saved','unsupported','failed'));

create table afyadawa_private.datamap_verified_originals(
  review_id uuid primary key references public.covlo_document_reviews(id),
  object_id uuid not null, fingerprint text not null,verified_at timestamptz not null default now()
);
alter table afyadawa_private.datamap_verified_originals enable row level security;
revoke all on afyadawa_private.datamap_verified_originals from public,anon,authenticated;
create function public.datamap_verify_business_original(_review uuid,_actor uuid,_hash text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.covlo_document_reviews; object_uuid uuid;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=_actor and kind='general' and business_payload is not null;
  if not found or _hash is distinct from d.fingerprint then raise exception 'Original document hash does not match this review'; end if;
  select id into object_uuid from storage.objects where bucket_id='datamap-originals' and name=d.original_path;
  if object_uuid is null then raise exception 'Original document evidence is missing'; end if;
  insert into afyadawa_private.datamap_verified_originals(review_id,object_id,fingerprint) values(d.id,object_uuid,_hash)
    on conflict(review_id) do update set object_id=excluded.object_id,fingerprint=excluded.fingerprint,verified_at=now();
end $$;
revoke all on function public.datamap_verify_business_original(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.datamap_verify_business_original(uuid,uuid,text) to service_role;

create table public.datamap_business_versions(
  id uuid primary key default gen_random_uuid(),review_id uuid not null references public.covlo_document_reviews(id),
  revision integer not null,actor_id uuid not null references auth.users(id),stage text not null,reason text not null,
  before_value jsonb,after_value jsonb not null,created_at timestamptz not null default now(),unique(review_id,revision)
);
alter table public.datamap_business_versions enable row level security;
grant select on public.datamap_business_versions to authenticated;
create policy datamap_business_versions_read on public.datamap_business_versions for select to authenticated using(exists(
  select 1 from public.covlo_document_reviews d where d.id=review_id and d.user_id=auth.uid()
  and public.can_access_covlo_scope(d.pharmacy_id,d.branch_id) and (public.document_action_access(d.pharmacy_id,d.branch_id,'view')->>'allowed')::boolean));

create unique index datamap_branch_scope_key on public.branches(id,pharmacy_id);
create table public.datamap_business_reports(
  id uuid primary key default gen_random_uuid(),review_id uuid not null unique references public.covlo_document_reviews(id),
  pharmacy_id uuid not null references public.pharmacies(id),branch_id uuid not null references public.branches(id),
  created_by uuid not null references auth.users(id),fingerprint text not null check(fingerprint~'^[a-f0-9]{64}$'),
  document_type text not null check(document_type in ('sales_report','stock_valuation','financial_report','inventory','purchase_order','invoice','expense','prescription','employee_document','other')),
  destination text not null,file_name text not null,original_path text not null,
  starts_on date,ends_on date,payload jsonb not null,created_at timestamptz not null default now(),
  unique(pharmacy_id,branch_id,fingerprint),foreign key(branch_id,pharmacy_id) references public.branches(id,pharmacy_id),check(ends_on is null or starts_on is null or ends_on>=starts_on)
);
create index datamap_business_reports_period on public.datamap_business_reports(pharmacy_id,branch_id,starts_on,ends_on);
alter table public.datamap_business_reports enable row level security;
grant select on public.datamap_business_reports to authenticated;
create policy datamap_business_reports_read on public.datamap_business_reports for select to authenticated using(
  public.can_access_covlo_scope(pharmacy_id,branch_id) and (public.document_action_access(pharmacy_id,branch_id,'view')->>'allowed')::boolean
  and (created_by=auth.uid() or public.is_platform_admin() or public.is_pharmacy_owner(pharmacy_id))
  and (document_type not in ('sales_report','financial_report','expense') or public.has_business_permission(pharmacy_id,branch_id,'reports.finance',false))
  and (document_type<>'stock_valuation' or public.has_business_permission(pharmacy_id,branch_id,'inventory.valuation',false)));

create function public.datamap_begin_business_review(_review uuid,_mime text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.covlo_document_reviews; a jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and kind='general' and session_id is null for update;
  if not found then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'upload',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.business_payload is null then
    update public.covlo_document_reviews set original_path=d.pharmacy_id::text||'/'||auth.uid()::text||'/'||d.id::text||'/original',mime_type=left(_mime,150),
      business_payload='{"sections":[],"working":null}',business_status='uploaded' where id=d.id returning * into d;
  end if;
  return to_jsonb(d);
end $$;
revoke all on function public.datamap_begin_business_review(uuid,text) from public,anon;
grant execute on function public.datamap_begin_business_review(uuid,text) to authenticated;

create function public.datamap_create_business_review(_pharmacy uuid,_branch uuid,_name text,_fingerprint text,_chunks integer,_sources integer,_mime text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a jsonb; d public.covlo_document_reviews; thread uuid;
begin
  a:=public.authorize_document_action(_pharmacy,_branch,'upload',null);
  if not (a->>'allowed')::boolean or not public.can_access_covlo_scope(_pharmacy,_branch)
    or not exists(select 1 from public.branches where id=_branch and pharmacy_id=_pharmacy and is_active)
    then raise exception '%',coalesce(a->>'reason','Authorized active branch required') using errcode='42501'; end if;
  if _name is null or length(_name) not between 1 and 120 or _fingerprint is null or _fingerprint!~'^[a-f0-9]{64}$'
    or _chunks is null or _chunks not between 1 and 200 or _sources is null or _sources not between 1 and 20000 then raise exception 'Invalid document upload metadata'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||_pharmacy::text||_branch::text||_fingerprint,0));
  select * into d from public.covlo_document_reviews where pharmacy_id=_pharmacy and branch_id=_branch and user_id=auth.uid() and fingerprint=_fingerprint and business_payload is not null order by created_at desc limit 1;
  if found then return to_jsonb(d); end if;
  if (select count(*) from public.covlo_document_reviews where user_id=auth.uid() and created_at>now()-interval '1 hour')>=100 then raise exception 'Document upload rate limit reached. Resume an existing review or try later'; end if;
  insert into public.covlo_threads(pharmacy_id,branch_id,user_id,title) values(_pharmacy,_branch,auth.uid(),left('DataMap: '||_name,60)) returning id into thread;
  insert into public.covlo_document_reviews(pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count)
    values(_pharmacy,_branch,auth.uid(),thread,'general',_name,_fingerprint,_chunks,_sources) returning * into d;
  return public.datamap_begin_business_review(d.id,_mime);
end $$;
revoke all on function public.datamap_create_business_review(uuid,uuid,text,text,integer,integer,text) from public,anon;
grant execute on function public.datamap_create_business_review(uuid,uuid,text,text,integer,integer,text) to authenticated;
create policy datamap_business_original_insert on storage.objects for insert to authenticated with check(bucket_id='datamap-originals' and exists(
  select 1 from public.covlo_document_reviews d where d.original_path=name and d.user_id=auth.uid() and d.kind='general' and d.session_id is null
  and d.business_status='uploaded' and (public.document_action_access(d.pharmacy_id,d.branch_id,'upload')->>'allowed')::boolean));

create function public.datamap_save_business_review(_review uuid,_expected integer,_payload jsonb,_stage text,_reason text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.covlo_document_reviews; a jsonb; old_payload jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and session_id is null and kind='general' for update;
  if not found or d.business_payload is null then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,case when _stage='correction' then 'edit' else 'analyze' end,d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.status='committed' then raise exception 'Saved historical documents are immutable. Upload a separate correction document'; end if;
  if _expected is null or _expected<>d.business_revision then raise exception 'Document changed on another device. Reload before saving' using errcode='40001'; end if;
  if _stage not in ('analysis','correction','failed') or length(trim(_reason)) not between 1 and 500
    or jsonb_typeof(_payload) is distinct from 'object' or octet_length(_payload::text)>12000000 or jsonb_typeof(_payload->'sections') is distinct from 'array'
    or jsonb_array_length(_payload->'sections')>d.expected_chunks then raise exception 'Invalid business document review'; end if;
  if _stage='analysis' and jsonb_array_length(_payload->'sections')<>jsonb_array_length(d.business_payload->'sections')+1 then raise exception 'Save the next analysis section exactly once'; end if;
  if _stage='analysis' and ((_payload->'sections')-(jsonb_array_length(_payload->'sections')-1)) is distinct from d.business_payload->'sections' then raise exception 'Earlier extraction sections are immutable'; end if;
  if _stage='correction' and _payload->'sections' is distinct from d.business_payload->'sections' then raise exception 'Original extraction history cannot be changed'; end if;
  if not exists(select 1 from storage.objects where bucket_id='datamap-originals' and name=d.original_path) then raise exception 'Preserve the original document before saving extraction'; end if;
  if _stage<>'failed' and not exists(select 1 from afyadawa_private.datamap_verified_originals v join storage.objects o on o.id=v.object_id where v.review_id=d.id and v.fingerprint=d.fingerprint and o.name=d.original_path and o.bucket_id='datamap-originals') then raise exception 'The server must verify the original file hash before extraction can be saved'; end if;
  old_payload:=d.business_payload;
  update public.covlo_document_reviews set business_payload=_payload,business_revision=business_revision+1,
    business_status=case when _stage='failed' then 'failed' when jsonb_array_length(_payload->'sections')=expected_chunks then 'review' else 'analyzing' end,
    last_error=case when _stage='failed' then left(_reason,500) else null end,updated_at=now() where id=d.id returning * into d;
  insert into public.datamap_business_versions(review_id,revision,actor_id,stage,reason,before_value,after_value)
    values(d.id,d.business_revision,auth.uid(),_stage,_reason,old_payload,_payload);
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
    values(d.pharmacy_id,auth.uid(),'datamap.business.'||_stage,'covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'revision',d.business_revision,'reason',_reason));
  return to_jsonb(d);
end $$;
revoke all on function public.datamap_save_business_review(uuid,integer,jsonb,text,text) from public,anon;
grant execute on function public.datamap_save_business_review(uuid,integer,jsonb,text,text) to authenticated;

create function public.datamap_business_status(_review uuid,_expected integer,_status text,_message text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.covlo_document_reviews; a jsonb;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and business_payload is not null for update;
  if not found then raise exception 'Document unavailable in this business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'view',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if d.status='committed' or _expected is distinct from d.business_revision then raise exception 'Document changed or was already saved'; end if;
  if _status is null or _status not in ('analyzing','classified','review','missing_information','duplicate','destination_recommended','permission_restricted','unsupported','failed') then raise exception 'Invalid document processing status'; end if;
  update public.covlo_document_reviews set business_status=_status,last_error=case when _status in ('failed','permission_restricted','unsupported') then left(_message,500) else null end,updated_at=now() where id=d.id;
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) values(d.pharmacy_id,auth.uid(),'datamap.business.status','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'status',_status,'message',left(_message,500)));
end $$;
revoke all on function public.datamap_business_status(uuid,integer,text,text) from public,anon;
grant execute on function public.datamap_business_status(uuid,integer,text,text) to authenticated;

create function public.datamap_business_schema(_pharmacy uuid,_branch uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare a jsonb; result jsonb;
begin
  a:=public.document_action_access(_pharmacy,_branch,'analyze');
  if auth.uid() is null or not (a->>'allowed')::boolean then raise exception 'Missing documents.analyze in this branch' using errcode='42501'; end if;
  select jsonb_object_agg(table_name,columns) into result from (
    select table_name,jsonb_agg(jsonb_build_object('name',column_name,'type',data_type,'nullable',is_nullable='YES') order by ordinal_position) columns
    from information_schema.columns where table_schema='public' and table_name in ('products','inventory_batches','purchase_orders','expenses','prescriptions','business_documents','datamap_business_reports','sales','sale_items','wholesale_orders','pharmacy_memberships') group by table_name
  ) s;
  return result;
end $$;
revoke all on function public.datamap_business_schema(uuid,uuid) from public,anon;
grant execute on function public.datamap_business_schema(uuid,uuid) to authenticated;

create function public.datamap_archive_business_report(_review uuid,_expected integer,_confirmed boolean) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.covlo_document_reviews; a jsonb; w jsonb; prior public.datamap_business_reports; report_id uuid; dest text; dt text;
begin
  select * into d from public.covlo_document_reviews where id=_review and user_id=auth.uid() and kind='general' and session_id is null for update;
  if not found then raise exception 'Document unavailable in your business and branch' using errcode='42501'; end if;
  a:=public.authorize_document_action(d.pharmacy_id,d.branch_id,'edit',d.id);
  if not (a->>'allowed')::boolean then raise exception '%',a->>'reason' using errcode='42501'; end if;
  if _confirmed is distinct from true then raise exception 'Review and explicitly confirm the extracted document'; end if;
  w:=d.business_payload->'working';dt:=w->>'document_type';
  if dt in ('sales_report','financial_report','expense') then perform public.require_business_permission(d.pharmacy_id,d.branch_id,'reports.finance',true); end if;
  if dt='stock_valuation' then perform public.require_business_permission(d.pharmacy_id,d.branch_id,'inventory.valuation',false); end if;
  if d.business_revision is distinct from _expected or w is null or jsonb_array_length(d.business_payload->'sections')<>d.expected_chunks then raise exception 'Review the complete latest extraction before saving'; end if;
  if not exists(select 1 from storage.objects where bucket_id='datamap-originals' and name=d.original_path) then raise exception 'Original document evidence is missing'; end if;
  if not exists(select 1 from afyadawa_private.datamap_verified_originals v join storage.objects o on o.id=v.object_id where v.review_id=d.id and v.fingerprint=d.fingerprint and o.name=d.original_path and o.bucket_id='datamap-originals') then raise exception 'Verified original evidence is required before archiving'; end if;
  dest:=case dt when 'sales_report' then 'sales-reports/overview' when 'financial_report' then 'sales-reports/profit-loss' when 'stock_valuation' then 'inventory' when 'inventory' then 'inventory' when 'purchase_order' then 'orders' when 'expense' then 'expenses' when 'prescription' then 'rx-capture' when 'employee_document' then 'staff' else 'documents' end;
  perform pg_advisory_xact_lock(hashtextextended(d.pharmacy_id::text||d.branch_id::text||d.fingerprint,0));
  select * into prior from public.datamap_business_reports where pharmacy_id=d.pharmacy_id and branch_id=d.branch_id and fingerprint=d.fingerprint;
  if found then
    update public.covlo_document_reviews set business_status=case when prior.review_id=d.id then 'saved' else 'duplicate' end where id=d.id;
    return jsonb_build_object('id',prior.id,'duplicate',prior.review_id<>d.id,'destination',prior.destination);
  end if;
  insert into public.datamap_business_reports(review_id,pharmacy_id,branch_id,created_by,fingerprint,document_type,destination,file_name,original_path,starts_on,ends_on,payload)
    values(d.id,d.pharmacy_id,d.branch_id,auth.uid(),d.fingerprint,dt,dest,d.file_name,d.original_path,nullif(w->'reporting_period'->>'starts_on','')::date,nullif(w->'reporting_period'->>'ends_on','')::date,w) returning id into report_id;
  update public.covlo_document_reviews set business_status='saved',status='committed',result=jsonb_build_object('archive_id',report_id,'destination',dest,'transactional_records_created',0),updated_at=now() where id=d.id;
  insert into public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) values(d.pharmacy_id,auth.uid(),'datamap.business.saved','datamap_business_reports',report_id::text,jsonb_build_object('branch_id',d.branch_id,'review_id',d.id,'revision',d.business_revision,'transactional_records_created',0));
  return jsonb_build_object('id',report_id,'duplicate',false,'destination',dest);
end $$;
revoke all on function public.datamap_archive_business_report(uuid,integer,boolean) from public,anon;
grant execute on function public.datamap_archive_business_report(uuid,integer,boolean) to authenticated;

-- Reconciliation uses the existing canonical report source. Recognize every confirmed
-- wholesale fulfilment state, including completed orders, without changing any revenue rows.
do $$ declare original text; updated text;
begin
  original:=pg_get_functiondef('public.reporting_source(uuid,jsonb,text,timestamptz)'::regprocedure);
  updated:=replace(original,'o.status IN (''confirmed'',''shipped'',''delivered'')','o.status IN (''confirmed'',''preparing'',''dispatched'',''in_transit'',''delivered'',''completed'')');
  if updated=original then raise exception 'Canonical supplier reporting contract changed; review the DataMap migration'; end if;
  execute updated;
end $$;
notify pgrst,'reload schema';
