-- DataMap reuses Covlo's private document reviews and the established business import RPCs.
CREATE FUNCTION public.datamap_allowed(_pharmacy uuid,_branch uuid,_target text,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT auth.uid() IS NOT NULL AND can_access_covlo_scope(_pharmacy,_branch)
 AND EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active)
 AND CASE _target
 WHEN 'inventory' THEN has_business_permission(_pharmacy,_branch,'products.import',_write) AND has_business_permission(_pharmacy,NULL,'prices.buying',false) AND has_business_permission(_pharmacy,NULL,'prices.selling',false)
 WHEN 'purchase_draft' THEN has_business_permission(_pharmacy,NULL,'procurement.manage',_write) AND has_business_permission(_pharmacy,NULL,'prices.buying',false)
 WHEN 'expense' THEN has_business_permission(_pharmacy,NULL,'expenses.manage',_write) AND has_business_permission(_pharmacy,NULL,'reports.finance',false)
 WHEN 'prescription' THEN has_business_permission(_pharmacy,_branch,'prescriptions.create',_write) OR (EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND business_type='supplier') AND (is_platform_admin() OR is_pharmacy_owner(_pharmacy)) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write))
 WHEN 'employee_document' THEN has_business_permission(_pharmacy,NULL,'staff.view',false) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 WHEN 'receipt' THEN has_business_permission(_pharmacy,NULL,'reports.finance',false) AND has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 WHEN 'general' THEN has_business_permission(_pharmacy,_branch,'documents.manage',_write)
 ELSE false END;
$$;
REVOKE ALL ON FUNCTION public.datamap_allowed(uuid,uuid,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_allowed(uuid,uuid,text,boolean) TO authenticated;

CREATE TABLE public.datamap_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),
 branch_id uuid NOT NULL REFERENCES branches(id),user_id uuid NOT NULL REFERENCES profiles(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),revision integer NOT NULL DEFAULT 1,
 settings jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.datamap_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY datamap_sessions_own ON public.datamap_sessions FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()) AND can_access_covlo_scope(pharmacy_id,branch_id));
GRANT SELECT ON public.datamap_sessions TO authenticated;
CREATE INDEX datamap_sessions_scope ON public.datamap_sessions(user_id,pharmacy_id,branch_id,created_at DESC);

ALTER TABLE public.covlo_document_reviews DROP CONSTRAINT covlo_document_reviews_kind_check;
ALTER TABLE public.covlo_document_reviews ADD CONSTRAINT covlo_document_reviews_kind_check CHECK(kind IN ('inventory','prescription','general'));
ALTER TABLE public.covlo_document_reviews ADD COLUMN session_id uuid REFERENCES datamap_sessions(id),
 ADD COLUMN working jsonb,ADD COLUMN work_revision integer NOT NULL DEFAULT 1,
 ADD COLUMN raw_sources jsonb NOT NULL DEFAULT '[]',ADD COLUMN classification jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN original_path text,ADD COLUMN mime_type text,ADD COLUMN capture_mode text NOT NULL DEFAULT 'upload' CHECK(capture_mode IN ('upload','document','packaging','barcode')),
 ADD COLUMN capture_id uuid NOT NULL DEFAULT gen_random_uuid(),ADD COLUMN parent_capture_id uuid,
 ADD COLUMN target_row_id text,ADD COLUMN processing_status text NOT NULL DEFAULT 'awaiting_upload' CHECK(processing_status IN ('awaiting_upload','captured','extracting','review','failed','validated','imported','archived')),
 ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),ADD COLUMN last_error text,
 ADD COLUMN validation jsonb,ADD COLUMN verification jsonb,ADD COLUMN imported_at timestamptz,
 ADD COLUMN page_order integer NOT NULL DEFAULT 0,ADD COLUMN group_id uuid;
ALTER TABLE public.covlo_document_reviews DROP CONSTRAINT covlo_document_reviews_expected_chunks_check,DROP CONSTRAINT covlo_document_reviews_source_count_check;
ALTER TABLE public.covlo_document_reviews ADD CHECK((session_id IS NULL AND expected_chunks BETWEEN 1 AND 200 AND source_count BETWEEN 1 AND 20000) OR (session_id IS NOT NULL AND expected_chunks BETWEEN 0 AND 200 AND source_count BETWEEN 0 AND 20000));
CREATE INDEX datamap_review_session ON public.covlo_document_reviews(session_id,created_at);
CREATE POLICY datamap_review_target ON public.covlo_document_reviews AS RESTRICTIVE FOR SELECT TO authenticated
 USING(session_id IS NULL OR datamap_allowed(pharmacy_id,branch_id,working->>'target',false));

CREATE TABLE public.datamap_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),review_id uuid NOT NULL REFERENCES covlo_document_reviews(id),
 revision integer NOT NULL,stage text NOT NULL,reason text NOT NULL,actor_id uuid NOT NULL REFERENCES profiles(id),
 snapshot jsonb NOT NULL,changes jsonb NOT NULL DEFAULT '[]',created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(review_id,revision)
);
ALTER TABLE public.datamap_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY datamap_versions_own ON public.datamap_versions FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM covlo_document_reviews d WHERE d.id=review_id AND d.user_id=(SELECT auth.uid())));
GRANT SELECT ON public.datamap_versions TO authenticated;
CREATE TABLE public.datamap_mapping_profiles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),user_id uuid NOT NULL REFERENCES profiles(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),target text NOT NULL,mapping jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.datamap_mapping_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY datamap_profiles_own ON public.datamap_mapping_profiles FOR SELECT TO authenticated USING(user_id=(SELECT auth.uid()) AND user_belongs_to_pharmacy(pharmacy_id));
CREATE POLICY datamap_profiles_insert ON public.datamap_mapping_profiles FOR INSERT TO authenticated WITH CHECK(user_id=(SELECT auth.uid()) AND has_business_permission(pharmacy_id,NULL,'products.import',true));
GRANT SELECT,INSERT ON public.datamap_mapping_profiles TO authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit) VALUES('datamap-originals','datamap-originals',false,12582912);
CREATE POLICY datamap_original_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='datamap-originals' AND EXISTS(
 SELECT 1 FROM covlo_document_reviews d WHERE d.original_path=name AND d.session_id IS NOT NULL AND d.user_id=(SELECT auth.uid()) AND d.processing_status='awaiting_upload' AND datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true)));
CREATE POLICY datamap_original_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='datamap-originals' AND EXISTS(
 SELECT 1 FROM covlo_document_reviews d WHERE d.original_path=name AND d.session_id IS NOT NULL AND d.user_id=(SELECT auth.uid())));
-- Originals have no UPDATE/DELETE policy: retries cannot overwrite evidence.

CREATE FUNCTION public.datamap_create_session(_pharmacy uuid,_branch uuid,_name text,_target text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s datamap_sessions;
BEGIN
 IF NOT datamap_allowed(_pharmacy,_branch,_target,true) THEN RAISE EXCEPTION 'DataMap permission denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-session:'||auth.uid()::text,0));
 IF (SELECT count(*) FROM datamap_sessions WHERE user_id=auth.uid() AND created_at>now()-interval '1 hour')>=40 THEN RAISE EXCEPTION 'Session limit reached'; END IF;
 INSERT INTO datamap_sessions(pharmacy_id,branch_id,user_id,name) VALUES(_pharmacy,_branch,auth.uid(),_name) RETURNING * INTO s;
 RETURN to_jsonb(s);
END $$;

CREATE FUNCTION public.datamap_create_capture(_session uuid,_name text,_fingerprint text,_mime text,_mode text,_working jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s datamap_sessions;d covlo_document_reviews;t uuid;rid uuid:=gen_random_uuid();
BEGIN
 SELECT * INTO s FROM datamap_sessions WHERE id=_session AND user_id=auth.uid();
 IF s.id IS NULL OR NOT datamap_allowed(s.pharmacy_id,s.branch_id,_working->>'target',true) THEN RAISE EXCEPTION 'Capture scope denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(_working->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(_working->'rows')<>0 THEN RAISE EXCEPTION 'Capture must start with an empty workspace'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-capture:'||s.id::text,0));
 IF (SELECT count(*) FROM covlo_document_reviews WHERE session_id=s.id)>=200 THEN RAISE EXCEPTION 'Split sessions at 200 captures'; END IF;
 SELECT * INTO d FROM covlo_document_reviews WHERE session_id=s.id AND fingerprint=_fingerprint LIMIT 1;
 IF d.id IS NOT NULL THEN RETURN to_jsonb(d); END IF;
 INSERT INTO covlo_threads(pharmacy_id,branch_id,user_id,title) VALUES(s.pharmacy_id,s.branch_id,auth.uid(),left('DataMap: '||_name,60)) RETURNING id INTO t;
 INSERT INTO covlo_document_reviews(id,pharmacy_id,branch_id,user_id,thread_id,kind,file_name,fingerprint,expected_chunks,source_count,session_id,working,mime_type,capture_mode,original_path,expires_at,page_order)
 VALUES(rid,s.pharmacy_id,s.branch_id,auth.uid(),t,CASE _working->>'target' WHEN 'prescription' THEN 'prescription' WHEN 'inventory' THEN 'inventory' WHEN 'purchase_draft' THEN 'inventory' ELSE 'general' END,left(_name,120),_fingerprint,0,0,s.id,_working,left(_mime,150),_mode,s.pharmacy_id::text||'/'||auth.uid()::text||'/'||s.id::text||'/'||rid::text||'/original',now()+interval '365 days',(SELECT count(*) FROM covlo_document_reviews WHERE session_id=s.id)) RETURNING * INTO d;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot) VALUES(d.id,1,'capture','Capture registered',auth.uid(),_working);
 RETURN to_jsonb(d);
END $$;

CREATE FUNCTION public.datamap_save(_review uuid,_expected integer,_working jsonb,_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;changes jsonb:='[]';r jsonb;oldrow jsonb;k text;v jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true) OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,_working->>'target',true) THEN RAISE EXCEPTION 'DataMap scope denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RAISE EXCEPTION 'Imported snapshots are immutable. Create a separate correction document'; END IF;
 IF d.work_revision<>_expected THEN RAISE EXCEPTION 'Another device changed this document. Reload before saving' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(_working->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(_working->'rows')>5000 OR octet_length(_working::text)>10000000 OR length(_reason)>300 THEN RAISE EXCEPTION 'Invalid staged workspace'; END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(_working->'rows') LOOP
  SELECT x INTO oldrow FROM jsonb_array_elements(coalesce(d.working->'rows','[]')) x WHERE x->>'id'=r->>'id';
  FOR k,v IN SELECT * FROM jsonb_each(r->'values') LOOP
   IF oldrow->'values'->k IS DISTINCT FROM v THEN changes:=changes||jsonb_build_array(jsonb_build_object('row',r->>'id','field',k,'before',oldrow->'values'->k,'after',v,'source','manual')); END IF;
  END LOOP;
 END LOOP;
 UPDATE covlo_document_reviews SET working=_working,work_revision=work_revision+1,validation=NULL,processing_status=CASE WHEN processing_status IN ('awaiting_upload','captured','extracting','failed') THEN processing_status ELSE 'review' END,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot,changes) VALUES(d.id,d.work_revision,'working',_reason,auth.uid(),_working,changes);
 RETURN to_jsonb(d);
END $$;

-- Extraction is append-only and bounded; the server verifies the original before calling.
CREATE FUNCTION public.datamap_store_sources(_review uuid,_expected integer,_sources jsonb,_count integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF d.work_revision<>_expected OR d.status<>'draft' THEN RAISE EXCEPTION 'Document changed. Reload'; END IF;
 IF d.raw_sources<>'[]' THEN RETURN to_jsonb(d); END IF;
 IF jsonb_typeof(_sources) IS DISTINCT FROM 'array' OR jsonb_array_length(_sources) NOT BETWEEN 1 AND 200 OR _count NOT BETWEEN 1 AND 20000 OR octet_length(_sources::text)>30000000 THEN RAISE EXCEPTION 'Invalid sources'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='datamap-originals' AND name=d.original_path) THEN RAISE EXCEPTION 'Save the original file first'; END IF;
 UPDATE covlo_document_reviews SET raw_sources=_sources,source_count=_count,expected_chunks=jsonb_array_length(_sources),processing_status='captured',updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;

CREATE FUNCTION public.datamap_store_analysis(_review uuid,_expected integer,_index integer,_analysis jsonb,_working jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF d.work_revision<>_expected OR d.status<>'draft' OR _index<>jsonb_array_length(d.chunks) OR _index>=jsonb_array_length(d.raw_sources) THEN RAISE EXCEPTION 'Document changed or section already processed. Reload'; END IF;
 IF octet_length(_analysis::text)>2000000 THEN RAISE EXCEPTION 'Analysis too large'; END IF;
 -- Same save routine gives every extraction a revision, actor and immutable snapshot.
 PERFORM datamap_save(d.id,_expected,_working,'Extracted section '||(_index+1)::text);
 UPDATE covlo_document_reviews SET chunks=chunks||jsonb_build_array(jsonb_build_object('index',_index,'analysis',_analysis)),processing_status=CASE WHEN _index+1=expected_chunks THEN 'review' ELSE 'extracting' END,last_error=NULL WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;

CREATE FUNCTION public.datamap_set_status(_review uuid,_expected integer,_status text,_error text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true) THEN RAISE EXCEPTION 'Document access denied'; END IF;
 IF d.work_revision<>_expected OR d.status='committed' OR _status NOT IN ('failed','archived','review') THEN RAISE EXCEPTION 'Document changed or invalid transition'; END IF;
 UPDATE covlo_document_reviews SET processing_status=_status,last_error=left(_error,1000),updated_at=now() WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;

REVOKE ALL ON FUNCTION public.datamap_create_session(uuid,uuid,text,text),public.datamap_create_capture(uuid,text,text,text,text,jsonb),public.datamap_save(uuid,integer,jsonb,text),public.datamap_store_sources(uuid,integer,jsonb,integer),public.datamap_store_analysis(uuid,integer,integer,jsonb,jsonb),public.datamap_set_status(uuid,integer,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_create_session(uuid,uuid,text,text),public.datamap_create_capture(uuid,text,text,text,text,jsonb),public.datamap_save(uuid,integer,jsonb,text),public.datamap_store_sources(uuid,integer,jsonb,integer),public.datamap_store_analysis(uuid,integer,integer,jsonb,jsonb),public.datamap_set_status(uuid,integer,text,text) TO authenticated;

CREATE FUNCTION public.datamap_post(_review uuid,_expected integer,_dry_run boolean DEFAULT true,_confirmed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;w jsonb;r jsonb;v jsonb;p products;b branches;batch jsonb;ids jsonb:='[]';snapshots jsonb:='[]';
 target text;pid uuid;recordid uuid;orderid uuid;category text;entry jsonb;items jsonb;medicine jsonb;count_rows integer:=0;total numeric:=0;cost numeric;sell numeric;qty integer;tokens jsonb:='{}';nowversion text;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() AND session_id IS NOT NULL FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_allowed(d.pharmacy_id,d.branch_id,d.working->>'target',true) THEN RAISE EXCEPTION 'DataMap posting access denied' USING ERRCODE='42501'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 IF d.work_revision<>_expected OR d.processing_status='archived' THEN RAISE EXCEPTION 'Document changed. Reload before approving' USING ERRCODE='40001'; END IF;
 IF jsonb_array_length(d.raw_sources)=0 OR jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Extract and review every section first'; END IF;
 w:=d.working;target:=w->>'target';
 IF target NOT IN ('inventory','purchase_draft','expense','prescription') THEN RAISE EXCEPTION 'This document is for review, export and archive. It cannot post operational records'; END IF;
 IF coalesce((w->'meta'->>'purpose_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the destination and document purpose'; END IF;
 IF target IN ('inventory','purchase_draft','expense') AND (w->'meta'->>'currency'<>'TZS' OR coalesce((w->'meta'->>'currency_confirmed')::boolean,false) IS NOT TRUE) THEN RAISE EXCEPTION 'Confirm TZS currency; foreign currency conversion requires separate approval'; END IF;
 IF w->'meta'->>'document_type'='proforma' AND target<>'purchase_draft' THEN RAISE EXCEPTION 'A proforma must remain a draft purchase; it cannot receive stock or confirm a payment'; END IF;
 SELECT * INTO b FROM branches WHERE id=d.branch_id AND pharmacy_id=d.pharmacy_id AND is_active FOR SHARE;
 IF b.id IS NULL OR NOT can_access_branch(d.pharmacy_id,b.id) THEN RAISE EXCEPTION 'Branch is no longer available'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('datamap-post:'||d.pharmacy_id::text||':'||d.branch_id::text||':'||d.fingerprint,0));
 IF EXISTS(SELECT 1 FROM covlo_document_reviews WHERE id<>d.id AND pharmacy_id=d.pharmacy_id AND branch_id=d.branch_id AND fingerprint=d.fingerprint AND status='committed') THEN RAISE EXCEPTION 'This source has already been imported. Open its saved history'; END IF;
 IF target='purchase_draft' THEN
  IF NOT coalesce((w->'meta'->>'supplier_confirmed')::boolean,false) OR NOT EXISTS(SELECT 1 FROM suppliers WHERE id=(w->'meta'->>'supplier_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active) THEN RAISE EXCEPTION 'Select and confirm the registered supplier'; END IF;
  IF NOT _dry_run THEN
   INSERT INTO purchase_orders(pharmacy_id,supplier_id,order_number,status,total_amount,created_by) VALUES(d.pharmacy_id,(w->'meta'->>'supplier_id')::uuid,'DM-'||d.id::text,'draft',0,auth.uid()) RETURNING id INTO orderid;
  END IF;
 END IF;
 FOR r IN SELECT * FROM jsonb_array_elements(w->'rows') LOOP
  IF coalesce((r->>'excluded')::boolean,false) THEN CONTINUE; END IF;
  count_rows:=count_rows+1;v:=r->'values';pid:=NULL;
  IF target IN ('inventory','purchase_draft') THEN
   IF coalesce((r->>'match_confirmed')::boolean,false) IS NOT TRUE OR coalesce((r->>'price_confirmed')::boolean,false) IS NOT TRUE OR coalesce((r->>'cost_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm product identity, selling price and purchase units for row %',r->>'id'; END IF;
   IF nullif(btrim(v->>'name'),'') IS NULL OR nullif(btrim(v->>'sku'),'') IS NULL OR nullif(btrim(v->>'unit_of_measurement'),'') IS NULL THEN RAISE EXCEPTION 'Name, SKU and selling unit are required on row %',r->>'id'; END IF;
   cost:=nullif(v->>'cost_price','')::numeric;sell:=nullif(v->>'selling_price','')::numeric;
   IF cost IS NULL OR sell IS NULL OR cost<0 OR sell<0 OR cost>1e12 OR sell>1e12 OR cost::text IN ('NaN','Infinity','-Infinity') OR sell::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify finite non-negative purchase and selling prices'; END IF;
   IF nullif(r->>'matched_product_id','') IS NOT NULL THEN
    SELECT * INTO p FROM products WHERE id=(r->>'matched_product_id')::uuid AND pharmacy_id=d.pharmacy_id AND is_active FOR UPDATE;
    IF p.id IS NULL OR p.updated_at::text::timestamptz IS DISTINCT FROM nullif(r->>'matched_updated_at','')::timestamptz THEN RAISE EXCEPTION 'Matched product changed or is unavailable. Match again before importing' USING ERRCODE='40001'; END IF;
    pid:=p.id;tokens:=tokens||jsonb_build_object(p.id,p.updated_at);
   ELSIF EXISTS(SELECT 1 FROM products WHERE pharmacy_id=d.pharmacy_id AND (lower(sku)=lower(v->>'sku') OR lower(regexp_replace(name,'[^[:alnum:]]','','g'))=lower(regexp_replace(v->>'name','[^[:alnum:]]','','g')))) THEN RAISE EXCEPTION 'Product already exists. Match row % to the registered product',r->>'id'; END IF;
   category:=nullif(btrim(v->>'category_name'),'');
   IF pid IS NULL AND category IS NOT NULL AND NOT EXISTS(SELECT 1 FROM categories WHERE pharmacy_id=d.pharmacy_id AND lower(name)=lower(category)) THEN
    IF NOT coalesce((w->>'create_categories')::boolean,false) THEN RAISE EXCEPTION 'Resolve category % or approve its creation',category; END IF;
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.edit',true);
    IF NOT _dry_run THEN PERFORM save_business_entry(d.pharmacy_id,'categories',jsonb_build_object('name',category,'slug','dm-'||substr(md5(category),1,16)),NULL); END IF;
   END IF;
   IF pid IS NULL THEN
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.create',true);
    IF NOT _dry_run THEN
     SELECT jsonb_object_agg(key,value) INTO entry FROM jsonb_each(v) WHERE key=ANY(ARRAY['name','sku','barcode','generic_name','brand_name','dosage_form','strength','unit_of_measurement','packaging','cost_price','selling_price','category_name','supplier_name','is_prescription_required']);
     pid:=save_business_entry(d.pharmacy_id,'products',entry||jsonb_build_object('quantity','0','is_active',true),NULL);
    END IF;
   ELSIF coalesce((r->>'update_selling_price')::boolean,false) THEN
    PERFORM require_business_permission(d.pharmacy_id,NULL,'products.edit',true);
    IF NOT _dry_run THEN UPDATE products SET selling_price=sell,updated_at=now() WHERE id=pid AND pharmacy_id=d.pharmacy_id; END IF;
   END IF;
   IF target='purchase_draft' OR coalesce((w->>'receive_stock')::boolean,false) THEN
    IF coalesce(v->>'quantity','') !~ '^[0-9]+$' OR (v->>'quantity')::numeric NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Verify received/ordered whole-number quantity on row %',r->>'id'; END IF;
    qty:=(v->>'quantity')::integer;total:=total+qty*cost;
    IF target='purchase_draft' THEN
     IF NOT _dry_run THEN INSERT INTO purchase_order_items(purchase_order_id,product_id,quantity,unit_cost,total_cost) VALUES(orderid,pid,qty,cost,qty*cost); END IF;
    ELSE
     PERFORM require_business_permission(d.pharmacy_id,d.branch_id,'inventory.receive',true);
     IF coalesce((w->'meta'->>'physical_receipt_confirmed')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm physical stock receipt separately'; END IF;
     items:=CASE WHEN jsonb_array_length(coalesce(r->'batches','[]'))>0 THEN r->'batches' ELSE jsonb_build_array(jsonb_build_object('batch_number',v->>'batch_number','expiry_date',v->>'expiry_date','quantity',qty,'cost_per_unit',cost)) END;
     IF (SELECT sum((x->>'quantity')::numeric) FROM jsonb_array_elements(items) x)<>qty THEN RAISE EXCEPTION 'Physical batch quantities do not match the approved total'; END IF;
     FOR batch IN SELECT * FROM jsonb_array_elements(items) LOOP
      IF nullif(btrim(batch->>'batch_number'),'') IS NULL OR nullif(batch->>'expiry_date','') IS NULL OR (batch->>'expiry_date')::date<current_date OR coalesce(batch->>'quantity','') !~ '^[0-9]+$' OR (batch->>'quantity')::numeric NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Verify physical batch number, unexpired expiry date and positive quantity'; END IF;
      IF NOT _dry_run THEN
       recordid:=save_business_entry(d.pharmacy_id,'batches',jsonb_build_object('product_sku',(SELECT sku FROM products WHERE id=pid),'branch_code',b.code,'quantity',batch->>'quantity','cost_per_unit',coalesce(nullif(batch->>'cost_per_unit',''),cost::text),'batch_number',batch->>'batch_number','expiry_date',batch->>'expiry_date','manufacturing_date',batch->>'manufacturing_date'),NULL);
       ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','inventory_batches','id',recordid));
       snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','inventory_batches','id',recordid,'record',(SELECT to_jsonb(ib) FROM inventory_batches ib WHERE id=recordid)));
      END IF;
     END LOOP;
    END IF;
   END IF;
   IF NOT _dry_run THEN
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','products','id',pid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','products','id',pid,'record',(SELECT to_jsonb(pr) FROM products pr WHERE id=pid)));
   END IF;
  ELSIF target='expense' THEN
   IF nullif(v->>'category','') IS NULL OR nullif(v->>'expense_date','') IS NULL OR nullif(v->>'amount','') IS NULL OR (v->>'amount')::numeric<=0 OR (v->>'amount')::numeric>1e12 OR (v->>'amount')::numeric::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Verify expense category, date and positive finite amount'; END IF;
   PERFORM (v->>'expense_date')::date;
   IF NOT _dry_run THEN
    INSERT INTO expenses(pharmacy_id,category,amount,expense_date,description,recorded_by) VALUES(d.pharmacy_id,left(v->>'category',200),(v->>'amount')::numeric,(v->>'expense_date')::date,left(v->>'description',4000),auth.uid()) RETURNING id INTO recordid;
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','expenses','id',recordid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','expenses','id',recordid,'record',(SELECT to_jsonb(e) FROM expenses e WHERE id=recordid)));
   END IF;
  ELSE
   IF NOT coalesce((r->>'match_confirmed')::boolean,false) OR nullif(v->>'patient_name','') IS NULL THEN RAISE EXCEPTION 'Verify the prescription transcription and patient'; END IF;
   items:=(v->>'medicines')::jsonb;
   IF jsonb_typeof(items) IS DISTINCT FROM 'array' OR jsonb_array_length(items) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Select the exact medicine products'; END IF;
   entry:='[]';
   FOR medicine IN SELECT * FROM jsonb_array_elements(items) LOOP
    SELECT * INTO p FROM products WHERE id=nullif(medicine->>'product_id','')::uuid AND pharmacy_id=d.pharmacy_id AND is_active;
    IF p.id IS NULL OR coalesce((medicine->>'uncertain')::boolean,true) OR coalesce(medicine->>'quantity','') !~ '^[0-9]+$' OR (medicine->>'quantity')::numeric NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'Resolve uncertain medicine identities and quantities before pending capture'; END IF;
    entry:=entry||jsonb_build_array(jsonb_build_object('product_id',p.id,'name',p.name,'quantity',(medicine->>'quantity')::integer,'instructions',left(medicine->>'instructions',1000)));
   END LOOP;
   IF NOT _dry_run THEN
    INSERT INTO prescriptions(pharmacy_id,branch_id,created_by,patient_name,patient_phone,prescriber,notes,items,status) VALUES(d.pharmacy_id,d.branch_id,auth.uid(),left(v->>'patient_name',200),left(v->>'patient_phone',50),left(v->>'prescriber',200),left(v->>'notes',4000),entry,'pending') RETURNING id INTO recordid;
    ids:=ids||jsonb_build_array(jsonb_build_object('row',r->>'id','table','prescriptions','id',recordid));
    snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','prescriptions','id',recordid,'record',(SELECT to_jsonb(pr) FROM prescriptions pr WHERE id=recordid)));
   END IF;
  END IF;
 END LOOP;
 IF count_rows=0 THEN RAISE EXCEPTION 'At least one included row is required'; END IF;
 IF _dry_run THEN
  UPDATE covlo_document_reviews SET validation=jsonb_build_object('token',gen_random_uuid(),'revision',work_revision,'validated_at',now(),'issues','[]'::jsonb,'ready',true,'impact',jsonb_build_object('rows',count_rows),'product_versions',tokens),processing_status='validated',updated_at=now() WHERE id=d.id RETURNING * INTO d;
  RETURN d.validation;
 END IF;
 IF NOT _confirmed OR d.validation IS NULL OR (d.validation->>'revision')::integer<>d.work_revision THEN RAISE EXCEPTION 'Validate the latest saved version, then confirm the import'; END IF;
 IF orderid IS NOT NULL THEN
  UPDATE purchase_orders SET total_amount=total WHERE id=orderid;
  ids:=ids||jsonb_build_array(jsonb_build_object('row','document','table','purchase_orders','id',orderid));
  snapshots:=snapshots||jsonb_build_array(jsonb_build_object('table','purchase_orders','id',orderid,'record',(SELECT to_jsonb(po) FROM purchase_orders po WHERE id=orderid)));
 END IF;
 entry:=jsonb_build_object('rows_imported',count_rows,'target',target,'records',ids,'snapshots',snapshots,'committed_at',now(),'review_id',d.id,'revision',d.work_revision);
 UPDATE covlo_document_reviews SET status='committed',result=entry,imported_at=now(),processing_status='imported',updated_at=now() WHERE id=d.id;
 INSERT INTO datamap_versions(review_id,revision,stage,reason,actor_id,snapshot) VALUES(d.id,d.work_revision+1,'committed','Approved atomic import',auth.uid(),w);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(d.pharmacy_id,auth.uid(),'datamap_imported','covlo_document_reviews',d.id::text,jsonb_build_object('branch_id',d.branch_id,'target',target,'rows',count_rows,'revision',d.work_revision));
 RETURN entry;
END $$;
REVOKE ALL ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) TO authenticated;
