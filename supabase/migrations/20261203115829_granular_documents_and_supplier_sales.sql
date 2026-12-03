-- Shared business capabilities, with caller/tenant/branch authorization unchanged.
DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.business_permission_codes()'::regprocedure) INTO d;
 d:=replace(d,'SELECT ARRAY[','SELECT ARRAY[''documents.upload'',''documents.analyze'',''documents.edit'',''documents.import'',''documents.export'',''documents.delete'',');
 EXECUTE d;
 SELECT pg_get_functiondef('afyadawa_private.permission_base(uuid,uuid,text,boolean)'::regprocedure) INTO d;
 d:=replace(d,$lit$(_permission LIKE 'sales.%' OR _permission LIKE 'prescriptions.%')$lit$,$lit$(_permission LIKE 'prescriptions.%')$lit$);
 EXECUTE d;
 SELECT pg_get_functiondef('public.seed_business_access(uuid)'::regprocedure) INTO d;
 d:=replace(d,$lit$p NOT LIKE 'sales.%' AND p NOT LIKE 'prescriptions.%'$lit$,$lit$p NOT LIKE 'prescriptions.%'$lit$);
 EXECUTE d;
END $$;

CREATE FUNCTION afyadawa_private.expand_document_permissions(p text[]) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT ARRAY(SELECT DISTINCT x FROM unnest(coalesce(p,'{}')||
 CASE WHEN 'documents.manage'=ANY(p) THEN ARRAY['documents.upload','documents.analyze','documents.edit','documents.export','documents.delete'] ELSE '{}'::text[] END ||
 CASE WHEN 'products.import'=ANY(p) THEN ARRAY['documents.view','documents.upload','documents.analyze','documents.edit','documents.import','documents.export'] ELSE '{}'::text[] END) x ORDER BY x)
$$;
REVOKE ALL ON FUNCTION afyadawa_private.expand_document_permissions(text[]) FROM PUBLIC;
UPDATE public.pharmacy_access_roles SET permissions=afyadawa_private.expand_document_permissions(permissions),updated_at=clock_timestamp();
UPDATE public.pharmacy_memberships m SET branch_permissions=coalesce((SELECT jsonb_object_agg(k,to_jsonb(afyadawa_private.expand_document_permissions(ARRAY(SELECT jsonb_array_elements_text(v)))) ) FROM jsonb_each(m.branch_permissions) e(k,v)),'{}'::jsonb),access_revision=access_revision+1;

-- Restore equivalent POS/report capabilities only on the built-in supplier profiles.
UPDATE public.pharmacy_access_roles r SET permissions=ARRAY(SELECT DISTINCT x FROM unnest(r.permissions||
 CASE WHEN r.code IN('manager','organization_admin') THEN ARRAY['sales.pos','sales.create','sales.payments','sales.discount','sales.cancel','sales.history','sales.receipts','reports.analytics']
 WHEN r.code IN('cashier','pharmacist','dispenser') THEN ARRAY['sales.pos','sales.create','sales.payments','sales.history','sales.receipts']
 WHEN r.code IN('accountant','auditor') THEN ARRAY['sales.history','sales.receipts','reports.analytics'] ELSE '{}'::text[] END) x ORDER BY x),updated_at=clock_timestamp()
WHERE r.is_default AND EXISTS(SELECT 1 FROM public.pharmacies p WHERE p.id=r.pharmacy_id AND p.business_type='supplier');
UPDATE public.pharmacy_access_roles SET permissions=ARRAY(SELECT DISTINCT x FROM unnest(permissions||ARRAY['ai.use']) x ORDER BY x),updated_at=clock_timestamp() WHERE is_default AND code='inventory_manager' AND 'documents.analyze'=ANY(permissions);
CREATE FUNCTION afyadawa_private.document_profile_defaults() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog,public AS $$ BEGIN
 NEW.permissions:=afyadawa_private.expand_document_permissions(NEW.permissions);
 IF NEW.is_default AND NEW.code='inventory_manager' THEN NEW.permissions:=NEW.permissions||ARRAY['ai.use']; END IF;
 IF NEW.is_default AND NEW.code IN('manager','organization_admin','accountant','auditor') AND EXISTS(SELECT 1 FROM public.pharmacies WHERE id=NEW.pharmacy_id AND business_type='supplier') THEN NEW.permissions:=NEW.permissions||ARRAY['reports.analytics']; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.document_profile_defaults() FROM PUBLIC;
CREATE TRIGGER document_profile_defaults BEFORE INSERT ON public.pharmacy_access_roles FOR EACH ROW EXECUTE FUNCTION afyadawa_private.document_profile_defaults();

CREATE FUNCTION public.document_action_access(_pharmacy uuid,_branch uuid,_action text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE permission text:='documents.'||_action; reason text;
BEGIN
 IF auth.uid() IS NULL THEN reason:='Sign in before processing documents.';
 ELSIF _action NOT IN('view','upload','analyze','edit','import','export','delete') THEN reason:='Unsupported document action.';
 ELSIF NOT public.can_access_branch(_pharmacy,_branch) OR NOT public.user_belongs_to_pharmacy(_pharmacy) THEN reason:='This account is not assigned to the requested business or branch. Select an assigned branch; ask the owner to review membership.';
 ELSIF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN reason:='Select an active branch within this business.';
 ELSIF _action NOT IN('view','export') AND NOT public.is_platform_admin() AND NOT public.pharmacy_is_current(_pharmacy) THEN reason:='The business subscription is read-only. Ask the owner to renew before processing documents.';
 ELSIF NOT public.has_business_permission(_pharmacy,_branch,permission,_action NOT IN('view','export')) THEN reason:='Missing permission: '||permission||'. Ask the business owner to grant it for the selected branch.';
 ELSIF _action='import' AND NOT public.has_business_permission(_pharmacy,_branch,'products.import',true) THEN reason:='Missing permission: products.import. Analysis is available separately from inventory import.';
 END IF;
 RETURN jsonb_build_object('allowed',reason IS NULL,'permission',permission,'reason',reason,'userId',auth.uid(),'pharmacyId',_pharmacy,'branchId',_branch);
END $$;
REVOKE ALL ON FUNCTION public.document_action_access(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.document_action_access(uuid,uuid,text) TO authenticated,service_role;

-- Return denied decisions rather than raising: the audit survives a caller's rejection.
CREATE FUNCTION public.authorize_document_action(_pharmacy uuid,_branch uuid,_action text,_review uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE decision jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 decision:=public.document_action_access(_pharmacy,_branch,_action);
 IF _review IS NOT NULL AND NOT EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND pharmacy_id=_pharmacy AND branch_id IS NOT DISTINCT FROM _branch) THEN
 decision:=decision||jsonb_build_object('allowed',false,'reason','Document review does not belong to this account, business and branch.'); END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details)
 VALUES(CASE WHEN public.user_belongs_to_pharmacy(_pharmacy) THEN _pharmacy ELSE NULL END,auth.uid(),'documents.'||left(_action,40),'covlo_document_reviews',_review::text,
 jsonb_build_object('branch_id',_branch,'requested_pharmacy_id',_pharmacy,'authorization_result',CASE WHEN (decision->>'allowed')::boolean THEN 'allowed' ELSE 'denied' END,'failure_reason',decision->>'reason','permission',decision->>'permission'));
 RETURN decision;
END $$;
REVOKE ALL ON FUNCTION public.authorize_document_action(uuid,uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.authorize_document_action(uuid,uuid,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.require_covlo_document_permission(_pharmacy uuid,_branch uuid,_kind text) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d jsonb; BEGIN
 d:=public.document_action_access(_pharmacy,_branch,'analyze');
 IF NOT (d->>'allowed')::boolean THEN RAISE EXCEPTION '%',d->>'reason' USING ERRCODE='42501'; END IF;
 IF _kind NOT IN('inventory','prescription','general') THEN RAISE EXCEPTION 'Unsupported document purpose'; END IF;
END $$;

DO $$ DECLARE d text; BEGIN
 SELECT pg_get_functiondef('public.create_covlo_document_review(uuid,uuid,text,text,text,integer,integer,uuid)'::regprocedure) INTO d;
 d:=replace(d,$lit$_kind NOT IN ('inventory','prescription')$lit$,$lit$_kind NOT IN ('inventory','prescription','general')$lit$);
 d:=replace(d,'PERFORM require_covlo_document_permission(_pharmacy,_branch,_kind);', $patch$PERFORM require_business_permission(_pharmacy,_branch,'documents.upload',true);$patch$);
 EXECUTE d;
 SELECT pg_get_functiondef('public.save_covlo_document_chunk(uuid,integer,text,jsonb,integer)'::regprocedure) INTO d;
 d:=replace(d,$lit$_analysis->>'document_type'<>r.kind$lit$,$lit$(_analysis->>'document_type' NOT IN ('inventory','prescription','other','sales_report','stock_valuation','financial_report') OR (_analysis->>'document_type' NOT IN ('inventory','prescription') AND (jsonb_array_length(_analysis->'rows')<>0 OR jsonb_array_length(_analysis->'prescriptions')<>0)) OR (r.kind<>'general' AND _analysis->>'document_type' IN ('inventory','prescription') AND _analysis->>'document_type'<>r.kind))$lit$);
 EXECUTE d;
 SELECT pg_get_functiondef('public.commit_covlo_document_review_legacy(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean)'::regprocedure) INTO d;
 d:=replace(d,'PERFORM require_covlo_document_permission(d.pharmacy_id,d.branch_id,d.kind);', $patch$
 PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'documents.import',true);
 PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'documents.edit',true);
 IF d.kind='general' OR EXISTS(SELECT 1 FROM jsonb_array_elements(d.chunks) x WHERE x->'analysis'->>'document_type' IS DISTINCT FROM d.kind) THEN RAISE EXCEPTION 'This document is for analysis only. Sales and valuation reports cannot be imported as inventory.' USING ERRCODE='42501'; END IF;
 IF d.kind='inventory' THEN PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'products.import',true);
 ELSE PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'prescriptions.create',true); END IF;
 $patch$);
 EXECUTE d;
END $$;

CREATE POLICY documents_review_permission ON public.covlo_document_reviews AS RESTRICTIVE FOR SELECT TO authenticated
USING((public.document_action_access(pharmacy_id,branch_id,'view')->>'allowed')::boolean);
DROP POLICY datamap_original_read ON storage.objects;
CREATE POLICY datamap_original_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='datamap-originals' AND EXISTS(SELECT 1 FROM public.covlo_document_reviews d WHERE d.original_path=name AND d.user_id=auth.uid() AND (public.document_action_access(d.pharmacy_id,d.branch_id,'view')->>'allowed')::boolean));
DROP POLICY datamap_processed_read ON storage.objects;
CREATE POLICY datamap_processed_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='datamap-originals' AND EXISTS(SELECT 1 FROM public.covlo_document_reviews d WHERE d.original_path||'.processed'=name AND d.user_id=auth.uid() AND (public.document_action_access(d.pharmacy_id,d.branch_id,'view')->>'allowed')::boolean));
CREATE POLICY document_storage_permissions ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(bucket_id<>'datamap-originals' OR EXISTS(SELECT 1 FROM public.covlo_document_reviews d WHERE d.user_id=auth.uid() AND name IN(d.original_path,d.original_path||'.processed') AND (public.document_action_access(d.pharmacy_id,d.branch_id,'upload')->>'allowed')::boolean));
NOTIFY pgrst,'reload schema';

CREATE FUNCTION public.delete_document_draft(_review uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $$
DECLARE d public.covlo_document_reviews; a jsonb;
BEGIN
 SELECT * INTO d FROM public.covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL THEN RAISE EXCEPTION 'Document unavailable in your assigned scope' USING ERRCODE='42501'; END IF;
 a:=public.document_action_access(d.pharmacy_id,d.branch_id,'delete');
 IF NOT (a->>'allowed')::boolean THEN RAISE EXCEPTION '%',a->>'reason' USING ERRCODE='42501'; END IF;
 IF d.status='committed' OR d.session_id IS NOT NULL THEN RAISE EXCEPTION 'Imported or staged documents retain their audit history; use the existing archive workflow.'; END IF;
 DELETE FROM public.covlo_document_reviews WHERE id=d.id;
 INSERT INTO public.audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'documents.deleted','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'authorization_result','allowed'));
 RETURN jsonb_build_object('deleted',true);
END $$;
REVOKE ALL ON FUNCTION public.delete_document_draft(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_document_draft(uuid) TO authenticated;

