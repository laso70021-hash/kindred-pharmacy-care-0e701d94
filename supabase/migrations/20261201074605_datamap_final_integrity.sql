-- Preserve price visibility when a saved purchase draft contains registered selling prices.
DO $$ DECLARE definition text;BEGIN
 SELECT pg_get_functiondef('public.datamap_allowed(uuid,uuid,text,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'WHEN ''purchase_draft'' THEN has_business_permission(_pharmacy,NULL,''procurement.manage'',_write) AND has_business_permission(_pharmacy,NULL,''prices.buying'',false)','WHEN ''purchase_draft'' THEN has_business_permission(_pharmacy,NULL,''procurement.manage'',_write) AND has_business_permission(_pharmacy,NULL,''prices.buying'',false) AND has_business_permission(_pharmacy,NULL,''prices.selling'',false)');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.datamap_separate_documents(uuid,integer)'::regprocedure) INTO definition;
 definition:=replace(definition,'min(revision)-1','max(revision)-1');EXECUTE definition;
 SELECT pg_get_functiondef('public.datamap_merge_documents(uuid,integer,uuid[],boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'ORDER BY page_order,created_at LOOP','ORDER BY array_position(_children,id) LOOP');
 definition:=replace(definition,'newrows:=''[]'';','IF nullif(w->''meta''->>''currency'','''') IS NOT NULL AND nullif(c.working->''meta''->>''currency'','''') IS NOT NULL AND upper(w->''meta''->>''currency'')<>upper(c.working->''meta''->>''currency'') THEN RAISE EXCEPTION ''Currencies differ. Keep these documents separate until a verified conversion is approved''; END IF; newrows:=''[]'';');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.datamap_post(uuid,integer,boolean,boolean)'::regprocedure) INTO definition;
 definition:=replace(definition,'IF c.work_revision<>l.child_revision','IF EXISTS(SELECT 1 FROM jsonb_array_elements(c.chunks) section WHERE section->''analysis''->>''document_type''=''proforma'') AND d.working->>''target''<>''purchase_draft'' THEN RAISE EXCEPTION ''A related original is a proforma. The combined document must remain a draft purchase''; END IF; IF c.work_revision<>l.child_revision');
 EXECUTE definition;
END $$;

CREATE OR REPLACE FUNCTION public.datamap_touch_session() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.session_id IS NOT NULL THEN UPDATE datamap_sessions SET revision=revision+1,updated_at=now() WHERE id=NEW.session_id; END IF;
 IF TG_OP='UPDATE' AND NEW.session_id IS NOT NULL AND NEW.processing_status='imported' AND OLD.processing_status IS DISTINCT FROM 'imported' AND (NEW.group_id IS NULL OR NEW.group_id=NEW.id) THEN
  INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(NEW.user_id,NEW.pharmacy_id,'success','DataMap import completed','Your reviewed import is saved. Open DataMap to verify the linked business records.','/pharmacy?id='||NEW.pharmacy_id::text||'#datamap');
  INSERT INTO import_history(pharmacy_id,created_by,module,fingerprint,file_name,successful_count,failed_count,status)
  VALUES(NEW.pharmacy_id,NEW.user_id,CASE NEW.working->>'target' WHEN 'inventory' THEN 'products' WHEN 'purchase_draft' THEN 'purchase_orders' WHEN 'expense' THEN 'expenses' ELSE 'prescriptions' END,'datamap:'||NEW.branch_id::text||':'||NEW.fingerprint,NEW.file_name,coalesce((NEW.result->>'rows_imported')::integer,0),0,'completed');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.datamap_touch_session() FROM PUBLIC,anon,authenticated;
