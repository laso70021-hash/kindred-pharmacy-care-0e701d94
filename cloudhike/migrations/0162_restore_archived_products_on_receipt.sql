-- Removing a product with history archives it. Bringing that product back by
-- import, delivery or transfer must return it to the same branch's active list;
-- otherwise the new stock would sit on a hidden product.
CREATE OR REPLACE FUNCTION afyadawa_private.restore_product_on_receipt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 UPDATE public.products SET is_active=true
  WHERE id=NEW.product_id AND pharmacy_id=NEW.pharmacy_id AND is_active IS FALSE AND merged_into IS NULL;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.restore_product_on_receipt() FROM PUBLIC;
CREATE TRIGGER zz_restore_product_on_receipt AFTER INSERT ON public.inventory_batches
 FOR EACH ROW WHEN (NEW.quantity>0) EXECUTE FUNCTION afyadawa_private.restore_product_on_receipt();

-- A catalogue import carries no stock, so restore the matched product directly.
DO $$ DECLARE d text; old text; BEGIN
 SELECT pg_get_functiondef('public.enterprise_commit_import(uuid,uuid,text,jsonb,jsonb,text,integer,uuid)'::regprocedure) INTO d;
 old:='wholesale_price=(r->>''wholesale'')::numeric WHERE id=pid';
 IF position(old IN d)=0 THEN RAISE EXCEPTION 'Enterprise product update changed'; END IF;
 d:=replace(d,old,'wholesale_price=(r->>''wholesale'')::numeric,is_active=true WHERE id=pid');
 EXECUTE d;
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name'='enterprise_commit_import'
   THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef(to_regprocedure(f->>'signature')))) ELSE f END)
  FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
