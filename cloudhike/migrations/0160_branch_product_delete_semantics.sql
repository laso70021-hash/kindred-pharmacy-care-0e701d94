-- Branch removal permanently deletes eligible copies only. Product ownership
-- is checked in SQL so a branch cannot delete another branch's copy.
DO $$
DECLARE
 d text;
 forced_history text;
 branch_scope text;
 branch_owner_check text;
 old_counts text;
 new_counts text;
 old_archive text;
 new_archive text;
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 forced_history:='UPDATE pg_temp.inventory_delete_selection s SET reason=''history'' WHERE s.reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''pharmacy'');';
 branch_scope:='UPDATE pg_temp.inventory_delete_selection s SET reason=''other_branch'' WHERE reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM inventory_batches b WHERE b.product_id=s.id AND b.branch_id IS DISTINCT FROM _branch);';
 branch_owner_check:='UPDATE pg_temp.inventory_delete_selection s SET reason=''other_branch'' WHERE reason IS NULL AND _branch IS NOT NULL AND EXISTS(SELECT 1 FROM products p JOIN pharmacies ph ON ph.id=p.pharmacy_id WHERE p.id=s.id AND p.pharmacy_id=_business AND ph.business_type=''pharmacy'' AND p.branch_id IS DISTINCT FROM _branch);';
 IF position(forced_history IN d)=0 THEN RAISE EXCEPTION 'Branch product protection contract changed'; END IF;
 IF position(branch_scope IN d)=0 THEN RAISE EXCEPTION 'Branch stock protection contract changed'; END IF;
 d:=replace(d,forced_history,'');
 d:=replace(d,branch_scope,branch_owner_check||chr(10)||branch_scope);
 old_counts:='SELECT count(*) FILTER(WHERE reason IS NULL),count(*) FILTER(WHERE reason IN (''stock'',''history'')),count(*) FILTER(WHERE reason IS NOT NULL AND reason NOT IN (''stock'',''history'')) INTO deleted,archived,kept FROM pg_temp.inventory_delete_selection;';
 new_counts:='SELECT count(*) FILTER(WHERE reason IS NULL),count(*) FILTER(WHERE reason IN (''stock'',''history'') AND (_branch IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''pharmacy''))),count(*) FILTER(WHERE reason IS NOT NULL AND (reason NOT IN (''stock'',''history'') OR (_branch IS NOT NULL AND EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''pharmacy'')))) INTO deleted,archived,kept FROM pg_temp.inventory_delete_selection;';
 IF position(old_counts IN d)=0 THEN RAISE EXCEPTION 'Branch product deletion preview contract changed'; END IF;
 d:=replace(d,old_counts,new_counts);
 old_archive:='UPDATE public.products p SET is_active=false FROM pg_temp.inventory_delete_selection s WHERE p.pharmacy_id=_business AND p.id=s.id AND s.reason IN (''stock'',''history'');';
 new_archive:='UPDATE public.products p SET is_active=false FROM pg_temp.inventory_delete_selection s WHERE p.pharmacy_id=_business AND p.id=s.id AND s.reason IN (''stock'',''history'') AND (_branch IS NULL OR NOT EXISTS(SELECT 1 FROM pharmacies WHERE id=_business AND business_type=''pharmacy''));';
 IF position(old_archive IN d)=0 THEN RAISE EXCEPTION 'Branch product archive contract changed'; END IF;
 d:=replace(d,old_archive,new_archive);
 EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name'='delete_inventory_products'
   THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
  FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
