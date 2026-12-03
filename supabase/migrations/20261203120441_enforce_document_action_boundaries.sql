-- Import permission is destination-specific: inventory still requires products.import;
-- prescription drafts retain their separate prescriptions.create authorization.
DO $$ DECLARE d text; marker text:=$remove$ ELSIF _action='import' AND NOT public.has_business_permission(_pharmacy,_branch,'products.import',true) THEN reason:='Missing permission: products.import. Analysis is available separately from inventory import.';$remove$;
BEGIN
 SELECT pg_get_functiondef('public.document_action_access(uuid,uuid,text)'::regprocedure) INTO d;
 IF strpos(d,marker)=0 THEN RAISE EXCEPTION 'Document authorization definition changed; review migration'; END IF;
 EXECUTE replace(d,marker,'');
 SELECT pg_get_functiondef('public.create_business_document(uuid,text,jsonb)'::regprocedure) INTO d;
 EXECUTE replace(d,'''documents.manage''','''documents.edit''');
 SELECT pg_get_functiondef('public.set_document_status(uuid,text,text)'::regprocedure) INTO d;
 EXECUTE replace(d,'''documents.manage''','''documents.edit''');
 SELECT pg_get_functiondef('public.continuity_prepare()'::regprocedure) INTO d;
 EXECUTE replace(d,$find$ph.business_type='pharmacy'$find$,$new$ph.business_type IN('pharmacy','supplier')$new$);
END $$;

-- Upgrade only existing prescription-writing profiles, preserving read-only staff.
UPDATE public.pharmacy_access_roles r SET permissions=ARRAY(SELECT DISTINCT x FROM unnest(r.permissions||ARRAY['documents.view','documents.upload','documents.analyze','documents.edit','documents.import']) x ORDER BY x),updated_at=clock_timestamp()
WHERE 'prescriptions.create'=ANY(r.permissions);

CREATE FUNCTION public.authorize_business_document_action(_id uuid,_action text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public AS $$
DECLARE d public.business_documents; b uuid; decision jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM public.business_documents WHERE id=_id;
 IF d.id IS NULL THEN RETURN jsonb_build_object('allowed',false,'reason','Document unavailable in your assigned business.'); END IF;
 IF d.source_sale_id IS NOT NULL THEN SELECT branch_id INTO b FROM public.sales WHERE id=d.source_sale_id AND pharmacy_id=d.pharmacy_id; END IF;
 IF _action NOT IN('view','edit','export') THEN RAISE EXCEPTION 'Unsupported business document action'; END IF;
 decision:=public.authorize_document_action(d.pharmacy_id,b,_action);
 IF NOT public.has_business_permission(d.pharmacy_id,b,'documents.view') OR NOT public.has_business_permission(d.pharmacy_id,b,'prices.selling') THEN
 RETURN jsonb_build_object('allowed',false,'reason','Document view and selling-price access are required for this business and branch.'); END IF;
 RETURN decision;
END $$;
REVOKE ALL ON FUNCTION public.authorize_business_document_action(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.authorize_business_document_action(uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
