ALTER TABLE public.covlo_document_reviews ADD COLUMN processed_path text,ADD COLUMN processed_fingerprint text CHECK(processed_fingerprint IS NULL OR processed_fingerprint ~ '^[a-f0-9]{64}$'),ADD COLUMN capture_adjustments jsonb;
CREATE POLICY datamap_processed_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='datamap-originals' AND EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE name=d.original_path||'.processed' AND d.user_id=(SELECT auth.uid()) AND d.session_id IS NOT NULL AND d.processing_status='awaiting_upload' AND d.processed_path IS NULL AND datamap_document_allowed(d.id,true)));
CREATE POLICY datamap_processed_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='datamap-originals' AND EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE name=d.original_path||'.processed' AND d.user_id=(SELECT auth.uid()) AND d.session_id IS NOT NULL));
CREATE FUNCTION public.datamap_register_processed(_review uuid,_expected integer,_fingerprint text,_adjustments jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Capture access denied' USING ERRCODE='42501'; END IF;
 IF d.processed_fingerprint=_fingerprint AND d.capture_adjustments=_adjustments THEN RETURN to_jsonb(d); END IF;
 IF _expected IS NULL OR d.work_revision<>_expected OR d.status='committed' OR d.raw_sources<>'[]' OR d.processed_path IS NOT NULL OR _fingerprint IS NULL OR _fingerprint !~ '^[a-f0-9]{64}$' OR jsonb_typeof(_adjustments) IS DISTINCT FROM 'object' OR octet_length(_adjustments::text)>2000 OR _adjustments-ARRAY['crop','rotation','corners']<>'{}' THEN RAISE EXCEPTION 'This capture changed. Transformations must be saved before extraction'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path) OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path||'.processed') THEN RAISE EXCEPTION 'Save both original and processed photographs first'; END IF;
 PERFORM datamap_save(d.id,_expected,d.working,'Saved an immutable processed image; unedited original retained');
 UPDATE covlo_document_reviews SET processed_path=original_path||'.processed',processed_fingerprint=_fingerprint,capture_adjustments=_adjustments,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 UPDATE datamap_versions SET evidence=jsonb_build_object('original_path',d.original_path,'original_fingerprint',d.fingerprint,'processed_path',d.processed_path,'processed_fingerprint',d.processed_fingerprint,'adjustments',_adjustments) WHERE review_id=d.id AND revision=d.work_revision;
 RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.datamap_register_processed(uuid,integer,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_register_processed(uuid,integer,text,jsonb) TO authenticated;
