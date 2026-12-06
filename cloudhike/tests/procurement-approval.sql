-- All fixtures and operational writes are rolled back. Requires a current buyer,
-- active branch, supplier catalog product and platform admin in the test target.
begin;
do $$
declare
 buyer uuid; branch uuid; owner_id uuid; admin_id uuid; supplier uuid; product uuid;
 r jsonb; r2 jsonb; payload jsonb; save_key uuid:=gen_random_uuid(); submit_key uuid:=gen_random_uuid(); review_key uuid:=gen_random_uuid(); denied boolean; first_revision integer;
begin
 select ph.id,ph.owner_id,b.id into buyer,owner_id,branch from public.pharmacies ph join public.branches b on b.pharmacy_id=ph.id and b.is_active where ph.business_type='pharmacy' and ph.owner_id is not null and public.pharmacy_is_current(ph.id) limit 1;
 select user_id into admin_id from public.user_roles where role='super_admin' and user_id<>owner_id limit 1;
 select ph.id,p.id into supplier,product from public.pharmacies ph join public.products p on p.pharmacy_id=ph.id and p.is_active where ph.business_type='supplier' and ph.id<>buyer and public.pharmacy_is_current(ph.id) limit 1;
 if buyer is null or product is null or admin_id is null then raise exception 'Missing test fixture: current buyer, distinct admin and supplier product required'; end if;
 execute 'set local role authenticated';
 payload:=jsonb_build_object('items',jsonb_build_array(jsonb_build_object('product_id',null,'supplier_id',supplier,'supplier_product_id',product,'quantity',1)),'note','Rollback-only procurement verification');
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 r:=public.save_procurement_draft(buyer,branch,null,null,save_key,payload);
 if r is null or r->>'status'<>'draft' or (r->>'total')::numeric<0 then raise exception 'FAIL draft and verified price'; end if;
 first_revision:=(r->>'revision')::integer;
 r2:=public.save_procurement_draft(buyer,branch,null,null,save_key,payload);
 if r2->>'id'<>r->>'id' or r2->>'revision'<>r->>'revision' then raise exception 'FAIL identical save replay'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,null,null,save_key,jsonb_set(payload,'{note}','"Different payload"')); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL mismatched idempotency payload'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,null,null,null,payload); exception when others then denied:=true; end;
 if not denied then raise exception 'FAIL missing idempotency key'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,null,null,gen_random_uuid(),jsonb_set(payload,'{items,0,unit_cost}','-1')); exception when others then denied:=true; end;
 if not denied then raise exception 'FAIL forged price field'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,(r->>'id')::uuid,999,gen_random_uuid(),payload); exception when others then denied:=true; end;
 if not denied then raise exception 'FAIL stale revision'; end if;
 r:=public.submit_procurement_request((r->>'id')::uuid,(r->>'revision')::integer,submit_key);
 r2:=public.submit_procurement_request((r->>'id')::uuid,first_revision,submit_key);
 if r2->>'id'<>r->>'id' or r2->>'status'<>'pending_approval' then raise exception 'FAIL identical submit replay'; end if;
 denied:=false; begin perform public.review_procurement_request((r->>'id')::uuid,(r->>'revision')::integer,gen_random_uuid(),'approve','Self review'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL self approval'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,(r->>'id')::uuid,(r->>'revision')::integer,gen_random_uuid(),payload); exception when others then denied:=true; end;
 if not denied then raise exception 'FAIL edit submitted request'; end if;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 denied:=false; begin perform public.review_procurement_request((r->>'id')::uuid,(r->>'revision')::integer,gen_random_uuid(),'reject',''); exception when others then denied:=true; end;
 if not denied then raise exception 'FAIL rejection without reason'; end if;
 r2:=public.review_procurement_request((r->>'id')::uuid,(r->>'revision')::integer,review_key,'approve','Rollback-only independent review');
 if r2->>'status'<>'approved' then raise exception 'FAIL independent approval'; end if;
 denied:=false; begin perform public.review_procurement_request((r->>'id')::uuid,(r->>'revision')::integer,review_key,'reject','Changed decision'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL changed decision replay'; end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 denied:=false; begin perform public.procurement_snapshot(buyer,branch); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL unrelated caller snapshot'; end if;
 denied:=false; begin perform public.review_procurement_request((r->>'id')::uuid,1,review_key,'approve','Unauthorized replay'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL unauthorized approval replay'; end if;
 denied:=false; begin perform public.save_procurement_draft(buyer,branch,null,null,save_key,payload); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL unauthorized draft replay'; end if;
 perform set_config('request.jwt.claim.sub','',true);
 denied:=false; begin perform public.procurement_snapshot(buyer,branch); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'FAIL anonymous access'; end if;
end $$;
rollback;
select 'PASS: 16 procurement authorization, validation and retry checks; all changes rolled back' as verification;
