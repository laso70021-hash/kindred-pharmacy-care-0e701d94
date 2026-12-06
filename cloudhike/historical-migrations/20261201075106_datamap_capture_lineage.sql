CREATE FUNCTION public.datamap_link_capture(_capture uuid,_parent uuid,_row text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;p covlo_document_reviews;
BEGIN
 PERFORM 1 FROM covlo_document_reviews WHERE id IN(_capture,_parent) ORDER BY id FOR UPDATE;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_capture AND user_id=auth.uid();SELECT * INTO p FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid();
 IF d.id IS NULL OR p.id IS NULL OR d.id=p.id OR NOT datamap_document_allowed(d.id,true) OR NOT datamap_document_allowed(p.id,true) OR d.pharmacy_id<>p.pharmacy_id OR d.branch_id<>p.branch_id OR d.session_id<>p.session_id OR d.status='committed' OR p.status='committed' OR d.capture_mode NOT IN ('packaging','barcode') OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p.working->'rows') r WHERE r->>'id'=_row) THEN RAISE EXCEPTION 'Capture must belong to this authorized staged product and branch' USING ERRCODE='42501'; END IF;
 IF d.parent_capture_id IS NOT NULL AND (d.parent_capture_id<>p.id OR d.target_row_id<>_row) THEN RAISE EXCEPTION 'This capture is already assigned to another staged row'; END IF;
 UPDATE covlo_document_reviews SET parent_capture_id=p.id,target_row_id=_row,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'datamap_capture_linked','covlo_document_reviews',d.id::text,jsonb_build_object('parent_review',p.id,'row',_row,'branch_id',d.branch_id));
 RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.datamap_link_capture(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_link_capture(uuid,uuid,text) TO authenticated;

-- Each committed physical batch may cite only a capture actually linked to that row.
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.datamap_post_guarded(uuid,integer,boolean,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'cost:=coalesce(nullif(b->>''cost_per_unit'','''')::numeric','IF nullif(b->>''capture_id'','''') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM covlo_document_reviews cap WHERE cap.id=(b->>''capture_id'')::uuid AND cap.user_id=auth.uid() AND cap.pharmacy_id=d.pharmacy_id AND cap.branch_id=d.branch_id AND cap.parent_capture_id=d.id AND cap.target_row_id=r->>''id'') THEN RAISE EXCEPTION ''The physical batch capture does not belong to this reviewed row''; END IF; cost:=coalesce(nullif(b->>''cost_per_unit'','''')::numeric');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.datamap_post(uuid,integer,boolean,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'IF d.group_id IS NOT NULL','IF d.parent_capture_id IS NOT NULL THEN RAISE EXCEPTION ''This is supporting evidence for another staged document. Approve its fields on the linked parent row''; END IF; IF d.group_id IS NOT NULL');EXECUTE definition;
END $$;
ALTER TABLE public.covlo_document_reviews ADD CONSTRAINT datamap_parent_capture_fk FOREIGN KEY(parent_capture_id) REFERENCES public.covlo_document_reviews(id);
