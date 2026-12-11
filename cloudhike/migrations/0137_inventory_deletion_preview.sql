DO $$ DECLARE d text; needle text;
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 d:=replace(d,'_confirmation IS DISTINCT FROM ''DELETE''','(_confirmation IS NULL OR _confirmation NOT IN(''DELETE'',''PREVIEW''))');
 d:=replace(d,'''remove_stock'',coalesce(_remove_unused_stock,false)', '''remove_stock'',coalesce(_remove_unused_stock,false),''confirmation'',_confirmation');
 d:=replace(d,'OR b.quantity<=0 OR','OR b.quantity<=0 OR NOT EXISTS(SELECT 1 FROM afyadawa_private.inventory_history h WHERE h.pharmacy_id=_business AND h.entity=''batch'' AND h.record_id=b.id AND h.kind=''insert'' AND (h.current_record-''updated_at'')=(to_jsonb(b)-''updated_at'')) OR');
 d:=replace(d,'m.product_id=s.id AND m.batch_id IS NULL','m.product_id=s.id AND NOT EXISTS(SELECT 1 FROM inventory_batches b WHERE b.id=m.batch_id AND b.product_id=s.id AND b.pharmacy_id=_business)');
 needle:='''products'',(SELECT coalesce(jsonb_agg(to_jsonb(p)),''[]'')';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Deletion archive contract changed';END IF;
 d:=replace(d,needle,'''identifiers'',(SELECT coalesce(jsonb_agg(to_jsonb(c)),''[]'') FROM afyadawa_private.product_identifiers c JOIN pg_temp.inventory_delete_selection s ON s.id=c.product_id AND s.reason IS NULL),''source_codes'',(SELECT coalesce(jsonb_agg(to_jsonb(c)),''[]'') FROM afyadawa_private.enterprise_product_codes c JOIN pg_temp.inventory_delete_selection s ON s.id=c.product_id AND s.reason IS NULL),'||needle);
 needle:='INSERT INTO afyadawa_private.inventory_cleanup_jobs VALUES';
 IF position(needle IN d)=0 THEN RAISE EXCEPTION 'Deletion preview boundary changed';END IF;
 d:=replace(d,needle,'IF _confirmation=''PREVIEW'' THEN PERFORM set_config(''afyadawa.rpc_definer'',prior,true);RETURN result;END IF; '||needle);
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='delete_inventory_products' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
