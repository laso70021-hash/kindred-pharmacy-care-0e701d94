DO $$
DECLARE
 d text;
 old_products_permission text := 'PERFORM require_business_permission(_business,NULL,''products.delete'',true);';
 new_products_permission text := 'PERFORM require_business_permission(_business,_branch,''products.delete'',true);';
 old_stock_permission text := 'IF coalesce(_remove_unused_stock,false) THEN PERFORM require_business_permission(_business,NULL,''inventory.adjust'',true);END IF;';
 new_stock_permission text := 'IF coalesce(_remove_unused_stock,false) THEN PERFORM require_business_permission(_business,_branch,''inventory.adjust'',true);END IF;';
BEGIN
 SELECT pg_get_functiondef('public.delete_inventory_products(uuid,uuid,uuid[],boolean,text,uuid)'::regprocedure) INTO d;
 IF position(old_products_permission IN d)=0 THEN RAISE EXCEPTION 'Inventory deletion permission contract changed'; END IF;
 IF position(old_stock_permission IN d)=0 THEN RAISE EXCEPTION 'Inventory stock deletion permission contract changed'; END IF;
 d:=replace(d,old_products_permission,new_products_permission);
 d:=replace(d,old_stock_permission,new_stock_permission);
 EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'name'='delete_inventory_products' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
 FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
