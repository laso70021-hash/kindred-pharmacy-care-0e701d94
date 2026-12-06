ALTER TABLE public.datamap_versions ADD COLUMN evidence jsonb;
CREATE FUNCTION public.datamap_reextract(_review uuid,_expected integer,_confirmed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;w jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document access denied' USING ERRCODE='42501'; END IF;
 IF _confirmed IS DISTINCT FROM true OR _expected IS NULL OR d.work_revision<>_expected OR d.status='committed' OR d.group_id IS NOT NULL OR d.raw_sources='[]' THEN RAISE EXCEPTION 'Confirm a fresh extraction of the current ungrouped draft'; END IF;
 UPDATE datamap_versions SET evidence=jsonb_build_object('analyses',d.chunks,'source_count',d.source_count,'extraction_restarted_at',now()) WHERE review_id=d.id AND revision=d.work_revision AND evidence IS NULL;
 w:=jsonb_set(d.working,'{rows}','[]');
 w:=jsonb_set(w,'{meta,purpose_confirmed}','false');w:=jsonb_set(w,'{meta,physical_receipt_confirmed}','false');
 PERFORM datamap_save(d.id,_expected,w,'Started a fresh extraction version; previous analysis and corrections retained');
 UPDATE covlo_document_reviews SET chunks='[]',processing_status='captured',last_error=NULL,validation=NULL,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.datamap_reextract(uuid,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_reextract(uuid,integer,boolean) TO authenticated;
