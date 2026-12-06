-- Retain access checks for every sensitive destination a document has held.
CREATE FUNCTION public.datamap_document_allowed(_review uuid,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE d.id=_review AND d.session_id IS NOT NULL AND d.user_id=auth.uid()
 AND datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',_write)
 AND NOT EXISTS(SELECT 1 FROM datamap_versions v WHERE v.review_id=d.id AND NOT datamap_allowed(d.pharmacy_id,d.branch_id,v.snapshot->>'target',_write)));
$$;
REVOKE ALL ON FUNCTION public.datamap_document_allowed(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_document_allowed(uuid,boolean) TO authenticated;
DROP POLICY datamap_review_target ON public.covlo_document_reviews;
CREATE POLICY datamap_review_target ON public.covlo_document_reviews AS RESTRICTIVE FOR SELECT TO authenticated USING(session_id IS NULL OR datamap_document_allowed(id,false));
-- Guard all narrow mutation functions against permissions revoked on an earlier target.
DO $$ DECLARE n text;definition text; BEGIN
 FOREACH n IN ARRAY ARRAY['datamap_save','datamap_store_sources','datamap_store_analysis','datamap_set_status','datamap_post'] LOOP
  SELECT pg_get_functiondef(oid) INTO definition FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname=n;
  IF strpos(definition,'NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>''target'',true)')=0 THEN RAISE EXCEPTION 'Expected DataMap permission guard missing on %',n; END IF;
  definition:=replace(definition,'NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>''target'',true)','NOT datamap_document_allowed(d.id,true)');
  EXECUTE definition;
 END LOOP;
END $$;

-- Legacy review endpoints remain compatible but cannot bypass DataMap approval/versioning.
ALTER FUNCTION public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) RENAME TO commit_covlo_document_review_legacy;
REVOKE ALL ON FUNCTION public.commit_covlo_document_review_legacy(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.commit_covlo_document_review(_review uuid,_expected integer,_rows jsonb,_prescriptions jsonb,_excluded integer,_receive_stock boolean,_create_categories boolean,_confirmed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id=_review AND session_id IS NOT NULL) THEN RAISE EXCEPTION 'Open DataMap to validate and approve this staged document'; END IF;
 RETURN commit_covlo_document_review_legacy(_review,_expected,_rows,_prescriptions,_excluded,_receive_stock,_create_categories,_confirmed);
END $$;
REVOKE ALL ON FUNCTION public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) TO authenticated;

ALTER FUNCTION public.datamap_post(uuid,integer,boolean,boolean) RENAME TO datamap_post_transaction;
REVOKE ALL ON FUNCTION public.datamap_post_transaction(uuid,integer,boolean,boolean) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.datamap_post(_review uuid,_expected integer,_dry_run boolean DEFAULT true,_confirmed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;r jsonb;b jsonb;cost numeric;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'DataMap access denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d.chunks) c WHERE c->'analysis'->>'document_type'='proforma') AND d.working->>'target'<>'purchase_draft' THEN RAISE EXCEPTION 'The original extraction identifies a proforma. It must remain a draft purchase'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(d.working->'rows') LOOP
  IF coalesce((r->>'excluded')::boolean,false) THEN CONTINUE; END IF;
  FOR b IN SELECT * FROM jsonb_array_elements(coalesce(r->'batches','[]')) LOOP
   cost:=coalesce(nullif(b->>'cost_per_unit','')::numeric,nullif(r->'values'->>'cost_price','')::numeric);
   IF cost IS NULL OR cost<0 OR cost>1e12 OR cost::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify every physical batch purchase cost'; END IF;
   IF nullif(b->>'manufacturing_date','') IS NOT NULL AND ((b->>'manufacturing_date')::date>current_date OR (b->>'manufacturing_date')::date>(b->>'expiry_date')::date) THEN RAISE EXCEPTION 'Verify manufacturing date against receipt and expiry dates'; END IF;
  END LOOP;
 END LOOP;
 RETURN datamap_post_transaction(_review,_expected,_dry_run,_confirmed);
END $$;
REVOKE ALL ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) TO authenticated;
