-- Let authorised users remove stocked or historically linked products from the
-- active catalogue without breaking stock, sales, purchase or audit records.
-- Products with no protected references are still permanently deleted.
DO $$
DECLARE
 d text;
 old_counts text := 'SELECT count(*) FILTER(WHERE reason IS NULL),count(*) FILTER(WHERE reason IS NOT NULL) INTO deleted,kept FROM pg_temp.inventory_delete_selection;';
 new_counts text := 'SELECT count(*) FILTER(WHERE reason IS NULL),count(*) FILTER(WHERE reason IN (''stock'',''history'')),count(*) FILTER(WHERE reason IS NOT NULL AND reason NOT IN (''stock'',''history'')) INTO deleted,archived,kept FROM pg_temp.inventory_delete_selection;';
 old_preview text := 'END IF; INSERT INTO afyadawa_private.inventory_cleanup_jobs VALUES';
 new_preview text := 'END IF; UPDATE public.products p SET is_active=false FROM pg_temp.inventory_delete_selection s WHERE p.pharmacy_id=_business AND p.id=s.id AND s.reason IN (''stock'',''history''); INSERT INTO afyadawa_private.inventory_cleanup_jobs VALUES';
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 IF position('parent_alias text; deleted integer; kept integer;' IN d)=0
    OR position(old_counts IN d)=0
    OR position(old_preview IN d)=0 THEN
   RAISE EXCEPTION 'Inventory deletion/archive contract changed';
 END IF;
 d:=replace(d,'parent_alias text; deleted integer; kept integer;','parent_alias text; deleted integer; archived integer; kept integer;');
 d:=replace(d,old_counts,new_counts);
 d:=replace(d,'''deleted'',deleted,''kept'',kept,','''deleted'',deleted,''archived'',archived,''kept'',kept,');
 d:=replace(d,old_preview,new_preview);
 EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='delete_inventory_products' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
