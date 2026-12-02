-- Publish only lightweight session revisions, never document images or patient tables.
CREATE FUNCTION public.datamap_touch_session() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.session_id IS NOT NULL THEN UPDATE datamap_sessions SET revision=revision+1,updated_at=now() WHERE id=NEW.session_id; END IF;
 IF TG_OP='UPDATE' AND NEW.processing_status='imported' AND OLD.processing_status IS DISTINCT FROM 'imported' THEN
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(NEW.user_id,NEW.pharmacy_id,'success','DataMap import completed','Your reviewed import is saved. Open DataMap to verify the linked business records.','/pharmacy?id='||NEW.pharmacy_id::text||'#datamap');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.datamap_touch_session() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER datamap_review_changed AFTER INSERT OR UPDATE ON public.covlo_document_reviews FOR EACH ROW EXECUTE FUNCTION public.datamap_touch_session();
ALTER PUBLICATION supabase_realtime ADD TABLE public.datamap_sessions;

CREATE TABLE public.datamap_product_aliases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),supplier_id uuid REFERENCES suppliers(id),
 alias text NOT NULL CHECK(length(alias) BETWEEN 1 AND 500),product_id uuid NOT NULL REFERENCES products(id),approved_by uuid NOT NULL REFERENCES profiles(id),review_id uuid NOT NULL REFERENCES covlo_document_reviews(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX datamap_alias_identity ON public.datamap_product_aliases(pharmacy_id,coalesce(supplier_id,'00000000-0000-0000-0000-000000000000'::uuid),lower(regexp_replace(alias,'[^[:alnum:]]','','g')));
ALTER TABLE public.datamap_product_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY datamap_alias_read ON public.datamap_product_aliases FOR SELECT TO authenticated USING(has_any_business_permission(pharmacy_id,'products.catalogue'));
GRANT SELECT ON public.datamap_product_aliases TO authenticated;

CREATE TABLE public.datamap_document_links (
 parent_id uuid NOT NULL REFERENCES covlo_document_reviews(id),child_id uuid PRIMARY KEY REFERENCES covlo_document_reviews(id),
 child_revision integer NOT NULL,created_by uuid NOT NULL REFERENCES profiles(id),created_at timestamptz NOT NULL DEFAULT now(),CHECK(parent_id<>child_id)
);
ALTER TABLE public.datamap_document_links ENABLE ROW LEVEL SECURITY;
CREATE INDEX datamap_links_parent ON public.datamap_document_links(parent_id);
CREATE POLICY datamap_links_read ON public.datamap_document_links FOR SELECT TO authenticated USING(datamap_document_allowed(parent_id,false) AND datamap_document_allowed(child_id,false));
GRANT SELECT ON public.datamap_document_links TO authenticated;

CREATE FUNCTION public.datamap_merge_documents(_parent uuid,_expected integer,_children uuid[],_confirmed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;c covlo_document_reviews;w jsonb;r jsonb;newrows jsonb;refs jsonb;
BEGIN
 IF _confirmed IS DISTINCT FROM true OR cardinality(_children) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Confirm related pages before combining'; END IF;
 -- Lock in a deterministic order across all pages/devices.
 PERFORM 1 FROM covlo_document_reviews WHERE id=ANY(array_append(_children,_parent)) ORDER BY id FOR UPDATE;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid();
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'Document grouping access denied'; END IF;
 IF d.work_revision<>_expected OR d.status='committed' OR d.group_id IS NOT NULL OR d.chunks='[]' OR jsonb_array_length(d.chunks)<>d.expected_chunks THEN RAISE EXCEPTION 'Complete extraction and use an ungrouped draft as the first page'; END IF;
 w:=d.working;
 FOR c IN SELECT * FROM covlo_document_reviews WHERE id=ANY(_children) ORDER BY page_order,created_at LOOP
  IF c.id=d.id OR c.user_id<>auth.uid() OR c.pharmacy_id<>d.pharmacy_id OR c.branch_id<>d.branch_id OR c.session_id<>d.session_id OR NOT datamap_document_allowed(c.id,true) OR c.status='committed' OR c.group_id IS NOT NULL OR c.working->>'target'<>w->>'target' OR jsonb_array_length(c.chunks)<>c.expected_chunks OR c.chunks='[]' THEN RAISE EXCEPTION 'Only complete, related drafts in the same user, session, branch and destination can be combined'; END IF;
  IF nullif(w->'meta'->>'reference','') IS NOT NULL AND nullif(c.working->'meta'->>'reference','') IS NOT NULL AND lower(w->'meta'->>'reference')<>lower(c.working->'meta'->>'reference') THEN RAISE EXCEPTION 'Document references differ. Keep unrelated documents separate'; END IF;
  IF nullif(w->'meta'->>'supplier_name','') IS NOT NULL AND nullif(c.working->'meta'->>'supplier_name','') IS NOT NULL AND lower(w->'meta'->>'supplier_name')<>lower(c.working->'meta'->>'supplier_name') THEN RAISE EXCEPTION 'Supplier identities differ. Do not combine these documents'; END IF;
  newrows:='[]';
  FOR r IN SELECT * FROM jsonb_array_elements(c.working->'rows') LOOP
   newrows:=newrows||jsonb_build_array(r||jsonb_build_object('id',c.id::text||':'||md5(r->>'id'),'values',r->'values'||jsonb_build_object('source_document_id',c.id)));
  END LOOP;
  w:=jsonb_set(w,'{rows}',w->'rows'||newrows);
  INSERT INTO datamap_document_links(parent_id,child_id,child_revision,created_by) VALUES(d.id,c.id,c.work_revision,auth.uid());
  UPDATE covlo_document_reviews SET group_id=d.id,processing_status='archived',updated_at=now() WHERE id=c.id;
 END LOOP;
 IF (SELECT count(*) FROM datamap_document_links WHERE parent_id=d.id)<>cardinality(_children) THEN RAISE EXCEPTION 'One or more selected pages are missing or repeated'; END IF;
 PERFORM datamap_save(d.id,_expected,w,'Combined explicitly confirmed related pages; originals preserved');
 UPDATE covlo_document_reviews SET group_id=id WHERE id=d.id RETURNING * INTO d;
 RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.datamap_merge_documents(uuid,integer,uuid[],boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_merge_documents(uuid,integer,uuid[],boolean) TO authenticated;

CREATE FUNCTION public.datamap_separate_documents(_parent uuid,_expected integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;w jsonb;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) OR d.status='committed' OR d.work_revision<>_expected THEN RAISE EXCEPTION 'Grouped document changed or cannot be separated'; END IF;
 SELECT snapshot INTO w FROM datamap_versions WHERE review_id=d.id AND revision=(SELECT min(revision)-1 FROM datamap_versions WHERE review_id=d.id AND reason LIKE 'Combined explicitly%');
 IF w IS NULL THEN RAISE EXCEPTION 'No original ungrouped version found'; END IF;
 PERFORM datamap_save(d.id,_expected,w,'Separated related pages into their original staged documents');
 UPDATE covlo_document_reviews SET group_id=NULL,processing_status='review' WHERE id IN(SELECT child_id FROM datamap_document_links WHERE parent_id=d.id) OR id=d.id;
 DELETE FROM datamap_document_links WHERE parent_id=d.id;
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_parent;
 RETURN to_jsonb(d);
END $$;
REVOKE ALL ON FUNCTION public.datamap_separate_documents(uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_separate_documents(uuid,integer) TO authenticated;

-- Guard joined originals and learn only explicitly confirmed supplier aliases after commit.
ALTER FUNCTION public.datamap_post(uuid,integer,boolean,boolean) RENAME TO datamap_post_guarded;
REVOKE ALL ON FUNCTION public.datamap_post_guarded(uuid,integer,boolean,boolean) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.datamap_post(_review uuid,_expected integer,_dry_run boolean DEFAULT true,_confirmed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE d covlo_document_reviews;c covlo_document_reviews;l datamap_document_links;outcome jsonb;r jsonb;source text;supplier uuid;
BEGIN
 SELECT * INTO d FROM covlo_document_reviews WHERE id=_review AND user_id=auth.uid() FOR UPDATE;
 IF d.id IS NULL OR NOT datamap_document_allowed(d.id,true) THEN RAISE EXCEPTION 'DataMap scope denied'; END IF;
 IF d.group_id IS NOT NULL AND d.group_id<>d.id THEN RAISE EXCEPTION 'This page belongs to a combined document. Open the first page to import'; END IF;
 IF d.status='committed' THEN RETURN d.result; END IF;
 FOR l IN SELECT * FROM datamap_document_links WHERE parent_id=d.id ORDER BY child_id LOOP
  SELECT * INTO c FROM covlo_document_reviews WHERE id=l.child_id FOR UPDATE;
  IF c.work_revision<>l.child_revision OR c.status='committed' OR NOT datamap_document_allowed(c.id,true) THEN RAISE EXCEPTION 'A related page changed or is outside current permissions. Separate and review the pages again'; END IF;
 END LOOP;
 outcome:=datamap_post_guarded(_review,_expected,_dry_run,_confirmed);
 IF NOT _dry_run THEN
  UPDATE covlo_document_reviews SET status='committed',processing_status='imported',imported_at=now(),result=outcome||jsonb_build_object('combined_into',d.id),updated_at=now() WHERE id IN(SELECT child_id FROM datamap_document_links WHERE parent_id=d.id);
  FOR r IN SELECT * FROM jsonb_array_elements(d.working->'rows') LOOP
   IF NOT coalesce((r->>'excluded')::boolean,false) AND coalesce((r->>'remember_alias')::boolean,false) AND coalesce((r->>'match_confirmed')::boolean,false) AND nullif(r->>'matched_product_id','') IS NOT NULL THEN
    source:=nullif(btrim(r->'values'->>'source_name'),'');supplier:=nullif(d.working->'meta'->>'supplier_id','')::uuid;
    IF source IS NOT NULL AND EXISTS(SELECT 1 FROM products WHERE id=(r->>'matched_product_id')::uuid AND pharmacy_id=d.pharmacy_id) AND (supplier IS NULL OR EXISTS(SELECT 1 FROM suppliers WHERE id=supplier AND pharmacy_id=d.pharmacy_id)) THEN
     INSERT INTO datamap_product_aliases(pharmacy_id,supplier_id,alias,product_id,approved_by,review_id) VALUES(d.pharmacy_id,supplier,source,(r->>'matched_product_id')::uuid,auth.uid(),d.id) ON CONFLICT DO NOTHING;
    END IF;
   END IF;
  END LOOP;
 END IF;
 RETURN outcome;
END $$;
REVOKE ALL ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.datamap_post(uuid,integer,boolean,boolean) TO authenticated;
