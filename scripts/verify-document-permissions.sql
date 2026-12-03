-- Uses existing accounts/businesses. Every document/audit/test change is rolled back.
BEGIN;
CREATE TEMP TABLE document_checks(check_name text PRIMARY KEY,passed boolean NOT NULL);
DO $$ DECLARE ph uuid:='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab'; sup uuid:='7df2d4e7-df3d-48ad-8a7c-381315edc574';
 b uuid; other_branch uuid; owner_uid uuid; m record; d jsonb; a text;
BEGIN
 SELECT owner_id INTO owner_uid FROM public.pharmacies WHERE id=ph;
 SELECT id INTO b FROM public.branches WHERE pharmacy_id=ph AND is_active ORDER BY id LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',owner_uid,'role','authenticated')::text,true);
 FOREACH a IN ARRAY ARRAY['view','upload','analyze','edit','import','export','delete'] LOOP
 d:=public.authorize_document_action(ph,b,a);
 IF NOT (d->>'allowed')::boolean THEN RAISE EXCEPTION 'Owner % denied: %',a,d->>'reason'; END IF;
 END LOOP;
 INSERT INTO document_checks VALUES('HQ owner: all seven document actions',true);
 FOR m IN SELECT * FROM public.pharmacy_memberships WHERE pharmacy_id=ph AND is_active AND role IN('manager','inventory_manager') LOOP
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',m.user_id,'role','authenticated')::text,true);
 FOREACH a IN ARRAY ARRAY['upload','analyze','import'] LOOP
 d:=public.authorize_document_action(ph,coalesce(m.branch_ids[1],m.branch_id,b),a);
 IF NOT (d->>'allowed')::boolean THEN RAISE EXCEPTION 'Assigned % % denied: %',m.role,a,d->>'reason'; END IF;
 END LOOP;
 END LOOP;
 INSERT INTO document_checks VALUES('Assigned manager and inventory manager processing',true);
 SELECT * INTO m FROM public.pharmacy_memberships WHERE pharmacy_id=ph AND is_active AND role='cashier' AND branch_id IS NOT NULL LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',m.user_id,'role','authenticated')::text,true);
 d:=public.authorize_document_action(ph,m.branch_id,'analyze');
 IF (d->>'allowed')::boolean THEN RAISE EXCEPTION 'Unassigned analysis permission was granted'; END IF;
 IF d->>'reason' NOT LIKE 'Missing permission:%' THEN RAISE EXCEPTION 'Missing permission was not identified'; END IF;
 SELECT id INTO other_branch FROM public.branches WHERE pharmacy_id=ph AND id<>m.branch_id AND is_active LIMIT 1;
 IF (public.authorize_document_action(ph,other_branch,'view')->>'allowed')::boolean THEN RAISE EXCEPTION 'Cross-branch access allowed'; END IF;
 IF (public.authorize_document_action(sup,(SELECT id FROM public.branches WHERE pharmacy_id=sup LIMIT 1),'view')->>'allowed')::boolean THEN RAISE EXCEPTION 'Cross-tenant access allowed'; END IF;
 INSERT INTO document_checks VALUES('Unauthorized, cross-branch and cross-tenant denial',true);
 IF NOT EXISTS(SELECT 1 FROM public.audit_logs WHERE user_id=m.user_id AND action='documents.analyze' AND details->>'authorization_result'='denied' AND details->>'failure_reason' LIKE 'Missing permission:%') THEN RAISE EXCEPTION 'Denied decision was not audited'; END IF;
 INSERT INTO document_checks VALUES('Durable denial audit includes permission and branch',true);
 SELECT * INTO m FROM public.pharmacy_memberships WHERE pharmacy_id=sup AND is_active AND role='cashier' LIMIT 1;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',m.user_id,'role','authenticated')::text,true);
 IF NOT public.has_business_permission(sup,m.branch_id,'sales.pos',true) OR NOT public.has_business_permission(sup,m.branch_id,'sales.create',true) THEN RAISE EXCEPTION 'Assigned supplier cashier POS denied'; END IF;
 IF public.has_business_permission(sup,m.branch_id,'documents.import',true) OR public.has_business_permission(sup,m.branch_id,'reports.finance') THEN RAISE EXCEPTION 'Supplier cashier received unrestricted permissions'; END IF;
 INSERT INTO document_checks VALUES('Supplier cashier POS, restricted finance and import',true);
END $$;

-- Revoking documents.import must also stop older direct importer clients.
DO $$ DECLARE ph uuid:='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab'; m public.pharmacy_memberships; old_permissions text[]; result jsonb;
BEGIN
 SELECT * INTO m FROM public.pharmacy_memberships WHERE pharmacy_id=ph AND role='inventory_manager' AND is_active LIMIT 1;
 SELECT permissions INTO old_permissions FROM public.pharmacy_access_roles WHERE id=m.access_role_id;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT owner_id FROM public.pharmacies WHERE id=ph),'role','authenticated')::text,true);
 UPDATE public.pharmacy_access_roles SET permissions=array_remove(permissions,'documents.import') WHERE id=m.access_role_id;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',m.user_id,'role','authenticated')::text,true);
 BEGIN
  result:=public.import_business_rows(ph,'products','[{}]',repeat('b',64),'authorization-regression');
  IF coalesce(result->>'error','') NOT LIKE '%documents.import%' THEN RAISE EXCEPTION 'Older importer bypassed document permission'; END IF;
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM NOT LIKE '%documents.import%' THEN RAISE; END IF;
 END;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT owner_id FROM public.pharmacies WHERE id=ph),'role','authenticated')::text,true);
 UPDATE public.pharmacy_access_roles SET permissions=old_permissions WHERE id=m.access_role_id;
 INSERT INTO document_checks VALUES('Direct legacy importer respects revoked document import permission',true);
END $$;

-- Real RLS caller context: save a report analysis, then prove direct import fails.
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',(SELECT owner_id FROM public.pharmacies WHERE id='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab'),'role','authenticated')::text,true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ph uuid:='7c7e1cc5-efdb-4b02-93fb-5bacdd2a10ab'; b uuid; t uuid; r jsonb; saved jsonb;
BEGIN
 SELECT id INTO b FROM public.branches WHERE pharmacy_id=ph AND is_active ORDER BY id LIMIT 1;
 INSERT INTO public.covlo_threads(pharmacy_id,branch_id,user_id,title) VALUES(ph,b,auth.uid(),'Document authorization regression') RETURNING id INTO t;
 r:=public.create_covlo_document_review(ph,b,'general','AfyaDawa-ARSHASHU PHARMACY HQ-2026-11-01-2026-11-30 (1).pdf',encode(extensions.digest(gen_random_uuid()::text,'sha256'),'hex'),1,1,t);
 saved:=public.save_covlo_document_chunk((r->>'id')::uuid,0,repeat('a',64),jsonb_build_object('document_type','sales_report','summary','Monthly revenue and order summary; analysis only.','rows','[]'::jsonb,'prescriptions','[]'::jsonb,'ignored',jsonb_build_array(jsonb_build_object('source_ref','p1','reason','Report page, not a stock receipt')),'warnings','[]'::jsonb),(r->>'revision')::int);
 IF saved->'chunks'->0->'analysis'->>'document_type'<>'sales_report' THEN RAISE EXCEPTION 'Report classification was lost'; END IF;
 BEGIN
  PERFORM public.commit_covlo_document_review((r->>'id')::uuid,(saved->>'revision')::int,'[]','[]',0,false,false,true);
  RAISE EXCEPTION 'Report was allowed into inventory';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM public.covlo_document_reviews WHERE id=(r->>'id')::uuid AND status='draft') THEN RAISE EXCEPTION 'Analysis changed document status'; END IF;
END $$;
RESET ROLE;
INSERT INTO document_checks VALUES('Generated report analysis through authenticated RLS; direct import rejected',true);
SELECT jsonb_agg(to_jsonb(c)) AS verification FROM document_checks c;
ROLLBACK;
