-- Private document proposals. They never authorize stock movements or clinical decisions.
CREATE TABLE public.covlo_document_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),
 branch_id uuid NOT NULL REFERENCES branches(id), user_id uuid NOT NULL REFERENCES profiles(id),
 thread_id uuid NOT NULL REFERENCES covlo_threads(id), kind text NOT NULL CHECK(kind IN ('inventory','prescription')),
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 120), fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 expected_chunks integer NOT NULL CHECK(expected_chunks BETWEEN 1 AND 200), source_count integer NOT NULL CHECK(source_count BETWEEN 1 AND 20000),
 chunks jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(chunks)='array'), revision integer NOT NULL DEFAULT 1,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','committed')), result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE INDEX covlo_document_actor_scope ON public.covlo_document_reviews(user_id,pharmacy_id,branch_id,created_at DESC);
CREATE UNIQUE INDEX covlo_document_committed_source ON public.covlo_document_reviews(pharmacy_id,branch_id,kind,fingerprint) WHERE status='committed';
ALTER TABLE public.covlo_document_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY covlo_documents_own_scope ON public.covlo_document_reviews FOR SELECT TO authenticated
 USING(user_id=auth.uid() AND can_access_covlo_scope(pharmacy_id,branch_id));
REVOKE ALL ON public.covlo_document_reviews FROM anon,authenticated;
GRANT SELECT ON public.covlo_document_reviews TO authenticated;

CREATE FUNCTION public.create_covlo_document_review(_pharmacy uuid,_branch uuid,_kind text,_name text,_fingerprint text,_chunks integer,_sources integer,_thread uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r covlo_document_reviews;
BEGIN
 IF auth.uid() IS NULL OR NOT can_access_covlo_scope(_pharmacy,_branch) THEN RAISE EXCEPTION 'Document scope access denied'; END IF;
 IF _branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active) THEN RAISE EXCEPTION 'Choose an active permitted branch'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,CASE _kind WHEN 'inventory' THEN 'products.import' WHEN 'prescription' THEN 'prescriptions.create' ELSE '' END,true);
 IF _kind NOT IN ('inventory','prescription') OR length(_name) NOT BETWEEN 1 AND 120 OR _fingerprint !~ '^[a-f0-9]{64}$' OR _chunks NOT BETWEEN 1 AND 200 OR _sources NOT BETWEEN 1 AND 20000 THEN RAISE EXCEPTION 'Invalid document metadata'; END IF;
 IF NOT EXISTS(SELECT 1 FROM covlo_threads WHERE id=_thread AND user_id=auth.uid() AND pharmacy_id=_pharmacy AND branch_id=_branch) THEN RAISE EXCEPTION 'Document conversation scope denied'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('covlo-doc:'||auth.uid()::text,0));
 IF (SELECT count(*) FROM covlo_document_reviews WHERE user_id=auth.uid() AND created_at>now()-interval '1 hour')>=20 THEN RAISE EXCEPTION 'Document review limit reached. Try again later'; END IF;
 INSERT INTO covlo_document_reviews(pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count)
 VALUES(_pharmacy,_branch,auth.uid(),_thread,_kind,_name,_fingerprint,_chunks,_sources) RETURNING * INTO r;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'covlo_document_started','covlo_document_reviews',r.id::text,jsonb_build_object('kind',_kind,'branch_id',_branch,'sections',_chunks));
 RETURN to_jsonb(r);
END $$;

CREATE FUNCTION public.save_covlo_document_chunk(_review uuid,_index integer,_hash text,_analysis jsonb,_expected integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE r covlo_document_reviews; existing jsonb; count_rows integer;
BEGIN
 SELECT * INTO r FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF r.id IS NULL OR NOT can_access_covlo_scope(r.pharmacy_id,r.branch_id) THEN RAISE EXCEPTION 'Document review access denied'; END IF;
 PERFORM require_business_permission(r.pharmacy_id,r.branch_id,CASE r.kind WHEN 'inventory' THEN 'products.import' ELSE 'prescriptions.create' END,true);
 IF r.status<>'draft' OR r.expires_at<now() THEN RAISE EXCEPTION 'This document review is closed or expired'; END IF;
 IF _index IS NULL OR _index<0 OR _index>=r.expected_chunks OR _hash IS NULL OR _hash !~ '^[a-f0-9]{64}$' OR jsonb_typeof(_analysis) IS DISTINCT FROM 'object' OR octet_length(_analysis::text)>2000000 THEN RAISE EXCEPTION 'Invalid document section'; END IF;
 IF _analysis-ARRAY['document_type','summary','rows','prescriptions','ignored','warnings']<>'{}' OR _analysis->>'document_type'<>r.kind OR jsonb_typeof(_analysis->'rows') IS DISTINCT FROM 'array' OR jsonb_typeof(_analysis->'prescriptions') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid proposal shape'; END IF;
 SELECT x INTO existing FROM jsonb_array_elements(r.chunks) x WHERE (x->>'index')::integer=_index;
 IF existing IS NOT NULL THEN
  IF existing->>'hash'<>_hash THEN RAISE EXCEPTION 'This document section changed. Start a new review'; END IF;
  RETURN to_jsonb(r);
 END IF;
 IF _expected IS NULL OR r.revision<>_expected THEN RAISE EXCEPTION 'Document changed. Reload before saving this section' USING ERRCODE='40001'; END IF;
 SELECT coalesce(sum(jsonb_array_length(x->'analysis'->'rows')),0)+jsonb_array_length(_analysis->'rows') INTO count_rows FROM jsonb_array_elements(r.chunks) x;
 IF count_rows>5000 THEN RAISE EXCEPTION 'The document exceeds 5000 product rows. Split it; nothing was imported'; END IF;
 UPDATE covlo_document_reviews SET chunks=chunks||jsonb_build_array(jsonb_build_object('index',_index,'hash',_hash,'analysis',_analysis)),revision=revision+1 WHERE id=r.id RETURNING * INTO r;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(r.pharmacy_id,auth.uid(),'covlo_document_section_reviewed','covlo_document_reviews',r.id::text,jsonb_build_object('section',_index,'revision',r.revision));
 RETURN to_jsonb(r);
END $$;

CREATE FUNCTION public.commit_covlo_document_review(_review uuid,_expected integer,_rows jsonb,_prescriptions jsonb,_excluded integer,_receive_stock boolean,_create_categories boolean,_confirmed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews; b branches; p products; r jsonb; item jsonb; entry jsonb; category_name text; fp text;
 new_rows jsonb:='[]'; batch_rows jsonb:='[]'; ids jsonb:='[]'; v_result jsonb; rx_id uuid; imported integer:=0; receipts integer:=0; skipped integer:=0; proposed integer;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT can_access_covlo_scope(d.pharmacy_id,d.branch_id) THEN RAISE EXCEPTION 'Document review access denied'; END IF;
 PERFORM require_business_permission(d.pharmacy_id,d.branch_id,CASE d.kind WHEN 'inventory' THEN 'products.import' ELSE 'prescriptions.create' END,true);
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF _confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Human review and confirmation required'; END IF;
 IF _expected IS NULL OR d.expires_at<now() OR d.revision<>_expected THEN RAISE EXCEPTION 'Document changed or expired. Reload the review' USING ERRCODE='40001'; END IF;
 IF jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Analyze every section before inserting records'; END IF;
 IF jsonb_typeof(_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(_prescriptions) IS DISTINCT FROM 'array' OR _excluded IS NULL OR _excluded<0 OR octet_length(_rows::text)+octet_length(_prescriptions::text)>10000000 THEN RAISE EXCEPTION 'Invalid approved records'; END IF;
 SELECT * INTO b FROM branches WHERE id=d.branch_id AND pharmacy_id=d.pharmacy_id AND is_active FOR SHARE;
 IF b.id IS NULL OR NOT can_access_branch(d.pharmacy_id,b.id) THEN RAISE EXCEPTION 'Branch access denied'; END IF;
 SELECT sum(jsonb_array_length(x->'analysis'->(CASE d.kind WHEN 'inventory' THEN 'rows' ELSE 'prescriptions' END))) INTO proposed FROM jsonb_array_elements(d.chunks) x;
 IF (CASE d.kind WHEN 'inventory' THEN jsonb_array_length(_rows) ELSE jsonb_array_length(_prescriptions) END)+_excluded<>proposed THEN RAISE EXCEPTION 'Every proposed row must be approved or explicitly excluded'; END IF;
 fp:='covlo:'||d.branch_id::text||':'||d.fingerprint;
 PERFORM pg_advisory_xact_lock(hashtextextended(d.pharmacy_id::text||fp,0));
 IF d.kind='inventory' THEN
  IF jsonb_array_length(_prescriptions)<>0 OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Approve between 1 and 5000 product rows'; END IF;
  PERFORM require_business_permission(d.pharmacy_id,NULL,'products.create',true);
  IF EXISTS(SELECT 1 FROM import_history WHERE pharmacy_id=d.pharmacy_id AND fingerprint IN (fp,fp||':batches')) THEN RAISE EXCEPTION 'This source file was already imported for this branch. Review import history'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_rows) LOOP
   IF r-ARRAY['existing_product_id','source_name','name','sku','generic_name','brand_name','dosage_form','strength','unit_of_measurement','packaging','category_name','quantity','cost_price','selling_price','batch_number','expiry_date','source_refs','suggested_fields','issues']<>'{}' THEN RAISE EXCEPTION 'Unapproved product fields'; END IF;
   IF nullif(btrim(r->>'name'),'') IS NULL OR length(r->>'name')>300 OR nullif(btrim(r->>'sku'),'') IS NULL OR length(r->>'sku')>80 OR nullif(btrim(r->>'unit_of_measurement'),'') IS NULL THEN RAISE EXCEPTION 'Review product name, SKU and selling unit'; END IF;
   IF nullif(r->>'selling_price','') IS NULL OR (r->>'selling_price')::numeric<0 OR (r->>'selling_price')::numeric>1e12 OR (r->>'selling_price')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review the selling price for every product'; END IF;
   IF nullif(r->>'cost_price','') IS NULL OR (r->>'cost_price')::numeric<0 OR (r->>'cost_price')::numeric>1e12 OR (r->>'cost_price')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Review the purchase cost for every product'; END IF;
   IF _receive_stock AND (coalesce(r->>'quantity','') !~ '^[0-9]+$' OR (r->>'quantity')::numeric>1000000) THEN RAISE EXCEPTION 'Review whole-number received quantities'; END IF;
   p:=NULL;
   IF nullif(r->>'existing_product_id','') IS NOT NULL THEN
    SELECT * INTO p FROM products WHERE id=(r->>'existing_product_id')::uuid AND pharmacy_id=d.pharmacy_id;
    IF p.id IS NULL THEN RAISE EXCEPTION 'Existing product must belong to this business'; END IF;
   ELSIF EXISTS(SELECT 1 FROM products WHERE pharmacy_id=d.pharmacy_id AND (lower(sku)=lower(r->>'sku') OR lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(r->>'name','[^[:alnum:]]','','g')))) THEN
    RAISE EXCEPTION 'A product already matches this SKU or name. Select the existing product or exclude the row';
   END IF;
   IF p.id IS NOT NULL THEN
    IF _receive_stock AND (r->>'quantity')::integer>0 THEN
     PERFORM require_business_permission(d.pharmacy_id,b.id,'inventory.receive',true);
     batch_rows:=batch_rows||jsonb_build_array(jsonb_build_object('product_sku',p.sku,'branch_code',b.code,'quantity',r->>'quantity','cost_per_unit',r->>'cost_price','batch_number',r->>'batch_number','expiry_date',r->>'expiry_date'));
    ELSE skipped:=skipped+1; END IF;
   ELSE
    category_name:=nullif(btrim(r->>'category_name'),'');
    IF category_name IS NOT NULL AND NOT EXISTS(SELECT 1 FROM categories WHERE pharmacy_id=d.pharmacy_id AND lower(name)=lower(category_name)) THEN
     IF _create_categories IS DISTINCT FROM true THEN RAISE EXCEPTION 'Review suggested categories or authorize creating them'; END IF;
     PERFORM save_business_entry(d.pharmacy_id,'categories',jsonb_build_object('name',category_name,'slug','covlo-'||substr(md5(category_name),1,12)),NULL);
    END IF;
    entry:=(r-ARRAY['existing_product_id','source_name','source_refs','suggested_fields','issues'])||jsonb_build_object('quantity',CASE WHEN _receive_stock THEN r->>'quantity' ELSE '0' END,'branch_code',b.code,'is_active',true);
    IF _receive_stock AND (r->>'quantity')::integer>0 THEN PERFORM require_business_permission(d.pharmacy_id,b.id,'inventory.receive',true); END IF;
    new_rows:=new_rows||jsonb_build_array(entry);
   END IF;
  END LOOP;
  IF jsonb_array_length(new_rows)>0 THEN
   v_result:=import_business_rows(d.pharmacy_id,'products',new_rows,fp,d.file_name);
   IF v_result->>'status' IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION '%',v_result->>'error'; END IF;
   imported:=jsonb_array_length(new_rows);
  END IF;
  IF jsonb_array_length(batch_rows)>0 THEN
   v_result:=import_business_rows(d.pharmacy_id,'batches',batch_rows,fp||':batches',d.file_name);
   IF v_result->>'status' IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION '%',v_result->>'error'; END IF;
   receipts:=jsonb_array_length(batch_rows);
  END IF;
  v_result:=jsonb_build_object('products_created',imported,'existing_batch_receipts',receipts,'existing_products_unchanged',skipped,'excluded',_excluded);
 ELSE
  IF jsonb_array_length(_rows)<>0 OR jsonb_array_length(_prescriptions) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Approve between 1 and 100 prescriptions'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(_prescriptions) LOOP
   IF r-ARRAY['patient_name','patient_phone','prescriber','notes','source_refs','medicines','issues']<>'{}' OR nullif(btrim(r->>'patient_name'),'') IS NULL OR length(r->>'patient_name')>200 OR jsonb_typeof(r->'medicines') IS DISTINCT FROM 'array' OR jsonb_array_length(r->'medicines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Review patient identification and medicine rows'; END IF;
   entry:='[]';
   FOR item IN SELECT * FROM jsonb_array_elements(r->'medicines') LOOP
    IF item-ARRAY['written_name','product_id','quantity','instructions','uncertain']<>'{}' OR coalesce((item->>'uncertain')::boolean,true) OR coalesce(item->>'quantity','') !~ '^[0-9]+$' OR (item->>'quantity')::numeric NOT BETWEEN 1 AND 100000 OR length(coalesce(item->>'instructions',''))>1000 THEN RAISE EXCEPTION 'Resolve uncertain medicine details and quantities before saving'; END IF;
    SELECT * INTO p FROM products WHERE id=(item->>'product_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active;
    IF p.id IS NULL THEN RAISE EXCEPTION 'Select an active product from this business for every medicine'; END IF;
    entry:=entry||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',(item->>'quantity')::integer,'instructions',item->>'instructions'));
   END LOOP;
   INSERT INTO prescriptions(pharmacy_id,branch_id,created_by,patient_name,patient_phone,prescriber,notes,items,status)
   VALUES(d.pharmacy_id,b.id,auth.uid(),r->>'patient_name',left(r->>'patient_phone',50),left(r->>'prescriber',200),left(coalesce(r->>'notes',''),4000)||E'\nCovlo source review: '||d.id::text,entry,'pending') RETURNING id INTO rx_id;
   ids:=ids||jsonb_build_array(rx_id);
  END LOOP;
  v_result:=jsonb_build_object('prescriptions_created',jsonb_array_length(ids),'ids',ids,'status','pending','excluded',_excluded);
 END IF;
 UPDATE covlo_document_reviews SET status='committed',result=v_result,revision=revision+1 WHERE id=d.id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'covlo_document_committed','covlo_document_reviews',d.id::text,jsonb_build_object('kind',d.kind,'branch_id',b.id,'counts',v_result- 'ids','human_confirmed',true));
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.create_covlo_document_review(uuid,uuid,text,text,text,integer,integer,uuid),public.save_covlo_document_chunk(uuid,integer,text,jsonb,integer),public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_covlo_document_review(uuid,uuid,text,text,text,integer,integer,uuid),public.save_covlo_document_chunk(uuid,integer,text,jsonb,integer),public.commit_covlo_document_review(uuid,integer,jsonb,jsonb,integer,boolean,boolean,boolean) TO authenticated;

ALTER TABLE public.covlo_usage_audits ADD COLUMN metering_basis text NOT NULL DEFAULT 'provider_tokens' CHECK(metering_basis IN ('provider_tokens','reserved_audio_estimate'));

-- Speech providers bill seconds/characters and may not report tokens. Label the conservative
-- allowance debit explicitly; never present it as a provider-reported token count.
CREATE FUNCTION public.finalize_covlo_audio_request(_audit uuid,_model text,_operation text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF _operation NOT IN ('speech_to_text','text_to_speech') OR _model NOT IN ('openai/whisper-large-v3','elevenlabs/eleven-v3') THEN RAISE EXCEPTION 'Unsupported audio operation'; END IF;
 UPDATE covlo_usage_audits SET status='completed',model=_model,metering_basis='reserved_audio_estimate',total_tokens=reserved_tokens,reserved_tokens=0,prompt_tokens=0,completion_tokens=0,tool_names=ARRAY[_operation],finalized_at=now() WHERE id=_audit AND status='admitted';
 IF NOT FOUND THEN RAISE EXCEPTION 'Audio usage reservation is unavailable'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.finalize_covlo_audio_request(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_covlo_audio_request(uuid,text,text) TO service_role;

-- Calendar removal is audited and recoverable; attendance, sales and roster history are retained.
ALTER TABLE public.shift_schedules ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid REFERENCES profiles(id);
ALTER TABLE public.shift_schedule_occurrences ADD COLUMN deleted_at timestamptz, ADD COLUMN deleted_by uuid REFERENCES profiles(id);
CREATE FUNCTION public.delete_shift_schedule_entry(_schedule uuid,_occurrence uuid,_expected_revision integer,_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s shift_schedules; o shift_schedule_occurrences;
BEGIN
 SELECT * INTO s FROM shift_schedules WHERE id=_schedule FOR UPDATE;
 IF s.id IS NULL OR auth.uid() IS NULL THEN RAISE EXCEPTION 'Schedule not found'; END IF;
 PERFORM require_business_permission(s.pharmacy_id,s.branch_id,'shifts.manage',true);
 IF length(btrim(coalesce(_reason,''))) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'A deletion reason is required'; END IF;
 IF _occurrence IS NULL THEN
  IF s.deleted_at IS NOT NULL THEN RETURN jsonb_build_object('deleted',true); END IF;
  IF s.revision<>_expected_revision OR _expected_revision IS NULL THEN RAISE EXCEPTION 'Schedule changed. Reload before deleting' USING ERRCODE='40001'; END IF;
  PERFORM cancel_shift_schedule_internal(s.id,s.revision,_reason);
  UPDATE shift_schedules SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE id=s.id;
  UPDATE shift_schedule_occurrences SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE schedule_id=s.id;
 ELSE
  SELECT * INTO o FROM shift_schedule_occurrences WHERE id=_occurrence AND schedule_id=s.id FOR UPDATE;
  IF o.id IS NULL THEN RAISE EXCEPTION 'Scheduled date not found'; END IF;
  IF o.deleted_at IS NOT NULL THEN RETURN jsonb_build_object('deleted',true); END IF;
  IF o.revision<>_expected_revision OR _expected_revision IS NULL THEN RAISE EXCEPTION 'Scheduled date changed. Reload before deleting' USING ERRCODE='40001'; END IF;
  IF o.status<>'cancelled' THEN PERFORM cancel_shift_occurrence_internal(o.id,o.revision,_reason); END IF;
  UPDATE shift_schedule_occurrences SET deleted_at=now(),deleted_by=auth.uid(),revision=revision+1 WHERE id=o.id;
 END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(s.pharmacy_id,auth.uid(),'shift_schedule_deleted','shift_schedules',s.id::text,jsonb_build_object('occurrence_id',_occurrence,'reason',_reason,'attendance_unchanged',true));
 RETURN jsonb_build_object('deleted',true,'attendance_unchanged',true);
END $$;
REVOKE ALL ON FUNCTION public.delete_shift_schedule_entry(uuid,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_shift_schedule_entry(uuid,uuid,integer,text) TO authenticated;

CREATE FUNCTION public.keep_deleted_roster_closed() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF OLD.deleted_at IS NOT NULL AND (NEW.deleted_at IS DISTINCT FROM OLD.deleted_at OR NEW.status IS DISTINCT FROM OLD.status OR NEW.revision IS DISTINCT FROM OLD.revision) THEN RAISE EXCEPTION 'Deleted roster entries cannot be reopened'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER keep_deleted_schedule_closed BEFORE UPDATE ON public.shift_schedules FOR EACH ROW EXECUTE FUNCTION public.keep_deleted_roster_closed();
CREATE TRIGGER keep_deleted_occurrence_closed BEFORE UPDATE ON public.shift_schedule_occurrences FOR EACH ROW EXECUTE FUNCTION public.keep_deleted_roster_closed();

-- Preserve the existing invoker/RLS roster contract, adding only soft-deletion filters.
DO $$ DECLARE definition text; BEGIN
 definition:=pg_get_functiondef('public.list_shift_schedule(uuid,date,date,uuid,uuid)'::regprocedure);
 IF position('WHERE o.pharmacy_id = _pharmacy' IN definition)=0 THEN RAISE EXCEPTION 'Roster query changed; review the deletion filter migration'; END IF;
 EXECUTE replace(definition,'WHERE o.pharmacy_id = _pharmacy','WHERE s.deleted_at IS NULL AND o.deleted_at IS NULL AND o.pharmacy_id = _pharmacy');
END $$;
NOTIFY pgrst,'reload schema';
